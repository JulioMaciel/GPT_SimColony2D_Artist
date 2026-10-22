import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCorrectionReview, reconcileCorrections } from "../src/main/corrections";
import { automaticRepairNeedsReview, correctionsStalled, currentUnresolvedCorrections, shouldSkipCorrectionDetail, unresolvedCorrections } from "../src/shared/corrections";
import type { Annotation, CorrectionAssessment, CorrectionReview, Job } from "../src/shared/types";
import type { AnnotationSnapshot } from "../src/shared/types";
import { usesWallSideTarget, WALL_FEATURES } from "../src/shared/wall-target";

const annotations: AnnotationSnapshot[] = ["chests", "moss", "wall"].map((id) => ({
  id, revision_id: "v1", comment: `Fix ${id}`, instruction: "", status: "ready", turns: [],
}));
const entries = annotations.map((annotation) => ({
  annotation_id: annotation.id, status: "satisfied", evidence: "Requested change visible in the result.", repair_instruction: "",
}));

test("a correction check can pass only with a complete, valid checklist", () => {
  const parse = (corrections: unknown) => parseCorrectionReview(JSON.stringify({ corrections }), annotations);
  assert.equal(parse(entries).status, "passed");
  assert.throws(() => parse(entries.slice(1)), /omitted/);
  assert.throws(() => parse([...entries, entries[0]]), /duplicate/);
  assert.throws(() => parse([{ ...entries[0], annotation_id: "sibling-scene" }, ...entries.slice(1)]), /invalid/);
  assert.throws(() => parse([{ ...entries[0], evidence: "" }, ...entries.slice(1)]), /invalid/);
  assert.throws(() => parse([{ ...entries[0], status: "unmet" }, ...entries.slice(1)]), /invalid/);
  assert.throws(() => parse([{ ...entries[0], status: "done" }, ...entries.slice(1)]), /invalid/);
  assert.throws(() => parse([{ ...entries[0], status: ["unmet"] }, ...entries.slice(1)]), /invalid/);
  assert.throws(() => parse(null), /no checklist/);
});

test("a model's overall success claim cannot hide unmet or uncertain edits", () => {
  const checked = parseCorrectionReview(JSON.stringify({ all_passed: true, corrections: [
    { ...entries[0], status: "unmet", repair_instruction: "Redraw the chest angle." },
    entries[1], { ...entries[2], status: "uncertain" },
  ] }), annotations);
  assert.equal(checked.status, "needs_changes");
  assert.equal(checked.corrections[0].repair_instruction, "Redraw the chest angle.");
  assert.equal(parseCorrectionReview(JSON.stringify({ corrections: [
    entries[0], entries[1], { ...entries[2], status: "uncertain" },
  ] }), annotations).status, "uncertain");
});

test("older disputed reviews recover repair suggestions without changing their verdict or saved evidence", () => {
  const observations: CorrectionAssessment[] = ["overview", "detail"].map((pass) => ({
    pass: pass as CorrectionAssessment["pass"], status: pass === "overview" ? "needs_changes" : "passed", prompt: "check",
    corrections: [{ annotation_id: "wall", status: pass === "overview" ? "unmet" : "satisfied",
      evidence: pass === "overview" ? "Tall walls remain elsewhere." : "The local wall is shorter.",
      repair_instruction: pass === "overview" ? "Lower the other tall walls." : "" }],
  }));
  const review: CorrectionReview = { id: "old", created_at: "now", status: "uncertain", assessments: observations,
    corrections: [{ annotation_id: "wall", status: "uncertain", evidence: "The checks disagree.", repair_instruction: "" },
      { annotation_id: "moss", status: "satisfied", evidence: "Floor is clean.", repair_instruction: "" }] };
  const frozen = structuredClone(review);
  const pending = unresolvedCorrections(review);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].status, "uncertain");
  assert.equal(pending[0].repair_instruction, "Lower the other tall walls.");
  assert.deepEqual(review, frozen);
  // Suggestions are deduplicated when a newly reconciled review has retained them.
  review.corrections[0].repair_instruction = pending[0].repair_instruction;
  assert.equal(unresolvedCorrections(review)[0].repair_instruction, "Lower the other tall walls.");
  review.corrections[0].status = "superseded";
  assert.deepEqual(unresolvedCorrections(review), []);
});

