import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCorrectionReview, reconcileCorrections } from "../src/main/corrections";
import { automaticRepairNeedsReview, correctionProgressStopReason, correctionResultsForJob, correctionsStalled, currentUnresolvedCorrections, shouldSkipCorrectionDetail, unresolvedCorrections } from "../src/shared/corrections";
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

test("new progress evidence is versioned, specific, and required only for the new contract", () => {
  const progress = { version: 1, outcome: "improved", evidence: "The torso and arm boundary is softer in the result." };
  const parse = (entry: unknown, requireProgress = false) => parseCorrectionReview(JSON.stringify({ corrections: [entry] }), [annotations[0]], [], { requireProgress });
  assert.equal(parse({ ...entries[0], progress }).corrections[0].progress?.outcome, "improved");
  assert.equal(parse(entries[0]).corrections[0].progress, undefined, "legacy reviews remain readable without fabricated progress");
  assert.throws(() => parse(entries[0], true), /missing or invalid progress/);
  for (const invalid of [null, { ...progress, version: 2 }, { ...progress, outcome: "better" }, { ...progress, evidence: " " }])
    assert.throws(() => parse({ ...entries[0], progress: invalid }), /missing or invalid progress/);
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

test("correction stops count only results from the submitted contract", () => {
  const review: CorrectionReview = {
    id: "review", created_at: "now", status: "uncertain",
    corrections: [
      { ...entries[0], status: "satisfied" },
      { annotation_id: "control-deferred", status: "uncertain", evidence: "Deferred setting was mentioned.", repair_instruction: "" },
    ],
    disagreements: ["control-deferred"],
  };
  const job = { annotation_snapshots: [annotations[0]], deferred_controls: [{ control_key: "deferred" }], correction_review: review } as Job;
  const visible = correctionResultsForJob(job);
  assert.deepEqual(visible.corrections.map((item) => item.annotation_id), [annotations[0].id]);
  assert.deepEqual(visible.disagreements, []);
  assert.equal(automaticRepairNeedsReview(review, new Set([annotations[0].id])), false);

  review.corrections[0].status = "satisfied";
  review.disagreements = [annotations[0].id, "control-deferred"];
  const disputed = correctionResultsForJob(job);
  assert.deepEqual(disputed.disagreements, [annotations[0].id]);
  assert.equal(disputed.corrections[0].status, "uncertain", "a disputed item cannot be displayed as satisfied");
  const current = { ...annotations[0], scene_id: "scene", created_at: "now", image_path: "parent.png", image_hash: "",
    points: [], region_label: "Chest", guide_path: "guide.png", slider_targets: {}, clarifying_question: "",
    analysis_error: "", base_targets: {} } as Annotation;
  assert.equal(currentUnresolvedCorrections(job, [current])[0]?.status, "uncertain",
    "a submitted disagreement remains unresolved for the automatic stop decision");
  assert.equal(automaticRepairNeedsReview(review, new Set([annotations[0].id])), true);
});

test("automatic repair requires agreed outcomes and valid locatable defect evidence", () => {
  const passes: CorrectionAssessment[] = ["overview", "detail"].map((pass) => ({ pass: pass as CorrectionAssessment["pass"],
    prompt: "check", status: "needs_changes", corrections: [{ ...entries[0], status: "unmet", repair_instruction: "Straighten chest edges.",
      remaining_regions: [{ x: .2, y: .3, width: .1, height: .1 }],
      progress: { version: 1, outcome: "improved", evidence: "The chest angle is closer to the requested grid alignment." } }] }));
  const review = { id: "review", created_at: "now", assessments: passes, ...reconcileCorrections(passes, [annotations[0]]) };
  assert.equal(automaticRepairNeedsReview(review), false);
  delete passes[0].corrections[0].remaining_regions;
  assert.equal(automaticRepairNeedsReview(review), true);
  for (const remaining_regions of [[{ x: .95, y: .2, width: .1, height: .2 }], [{ x: 0, y: 0, width: -1, height: .2 }], [{ x: 0, y: 0, width: "wide", height: .2 }]]) {
    assert.throws(() => parseCorrectionReview(JSON.stringify({ corrections: [{ ...entries[0], remaining_regions }] }), [annotations[0]]), /invalid remaining/);
  }
});

test("progress stops only on agreed non-improvement or regression and never infers from legacy visual change", () => {
  const annotation = { ...annotations[0], region_label: "Chest" } as Annotation;
  const make = (outcomes: [string, string], completion: "unmet" | "satisfied" = "unmet") => {
    const passes: CorrectionAssessment[] = ["overview", "detail"].map((pass, index) => ({
      pass: pass as CorrectionAssessment["pass"], status: completion === "unmet" ? "needs_changes" : "passed", prompt: "check", corrections: [{
        annotation_id: annotation.id, status: completion,
        visible_change: "changed", // A changed image can still make no progress or regress.
        evidence: `${pass} assessment.`, repair_instruction: completion === "unmet" ? "Soften the torso and arm boundary." : "",
        remaining_regions: completion === "unmet" ? [{ x: .2, y: .3, width: .1, height: .1 }] : [],
        progress: { version: 1, outcome: outcomes[index] as "improved" | "unchanged" | "regressed" | "uncertain", evidence: `${pass} compares the requested torso and arm boundary.` },
      }],
    }));
    const review = { id: "review", created_at: "now", assessments: passes, ...reconcileCorrections(passes, [annotations[0]]) } as CorrectionReview;
    return { generation_strategy: "edit", annotation_snapshots: structuredClone(annotations), correction_review: review } as Job;
  };
  const current = [annotation];
  for (const outcome of ["unchanged", "regressed"] as const) {
    const job = make([outcome, outcome]);
    assert.equal(correctionProgressStopReason(job, current), outcome === "unchanged" ? "no_improvement" : "regressed");
    assert.equal(correctionsStalled(job, current), true, "an initial edit needs no failed whole-sheet redraw before stopping");
  }
  const improved = make(["improved", "improved"]);
  assert.equal(correctionProgressStopReason(improved, current), undefined, "an incomplete but improved correction may continue");
  assert.equal(correctionsStalled(improved, current), false);
  const alreadySatisfied = make(["unchanged", "unchanged"], "satisfied");
  assert.equal(alreadySatisfied.correction_review?.status, "passed");
  assert.equal(correctionProgressStopReason(alreadySatisfied, current), undefined);

  const disagreement = make(["improved", "regressed"]);
  assert.equal(automaticRepairNeedsReview(disagreement.correction_review!), true);
  assert.equal(correctionProgressStopReason(disagreement, current), undefined);
  const uncertain = make(["uncertain", "uncertain"]);
  assert.equal(automaticRepairNeedsReview(uncertain.correction_review!), true);
  assert.equal(correctionProgressStopReason(uncertain, current), undefined);

  const second = { ...annotations[1], region_label: "Moss" } as Annotation;
  const mixedPasses: CorrectionAssessment[] = ["overview", "detail"].map((pass) => ({
    pass: pass as CorrectionAssessment["pass"], status: "needs_changes", prompt: "check",
    corrections: [
      { annotation_id: annotations[0].id, status: "unmet", evidence: "Chest still needs work.", repair_instruction: "Align chest.",
        remaining_regions: [{ x: .2, y: .3, width: .1, height: .1 }], progress: { version: 1, outcome: "improved", evidence: "Chest angle moved toward the requested grid." } },
      { annotation_id: annotations[1].id, status: "unmet", evidence: "Moss remains.", repair_instruction: "Remove moss.",
        remaining_regions: [{ x: .4, y: .3, width: .1, height: .1 }], progress: { version: 1, outcome: "regressed", evidence: "Moss coverage increased." } },
    ],
  }));
  const mixedReview = { id: "mixed", created_at: "now", assessments: mixedPasses,
    ...reconcileCorrections(mixedPasses, annotations.slice(0, 2)) } as CorrectionReview;
  const mixedJob = { annotation_snapshots: annotations.slice(0, 2), correction_review: mixedReview } as Job;
  assert.equal(automaticRepairNeedsReview(mixedReview), true, "one regression cannot be hidden by another improvement");
  assert.equal(correctionProgressStopReason(mixedJob, [annotation, second]), undefined);

  const legacy = make(["improved", "improved"]);
  for (const pass of legacy.correction_review!.assessments!) delete pass.corrections[0].progress;
  for (const pass of legacy.correction_review!.assessments!) pass.corrections[0].visible_change = "unchanged";
  Object.assign(legacy.correction_review!, reconcileCorrections(legacy.correction_review!.assessments!, [annotations[0]]));
  assert.equal(automaticRepairNeedsReview(legacy.correction_review!), true, "legacy visible_change cannot authorize automatic continuation");
  assert.equal(correctionProgressStopReason(legacy, current), undefined);

  assert.equal(correctionsStalled(make(["unchanged", "unchanged"]), [{ ...annotation, comment: "Keep the chest." }]), false);
  assert.equal(correctionsStalled(make(["unchanged", "unchanged"]), [{ ...annotation, excluded_from_refinement: true }]), false);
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
    remaining_regions: [{ x: .2, y: .3, width: .1, height: .1 }],
    progress: { version: 1, outcome: "improved", evidence: "The chest is closer to the requested grid alignment." },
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
  assert.equal(automaticRepairNeedsReview(job.correction_review!), false, "an explicit one-pass policy may continue only with observed improvement");
  const unchanged = structuredClone(job.correction_review!);
  unchanged.assessments![0].corrections[0].progress!.outcome = "unchanged";
  unchanged.assessments![0].corrections[0].progress!.evidence = "The requested chest alignment did not change.";
  assert.equal(automaticRepairNeedsReview(unchanged), true, "one conditional pass cannot independently confirm no progress");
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
