import assert from "node:assert/strict";
import test from "node:test";
import type { AnnotationSnapshot, CorrectionAssessment, CreatureRepairContractV1, CreatureView } from "../src/shared/types";
import { automaticRepairNeedsReview } from "../src/shared/corrections";
import { parseCorrectionReview, reconcileCorrections } from "../src/main/corrections";
import { creatureVisualReviewPrompt } from "../src/main/creature-prompts";

const views: CreatureView[] = ["north", "east", "south"];
const annotations: AnnotationSnapshot[] = [
  { id: "boundary", revision_id: "source", comment: "Soften the torso and arm separation.", instruction: "Reduce the boundary prominence.",
    instruction_source: "generated", turns: [], status: "ready" },
  { id: "hair-control", revision_id: "source", comment: "Increase hair detail.", instruction: "Add a little more hair detail.",
    instruction_source: "generated", turns: [], status: "ready" },
];
const contract: CreatureRepairContractV1 = {
  version: 1, correction_id: "boundary", source_revision_id: "source", source_image_sha256: "source-hash",
  parent_revision_id: "parent", parent_sha256: "parent-hash", original_comment: annotations[0].comment,
  interpreted_instruction: annotations[0].instruction, user_note: "", target_boundary: annotations[0].instruction,
  intended_visible_change: annotations[0].instruction, scope: "all_views", requested_views: views,
  allowed_changes: ["The internal boundary may change."],
  preserved_features: ["identity and alignment", "hair and facial details"],
  preservation_exception: "The boundary is explicitly allowed to change.",
};
const submittedControls = [{ annotation_id: "hair-control", control_key: "hair_detail", label: "Hair detail", target: 4, instruction: "Increase hair detail." }];
const expected = { contract, submittedControls, pass: "overview" as const };
const correction = (annotation_id: string, status: "satisfied" | "unmet" | "uncertain" = "satisfied") => ({
  annotation_id, status, evidence: "The request was checked against the clean Parent and result.",
  repair_instruction: status === "unmet" ? "Adjust the requested feature." : "",
  visible_change: "changed",
  progress: { version: 1, outcome: "improved", evidence: "The requested feature moved toward the target." },
  remaining_regions: status === "unmet" ? [{ x: 0.2, y: 0.2, width: 0.1, height: 0.1 }] : [],
});
function rawReview(options: { boundary?: Partial<Record<CreatureView, "satisfied" | "unmet" | "uncertain">>;
  preservation?: string; detailBasis?: "paired_closeup" | "whole_sheet_only" | "insufficient"; active?: "satisfied" | "unmet" | "uncertain" } = {}) {
  return {
    corrections: [correction("boundary"), correction("hair-control")],
    creature_visual_checks: {
      version: 1,
      views: views.map((view) => ({
        view,
        boundary: {
          status: options.boundary?.[view] || "satisfied",
          progress: { version: 1, outcome: options.boundary?.[view] === "unmet" ? "improved" : "improved",
            evidence: "The torso and arm separation is less prominent in this view." },
          evidence: "The internal contour is visibly softer in this view.",
          evidence_basis: options.detailBasis || "whole_sheet",
        },
        preservation: contract.preserved_features.map((feature) => ({
          feature, status: options.preservation || "preserved", evidence: "The feature is compared with the clean Parent.",
        })),
        active_targets: [{ control_key: "hair_detail", target: 4, status: options.active || "satisfied",
          evidence: "The submitted hair detail target is visible in this view." }],
      })),
    },
  };
}
function parse(value: unknown, pass: "overview" | "detail" = "overview", availableCropViews: CreatureView[] = []) {
  return parseCorrectionReview(JSON.stringify(value), annotations, [], { requireProgress: true,
    creatureReview: { ...expected, pass, availableCropViews } });
}
function assessment(pass: "overview" | "detail", result: ReturnType<typeof parse>): CorrectionAssessment {
  return { id: pass, created_at: "2026-10-24T00:00:00.000Z", pass, status: result.status, corrections: result.corrections,
    creature_visual_checks: result.creature_visual_checks, prompt: "CREATURE VISUAL REVIEW CONTRACT — VERSION 1",
    duration_ms: 37, usage: { input_tokens: 100, output_tokens: 20 } };
}

test("the complete submitted creature checklist requires every requested view, preservation feature, and submitted control", () => {
  const prompt = creatureVisualReviewPrompt(contract, submittedControls);
  assert.match(prompt, /CREATURE VISUAL REVIEW CONTRACT — VERSION 1/);
  assert.match(prompt, /preexisting_noncompliance/);
  assert.match(prompt, /target_boundary/);
  assert.match(prompt, /hair_detail/);
  assert.doesNotMatch(prompt, /deferred ornament/);
  const parsed = parse(rawReview());
  assert.equal(parsed.status, "passed");
  assert.deepEqual(parsed.creature_visual_checks?.views.map((item) => item.view), views);
  assert.equal(parsed.creature_visual_checks?.views[0].preservation.length, 2);
  assert.deepEqual(parsed.creature_visual_checks?.views[0].active_targets.map((item) => item.control_key), ["hair_detail"]);
  const incomplete = rawReview();
  incomplete.creature_visual_checks.views.pop();
  assert.throws(() => parse(incomplete), /omitted or added a requested creature view/);
  const deferredClaim = rawReview();
  deferredClaim.creature_visual_checks.views[0].active_targets.push({
    control_key: "ornament", target: 9, status: "satisfied", evidence: "Unsubmitted control.",
  });
  assert.throws(() => parse(deferredClaim), /invalid or duplicate submitted control/);
});