test("automatic follow-ups use only unchanged, included unresolved corrections", () => {
  const current: Annotation[] = annotations.map((annotation) => ({ ...annotation, turns: [],
    scene_id: "scene", created_at: "now", image_path: "parent.png", image_hash: "", points: [],
    region_label: annotation.id, guide_path: "guide.png", slider_targets: {}, clarifying_question: "",
    analysis_error: "", base_targets: {},
  } satisfies Annotation));
  const review: CorrectionReview = { id: "review", created_at: "now", status: "needs_changes", corrections: [
    { ...entries[0], status: "unmet", repair_instruction: "Redraw the chest angle." },
    entries[1] as CorrectionReview["corrections"][number],
    { ...entries[2], status: "uncertain", repair_instruction: "Lower the other walls." },
  ] };
  const job = { annotation_snapshots: structuredClone(annotations), correction_review: review };
  const saved = structuredClone(job);
  const pending = currentUnresolvedCorrections(job, current);
  assert.deepEqual(pending.map((item) => item.annotation_id), ["chests", "wall"]);
  assert.equal(pending[1].status, "uncertain");
  assert.deepEqual(job, saved);

  // Old observations must not become a new user instruction after feedback changes.
  current[0].comment = "Keep the chest angle.";
  current[2].turns.push({ role: "user", text: "Keep wall height unchanged." });
  assert.deepEqual(currentUnresolvedCorrections(job, current), []);
  current[0].comment = annotations[0].comment;
  current[2].turns = [];
  const excluded = current.map((annotation) => ({ ...annotation, excluded_from_refinement: true }));
  assert.deepEqual(currentUnresolvedCorrections(job, excluded), []);
  assert.deepEqual(currentUnresolvedCorrections(job, []), []);
  assert.deepEqual(currentUnresolvedCorrections({}, current), []);
});

test("uncertain feedback remains visible but requires review before another automatic image", () => {
  const annotation = { ...annotations[0], region_label: "Chest" } as Annotation;
  const job = { annotation_snapshots: [annotations[0]], correction_review: {
    id: "review", created_at: "now", status: "uncertain" as const,
    corrections: [{ ...entries[0], status: "uncertain" as const, repair_instruction: "" }],
  } };
  assert.equal(currentUnresolvedCorrections(job, [annotation]).length, 1);
  assert.equal(automaticRepairNeedsReview(job.correction_review), true);
  job.correction_review.corrections = [];
  assert.deepEqual(currentUnresolvedCorrections(job, [annotation]), []);
});

test("automatic repair requires agreed outcomes and valid locatable defect evidence", () => {
  const passes: CorrectionAssessment[] = ["overview", "detail"].map((pass) => ({ pass: pass as CorrectionAssessment["pass"],
    prompt: "check", status: "needs_changes", corrections: [{ ...entries[0], status: "unmet", repair_instruction: "Straighten chest edges.",
      remaining_regions: [{ x: .2, y: .3, width: .1, height: .1 }] }] }));
  const review = { id: "review", created_at: "now", assessments: passes, ...reconcileCorrections(passes, [annotations[0]]) };
  assert.equal(automaticRepairNeedsReview(review), false);
  delete passes[0].corrections[0].remaining_regions;
  assert.equal(automaticRepairNeedsReview(review), true);
  for (const remaining_regions of [[{ x: .95, y: .2, width: .1, height: .2 }], [{ x: 0, y: 0, width: -1, height: .2 }], [{ x: 0, y: 0, width: "wide", height: .2 }]]) {
    assert.throws(() => parseCorrectionReview(JSON.stringify({ corrections: [{ ...entries[0], remaining_regions }] }), [annotations[0]]), /invalid remaining/);
  }
});

