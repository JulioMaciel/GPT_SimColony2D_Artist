import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildCorrectionReplayReport, writeCorrectionReplayReport } from "../src/main/correction-replay-report";
import type { CorrectionAssessment, CorrectionReview, Job } from "../src/shared/types";

function assessment(pass: "overview" | "detail", rows: { id: string; status: "satisfied" | "unmet" | "uncertain" | "superseded" }[]): CorrectionAssessment {
  return {
    pass,
    status: rows.some((row) => row.status === "unmet") ? "needs_changes" : rows.some((row) => row.status === "uncertain") ? "uncertain" : "passed",
    prompt: pass,
    corrections: rows.map((row) => ({ annotation_id: row.id, status: row.status, evidence: `${pass} evidence for ${row.id}.`,
      repair_instruction: row.status === "unmet" ? `Fix ${row.id}.` : "" })),
  };
}

function review(id: string, overview: CorrectionAssessment, detail: CorrectionAssessment): CorrectionReview {
  return { id, created_at: "2026-10-20T12:00:00Z", status: "uncertain", corrections: [], assessments: [overview, detail] };
}

test("counterfactual replay deduplicates review aliases and treats disagreements and missing tokens honestly", () => {
  const fourIds = ["a", "b", "c", "d"];
  const falseFailureReview = review("pair-false-failures", assessment("overview", fourIds.map((id) => ({ id, status: "unmet" })),),
    assessment("detail", fourIds.map((id) => ({ id, status: "satisfied" }))));
  falseFailureReview.assessments![1].usage = { input_tokens: 100, output_tokens: 50, input_tokens_details: { cached_tokens: 8 } };
  const wallReview = review("pair-wall", assessment("overview", [{ id: "wall", status: "unmet" }]),
    assessment("detail", [{ id: "wall", status: "unmet" }]));
  const unknownUsageReview = review("pair-unknown-usage", assessment("overview", [{ id: "e", status: "unmet" }]),
    assessment("detail", [{ id: "e", status: "unmet" }]));
  const legacyAlias = { created_at: "2020-01-01T00:00:00Z", status: "passed", corrections: [], assessments: [
    assessment("overview", [{ id: "legacy", status: "satisfied" }]),
    assessment("detail", [{ id: "legacy", status: "satisfied" }]),
  ] } as unknown as CorrectionReview;
  const jobs = [
    { id: "job-a", annotation_snapshots: fourIds.map((id) => ({ id })), references: [],
      correction_review_runs: [falseFailureReview], correction_review: structuredClone(falseFailureReview) },
    { id: "job-b", annotation_snapshots: [{ id: "wall" }], references: [{ role: "Wall construction target", target_annotation_ids: ["wall"] }], correction_review: wallReview },
    { id: "job-c", annotation_snapshots: [{ id: "e" }], references: [], correction_review: unknownUsageReview },
    { id: "job-d", annotation_snapshots: [{ id: "legacy" }], references: [],
      correction_review_runs: [structuredClone(legacyAlias), structuredClone(legacyAlias)], correction_review: structuredClone(legacyAlias) },
  ] as unknown as Job[];
  const report = buildCorrectionReplayReport({ jobs }, "fixture-hash", "2026-10-20T12:30:00.000Z");
  assert.deepEqual(report.reviewAttempts, { unique: 5, completePairs: 5, incompleteOrUnpaired: 0 });
  assert.equal(report.replay.eligibleReviews, 2);
  assert.equal(report.replay.detailCallsThatWouldBeSkipped, 2);
  assert.equal(report.replay.overviewUnmetDetailSatisfiedPotentialFalseFailures, 4);
  assert.equal(report.replay.disagreementItems, 4);
  assert.equal(report.replay.detailTokenMeasurementsComplete, 1);
  assert.equal(report.replay.detailTokenMeasurementsUnavailable, 1);
  assert.equal(report.replay.detailTokensKnownSubtotal, 150);
  assert.equal(report.replay.detailTokensAvoidedIfAllMeasurementsKnown, null);
  assert.equal(report.wallTargets.reviewsWithTargets, 1);
  assert.equal(report.wallTargets.allOverviewUnmetReviewsExcluded, 1);
  assert.equal(report.wallTargets.targetedCorrectionsInExcludedReviews, 1);
  assert.equal(report.downstreamRedrawCost.status, "unavailable");
});

test("replay report reads a manifest directly, writes outside the library and verifies the source stayed unchanged", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "correction-replay-"));
  const libraryRoot = path.join(root, "library");
  const output = path.join(root, "report");
  fs.mkdirSync(libraryRoot, { recursive: true });
  const source = path.join(libraryRoot, "library.json");
  fs.writeFileSync(source, JSON.stringify({ jobs: [] }), "utf8");
  const before = fs.readFileSync(source);
  try {
    const result = writeCorrectionReplayReport(source, output);
    assert.equal(result.report.sourceManifestReadOnlyVerified, true);
    assert.deepEqual(fs.readFileSync(source), before);
    assert.ok(fs.existsSync(result.jsonPath));
    assert.ok(fs.existsSync(result.markdownPath));
    assert.match(fs.readFileSync(result.markdownPath, "utf8"), /potential false failures, not ground truth/i);
    assert.throws(() => writeCorrectionReplayReport(source, path.join(libraryRoot, "reports")), /outside the source library/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