test("style-only reviews tolerate an omitted empty preservation list without weakening repair evidence", () => {
  const styleControl = { annotation_id: "control-svg_style", control_key: "svg_style", label: "SVG drawing style", target: 75, instruction: "Simplify shell marks and matte fills." };
  const styleAnnotation: AnnotationSnapshot = { id: styleControl.annotation_id, revision_id: "parent", comment: styleControl.instruction,
    instruction: styleControl.instruction, instruction_source: "generated", turns: [], status: "ready" };
  const styleReview = {
    corrections: [correction(styleControl.annotation_id, "unmet")],
    creature_visual_checks: { version: 1, views: views.map((view) => ({ view,
      active_targets: [{ control_key: "svg_style", target: 75, status: "unmet", evidence: "The shell still has mottled marks." }] })) },
  };
  const parseStyle = (value: unknown) => parseCorrectionReview(JSON.stringify(value), [styleAnnotation], [], {
    requireProgress: true, creatureReview: { submittedControls: [styleControl], pass: "overview" },
  });
  const parsed = parseStyle(styleReview);
  assert.equal(parsed.status, "needs_changes");
  assert.ok(parsed.creature_visual_checks!.views.every((view) => view.preservation.length === 0));
  assert.match(creatureVisualReviewPrompt(undefined, [styleControl]), /preservation: \[\]/);
  const malformed = structuredClone(styleReview) as any;
  malformed.creature_visual_checks.views[0].preservation = null;
  assert.throws(() => parseStyle(malformed), /omitted the preservation checklist/);
  const missingTarget = structuredClone(styleReview);
  missingTarget.creature_visual_checks.views[0].active_targets = [];
  assert.throws(() => parseStyle(missingTarget), /omitted a submitted creature control/);
  const missingPreserved = rawReview() as any;
  delete missingPreserved.creature_visual_checks.views[0].preservation;
  assert.throws(() => parse(missingPreserved), /omitted the preservation checklist/);
});

test("a failed view and a two-pass disagreement remain visible instead of certifying the boundary", () => {
  const overview = parse(rawReview({ boundary: { east: "unmet" } }));
  assert.equal(overview.corrections.find((item) => item.annotation_id === "boundary")?.status, "unmet");
  assert.match(overview.corrections.find((item) => item.annotation_id === "boundary")?.repair_instruction || "", /east/);

  const left = parse(rawReview(), "overview");
  const right = parse(rawReview({ boundary: { south: "unmet" }, detailBasis: "paired_closeup" }), "detail", views);
  const merged = reconcileCorrections([assessment("overview", left), assessment("detail", right)], annotations, {
    creatureReview: { contract, submittedControls },
  });
  assert.equal(merged.corrections.find((item) => item.annotation_id === "boundary")?.status, "uncertain");
  assert.ok(merged.disagreements?.includes("boundary"));
  assert.equal(merged.creature_visual_checks?.views.find((item) => item.view === "south")?.boundary?.status, "uncertain");
});

test("a detail pass without a paired view crop cannot certify the boundary", () => {
  const detail = rawReview({ detailBasis: "whole_sheet_only" });
  const parsed = parse(detail, "detail");
  assert.equal(parsed.corrections.find((item) => item.annotation_id === "boundary")?.status, "uncertain");
  assert.ok(parsed.creature_visual_checks?.views.every((view) => view.boundary?.progress.outcome === "uncertain"));
  assert.throws(() => parse(rawReview({ detailBasis: "paired_closeup" }), "detail", ["north", "south"]), /close-up that was not supplied/);
});

test("inherited defects and new regressions are reported separately and stop automatic follow-ups", () => {
  for (const preservation of ["preexisting_noncompliance", "regressed"] as const) {
    const first = parse(rawReview({ preservation }));
    const second = parse(rawReview({ preservation, detailBasis: "paired_closeup" }), "detail", views);
    const merged = reconcileCorrections([assessment("overview", first), assessment("detail", second)], annotations, {
      creatureReview: { contract, submittedControls },
    });
    assert.equal(merged.corrections.find((item) => item.annotation_id === "boundary")?.status, "satisfied");
    assert.equal(merged.status, "uncertain");
    assert.equal(automaticRepairNeedsReview({ id: "review", created_at: "now", ...merged }, new Set(["boundary", "hair-control"])), true);
  }
});

test("per-pass usage and latency persist with the independently reconciled evidence", () => {
  const first = assessment("overview", parse(rawReview()));
  const second = assessment("detail", parse(rawReview({ detailBasis: "paired_closeup" }), "detail", views));
  const persisted = JSON.parse(JSON.stringify([first, second])) as CorrectionAssessment[];
  assert.equal(persisted[0].duration_ms, 37);
  assert.deepEqual(persisted[1].usage, { input_tokens: 100, output_tokens: 20 });
  const merged = reconcileCorrections(persisted, annotations, { creatureReview: { contract, submittedControls } });
  assert.equal(merged.creature_visual_checks?.views.length, 3);
});