test("lack of progress requires two unchanged unmet observations after a redraw; uncertainty and partial progress continue", () => {
  const annotation = { ...annotations[0], region_label: "Chest" } as Annotation;
  const passes: CorrectionAssessment[] = ["overview", "detail"].map((pass) => ({
    pass: pass as CorrectionAssessment["pass"], status: "needs_changes", prompt: "check", corrections: [{
      annotation_id: annotation.id, status: "unmet", visible_change: "unchanged",
      evidence: "The original diagonal chest geometry is still visible.", repair_instruction: "Redraw the chest facing north.",
    }],
  }));
  const job = { generation_strategy: "redraw", annotation_snapshots: [annotations[0]], correction_review: {
    id: "review", created_at: "now", assessments: passes, ...reconcileCorrections(passes, [annotations[0]]),
  } } as Job;
  const refresh = () => Object.assign(job.correction_review!, reconcileCorrections(passes, [annotations[0]]));
  assert.equal(correctionsStalled(job, [annotation]), true);
  job.generation_strategy = "edit";
  assert.equal(correctionsStalled(job, [annotation]), false);
  job.generation_strategy = "redraw";
  for (const change of ["changed", "uncertain", undefined] as const) {
    passes[1].corrections[0].visible_change = change;
    refresh();
    assert.equal(correctionsStalled(job, [annotation]), false);
  }
  passes[1].corrections[0].visible_change = "unchanged";
  passes[1].corrections[0].status = "satisfied";
  refresh();
  assert.equal(correctionsStalled(job, [annotation]), false);
  passes[1].corrections[0].status = "unmet";
  refresh();
  assert.equal(correctionsStalled(job, [{ ...annotation, comment: "Keep the chest." }]), false);
  assert.equal(correctionsStalled(job, [{ ...annotation, excluded_from_refinement: true }]), false);
  passes[1].error = "Check interrupted";
  assert.equal(correctionsStalled(job, [annotation]), false);
  delete passes[1].error;
  job.generation_strategy = "masked_edit";
  for (const pass of passes) {
    pass.corrections[0].visible_change = "changed";
    pass.corrections[0].features = WALL_FEATURES.map((name) => ({ name, status: "unmet", evidence: "This required plane is still missing." }));
  }
  refresh();
  assert.equal(correctionsStalled(job, [annotation]), true);
  for (const pass of passes) pass.corrections[0].features![0].status = "satisfied";
  refresh();
  assert.equal(correctionsStalled(job, [annotation]), false);
});

test("conditional detail skipping requires a complete all-unmet overview without feature targets", () => {
  const overview: CorrectionAssessment = {
    pass: "overview", status: "needs_changes", prompt: "overview",
    corrections: annotations.map((annotation) => ({ annotation_id: annotation.id, status: "unmet",
      evidence: `The ${annotation.id} request is still visibly unmet.`, repair_instruction: `Fix ${annotation.id}.` })),
  };
  const ids = annotations.map((annotation) => annotation.id);
  assert.equal(shouldSkipCorrectionDetail(overview, ids, false), true);
  assert.equal(shouldSkipCorrectionDetail(overview, ids, true), false);
  assert.equal(shouldSkipCorrectionDetail({ ...overview, pass: "detail" }, ids, false), false);
  assert.equal(shouldSkipCorrectionDetail({ ...overview, status: "failed" }, ids, false), false);
  assert.equal(shouldSkipCorrectionDetail({ ...overview, error: "The provider timed out." }, ids, false), false);
  for (const status of ["satisfied", "uncertain", "superseded"] as const) {
    const mixed = structuredClone(overview);
    mixed.corrections[1].status = status;
    assert.equal(shouldSkipCorrectionDetail(mixed, ids, false), false);
  }
  assert.equal(shouldSkipCorrectionDetail({ ...overview, corrections: overview.corrections.slice(1) }, ids, false), false);
  assert.equal(shouldSkipCorrectionDetail({ ...overview, corrections: [...overview.corrections, overview.corrections[0]] }, ids, false), false);
});

