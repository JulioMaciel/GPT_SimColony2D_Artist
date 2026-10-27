import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Job } from "../src/shared/types";
import { correctionEffortSummary, correctionProgressSummary } from "../src/shared/correction-effort";

const fixture = JSON.parse(fs.readFileSync(path.resolve("tests/fixtures/blacksmith-torso-boundary/repair-case.json"), "utf8"));
const asJob = (value: Partial<Job>) => ({
  id: "job", created_at: "2026-10-24T10:00:00.000Z", scene_id: "scene", parent_id: "parent",
  targets: {}, note: "", prompt: "", references: [], guide_ids: [], reference_ids: [], state: "imported",
  result_revision_id: "revision", scene_snapshot: {} as Job["scene_snapshot"], ...value,
} as Job);

test("legacy blacksmith history reports saved counts and usage without inventing durations or progress", () => {
  const version = fixture.versions.find((item: { label: string }) => item.label === "V2");
  const job = asJob({
    automatic_correction: { root_job_id: "root", attempt: 0, limit: 3, next_job_id: "next" },
    targets: version.effective_controls,
    provider_response_runs: [{ id: "image-1", created_at: version.created_at, status: "completed",
      usage: { total_tokens: version.generation_usage.mainline_total_tokens },
      image_usage: { total_tokens: version.generation_usage.image_model_total_tokens } }],
    correction_review: { id: "review", created_at: version.created_at, status: "needs_changes", corrections: [
      { annotation_id: "boundary", status: "unmet", evidence: "Heavier outlines", repair_instruction: "Soften the boundary" },
    ], assessments: version.review.assessments.map((assessment: { pass: "overview" | "detail"; total_tokens: number }, index: number) => ({
      id: `review-${index}`, pass: assessment.pass, status: "needs_changes", corrections: [], prompt: "",
      response_id: `response-${index}`, usage: { total_tokens: assessment.total_tokens },
    })) },
    cost_usd_estimate: null,
  });

  const summary = correctionEffortSummary(job);
  assert.equal(summary.imageRequests, 1);
  assert.equal(summary.reviewCalls, 2);
  assert.equal(summary.generationMs, null, "the historical fixture has no generation timestamps");
  assert.equal(summary.reviewMs, null, "older assessments do not have saved durations");
  assert.equal(summary.totalCallMs, null, "a partial duration must not look like a complete total");
  assert.equal(summary.generationResponseTokens.totalTokens, 7673);
  assert.equal(summary.imageToolTokens.totalTokens, 3105);
  assert.equal(summary.reviewResponseTokens.totalTokens, 10189);
  assert.equal(summary.generationCostUsd, null);
  assert.equal(correctionProgressSummary(job), "Not recorded by this check");
});

test("new records sum retries and review calls by separate usage scopes", () => {
  const job = asJob({
    generation_started_at: "2026-10-24T10:00:00.000Z",
    generated_at: "2026-10-24T10:00:08.000Z",
    provider_response_runs: [
      { id: "image-1", created_at: "2026-10-24T10:00:01.000Z", status: "failed",
        usage: { input_tokens: 10, output_tokens: 3 }, image_usage: { input_tokens: 5, output_tokens: 1 } },
      { id: "image-2", created_at: "2026-10-24T10:00:05.000Z", status: "completed",
        usage: { input_tokens: 20, output_tokens: 7 }, image_usage: { input_tokens: 8, output_tokens: 2 },
        cost_usd_estimate: 0.02, cost_estimate_complete: true },
    ],
    correction_review_runs: [{ id: "review", created_at: "2026-10-24T10:00:09.000Z", status: "needs_changes", corrections: [],
      assessments: [
        { id: "overview", pass: "overview", status: "needs_changes", corrections: [], prompt: "", response_id: "r1",
          duration_ms: 100, usage: { input_tokens: 30, output_tokens: 4 } },
        { id: "detail", pass: "detail", status: "needs_changes", corrections: [], prompt: "", response_id: "r2",
          duration_ms: 160, usage: { input_tokens: 40, output_tokens: 6 } },
      ] }],
  });
  const summary = correctionEffortSummary(job);
  assert.equal(summary.imageRequests, 2);
  assert.equal(summary.reviewCalls, 2);
  assert.equal(summary.generationMs, null, "multiple image attempts have no individual saved timing");
  assert.equal(summary.reviewMs, 260);
  assert.equal(summary.totalCallMs, null);
  assert.equal(summary.generationResponseTokens.inputTokens, 30);
  assert.equal(summary.imageToolTokens.inputTokens, 13);
  assert.equal(summary.reviewResponseTokens.inputTokens, 70);
  assert.equal(summary.generationCostUsd, 0.02);
  assert.equal(summary.generationCostComplete, false, "one retry has no saved estimate");
});

test("complete one-image timing reports summed model-call time and mixed progress", () => {
  const job = asJob({
    generation_started_at: "2026-10-24T10:00:00.000Z",
    generated_at: "2026-10-24T10:00:08.000Z",
    provider_response_runs: [{ id: "image", created_at: "2026-10-24T10:00:00.000Z", status: "completed",
      usage: { input_tokens: 100, output_tokens: 20 }, cost_usd_estimate: 0.03, cost_estimate_complete: true }],
    correction_review_runs: [{ id: "review", created_at: "2026-10-24T10:00:09.000Z", status: "needs_changes", corrections: [],
      assessments: [
        { id: "overview", pass: "overview", status: "needs_changes", corrections: [], prompt: "", response_id: "r1",
          duration_ms: 500, usage: { input_tokens: 30, output_tokens: 4 } },
        { id: "detail", pass: "detail", status: "needs_changes", corrections: [], prompt: "", response_id: "r2",
          duration_ms: 700, usage: { input_tokens: 40, output_tokens: 6 } },
      ] }],
    correction_review: { id: "review", created_at: "2026-10-24T10:00:09.000Z", status: "needs_changes", corrections: [
      { annotation_id: "a", status: "unmet", evidence: "Still visible", repair_instruction: "Soften it",
        progress: { version: 1, outcome: "improved", evidence: "The edge is less prominent." } },
      { annotation_id: "b", status: "unmet", evidence: "Still visible", repair_instruction: "Soften it",
        progress: { version: 1, outcome: "unchanged", evidence: "No visible change." } },
    ] },
  });
  const summary = correctionEffortSummary(job);
  assert.equal(summary.generationMs, 8000);
  assert.equal(summary.reviewMs, 1200);
  assert.equal(summary.totalCallMs, 9200);
  assert.equal(summary.generationCostComplete, true);
  assert.equal(correctionProgressSummary(job), "Mixed across requested changes or views");
});

test("an untouched saved job is not reported as a zero-duration review", () => {
  const summary = correctionEffortSummary(asJob({}));
  assert.equal(summary.imageRequests, 0);
  assert.equal(summary.reviewCalls, 0);
  assert.equal(summary.generationMs, null);
  assert.equal(summary.reviewMs, 0);
  assert.equal(summary.totalCallMs, null);
});