test("one conditional all-unmet overview can request changes but cannot certify satisfaction or stall", () => {
  const overview: CorrectionAssessment = { pass: "overview", status: "needs_changes", prompt: "overview", corrections: [{
    annotation_id: annotations[0].id, status: "unmet", evidence: "The chest remains diagonal.", repair_instruction: "Align the chest to the grid.",
  }] };
  const merged = reconcileCorrections([overview], [annotations[0]], { conditionalOverviewOnly: true });
  assert.equal(merged.status, "needs_changes");
  assert.equal(merged.corrections[0].status, "unmet");
  assert.deepEqual(merged.disagreements, []);
  const satisfiedOnly = reconcileCorrections([{ ...overview, status: "passed", corrections: [{
    ...overview.corrections[0], status: "satisfied", repair_instruction: "",
  }] }], [annotations[0]], { conditionalOverviewOnly: true });
  assert.equal(satisfiedOnly.status, "uncertain");
  assert.equal(satisfiedOnly.corrections[0].status, "uncertain");
  const job = { generation_strategy: "redraw", annotation_snapshots: [annotations[0]], correction_review: {
    id: "conditional", created_at: "now", status: merged.status, corrections: merged.corrections,
    assessments: [overview], skipped_passes: [{ pass: "detail" as const, reason: "conditional_all_required_corrections_unmet" as const, created_at: "now" }],
  } } as Job;
  assert.equal(correctionsStalled(job, [{ ...annotations[0], region_label: "Chest" } as Annotation]), false);
});

test("visible-change metadata is validated and remains separate from correction completion", () => {
  const parse = (change: unknown) => parseCorrectionReview(JSON.stringify({ corrections: entries.map((item) => ({ ...item, visible_change: change })) }), annotations);
  assert.equal(parse("unchanged").status, "passed"); // Correct already in the parent.
  assert.equal(parse("changed").corrections[0].visible_change, "changed");
  assert.throws(() => parse("better"), /invalid/);
  assert.throws(() => parse(["unchanged"]), /invalid/);
});

test("a satisfied claim cannot pass a two-sided wall target when either side is absent or unverified", () => {
  const wall = annotations[2];
  const targets = [{ annotation_id: wall.id, required_features: [...WALL_FEATURES] }];
  const features = WALL_FEATURES.map((name) => ({ name, status: "satisfied", evidence: `${name} is visibly present.` }));
  const parse = (items: unknown[]) => parseCorrectionReview(JSON.stringify({ corrections: [{
    ...entries[2], features: items,
  }] }), [wall], targets);
  assert.equal(parse(features).status, "passed");
  const missed = parse(features.map((feature) => feature.name === "right_lateral_face" ? { ...feature, status: "unmet", evidence: "Only a dark outline is present on the right." } : feature));
  assert.equal(missed.status, "needs_changes");
  assert.equal(missed.corrections[0].status, "unmet");
  assert.match(missed.corrections[0].repair_instruction, /right lateral face/);
  assert.equal(parse(features.map((feature) => ({ ...feature, status: "uncertain" }))).status, "uncertain");
  assert.throws(() => parse(features.slice(1)), /omitted/);
  assert.throws(() => parse([...features, features[0]]), /invalid/);
});

test("the wall target follows explicit user scope, newer clarifications and exclusions of the requested geometry", () => {
  const wall = { ...annotations[2], comment: "Show the vertical walls' lateral sides" };
  assert.equal(usesWallSideTarget(wall), true);
  assert.equal(usesWallSideTarget({ ...wall, comment: "Remove the vertical walls" }), false);
  assert.equal(usesWallSideTarget({ ...wall, comment: "Show only the right side face on north-south walls" }), false);
  assert.equal(usesWallSideTarget(wall, "Keep wall geometry unchanged."), false);
  assert.equal(usesWallSideTarget(wall, "Do not redraw the walls."), false);
  assert.equal(usesWallSideTarget({ ...wall, turns: [
    { role: "user", text: "Only the right face." }, { role: "user", text: "Visible faces on both sides." },
  ] }), true);
  assert.equal(usesWallSideTarget({ ...wall, comment: "Make doors visible", instruction: "Show vertical wall sides" }), false);
});
