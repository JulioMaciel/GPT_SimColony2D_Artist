import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  collectUsageLedger,
  summarizeUsage,
  summarizeUsageByCategory,
} from "../src/shared/usage";
import { writeUsageBaselineReport } from "../src/main/usage-report";
import type { Library } from "../src/shared/types";

function fixture(): Library {
  const responseUsage = {
    input_tokens: 100,
    output_tokens: 10,
    total_tokens: 110,
    input_tokens_details: { cached_tokens: 20, cache_write_tokens: 4 },
  };
  return {
    schema_version: 1,
    created_at: "2026-10-20T00:00:00Z",
    scenes: [],
    revisions: [{
      id: "revision-copy", created_at: "2026-10-20T10:01:00Z", scene_id: "scene-1",
      parent_id: "", job_id: "job-1", status: "accepted", image_path: "", thumbnail_path: "",
      targets: {}, prompt: "", guide_ids: [], reference_ids: [], sha256: "", width: 1, height: 1,
      response_id: "response-generation", usage: responseUsage,
    }],
    jobs: [{
      id: "job-1", created_at: "2026-10-20T10:00:00Z", scene_id: "scene-1", parent_id: "",
      targets: {}, note: "", prompt: "private prompt ignored by the report", references: [], guide_ids: [],
      reference_ids: [], state: "imported", result_revision_id: "revision-copy",
      generation_started_at: "2026-10-20T10:00:00Z", generated_at: "2026-10-20T10:00:10Z",
      response_id: "response-generation",
      usage: { response: responseUsage, image_generation: {} },
      image_usage: {},
      parent_snapshot: {
        response_id: "response-generation", usage: responseUsage,
        correction_review: { response_id: "nested-check", usage: { input_tokens: 900 } },
      },
      correction_review: {
        id: "review-current", created_at: "2026-10-20T10:02:00Z", status: "passed",
        response_id: "summary-check", usage: { input_tokens: 900 },
        assessments: [{ pass: "overview", status: "passed", response_id: "response-check",
          usage: { input_tokens: 0, output_tokens: 0 } }],
      },
      correction_review_runs: [{
        id: "review-current", created_at: "2026-10-20T10:02:00Z", status: "passed",
        assessments: [{ pass: "overview", status: "passed", response_id: "response-check",
          usage: { input_tokens: 0, output_tokens: 0 } }],
      }],
    }],
    guides: [],
    feedback: [{
      id: "feedback-1", created_at: "2026-10-20T10:03:00Z", scene_id: "scene-1",
      revision_id: "revision-copy", decision: "accepted", score: 8, guide_learning_status: "completed",
      guide_learning_response_id: "response-learning-retry",
      guide_learning_usage: { input_tokens: 7, output_tokens: 2 },
      guide_learning_runs: [
        { id: "learning-failed", created_at: "2026-10-20T10:03:00Z", status: "failed",
          response_id: "response-learning-failed", usage: { input_tokens: 5, output_tokens: 1 },
          history: [{ response_id: "response-generation", usage: responseUsage }] },
        { id: "learning-retry", created_at: "2026-10-20T10:04:00Z", status: "completed",
          response_id: "response-learning-retry", usage: { input_tokens: 7, output_tokens: 2 } },
      ],
    }],
    references: [],
    annotations: [{
      id: "failed-highlight", status: "failed", analysis_error: "provider unavailable",
      analysis_started_at: "2026-10-20T10:06:00Z", analysis_runs: [],
    }],
    refinement_drafts: [],
    style_sessions: [],
    learn_sessions: [{
      id: "discussion-1", created_at: "2026-10-20T10:05:00Z", reference_path: "", reference_name: "Reference",
      guide_id: "", guide_text: "", messages: [], instruction_proposals: "", status: "ready", last_error: "",
      requests: [{ created_at: "2026-10-20T10:05:00Z", response_id: "response-discussion",
        usage: { input_tokens: 70, output_tokens: 4, total_tokens: 74,
          input_tokens_details: { cached_tokens: 11, cache_write_tokens: 3 } },
        image_usage: { output_tokens: 6 }, cost_usd_estimate: null }],
    }],
  } as unknown as Library;
}

test("usage ledger deduplicates copies, keeps attempts, and separates response and image-tool usage", () => {
  const ledger = collectUsageLedger(fixture());
  const summary = summarizeUsage(ledger.entries, ledger);
  const byCategory = summarizeUsageByCategory(ledger);

  assert.equal(ledger.entries.length, 6);
  assert.deepEqual(ledger.entries.map((entry) => entry.responseId).filter(Boolean).sort(), [
    "response-check", "response-discussion", "response-generation",
    "response-learning-failed", "response-learning-retry",
  ]);
  assert.equal(ledger.duplicateResponseRecords, 0);
  assert.equal(byCategory.score_learning.requestCount, 2);
  assert.equal(byCategory.correction_assessment.requestCount, 1);
  assert.equal(summary.responseUsage.inputTokens, 182);
  assert.equal(summary.responseUsage.outputTokens, 17);
  assert.equal(summary.responseUsage.cacheReadTokens, 31);
  assert.equal(summary.responseUsage.cacheWriteTokens, 7);
  assert.equal(summary.responseUsage.recordedRequests, 5);
  assert.equal(summary.responseUsage.unavailableRequests, 1);
  assert.equal(summary.toolUsage.recordedRequests, 1);
  assert.equal(summary.toolUsage.outputTokens, 6);
  assert.equal(summary.toolUsage.unavailableRequests, 1);
  assert.equal(summary.toolUsage.notApplicableRequests, 4);
  assert.equal(summary.failedRequestsWithoutResponseUsage, 1);
  assert.equal(summary.costEstimates.totalUsd, null);
  assert.equal(ledger.entries.find((entry) => entry.responseId === "response-check")?.responseUsage.availability, "recorded");
  const generation = ledger.entries.find((entry) => entry.responseId === "response-generation")!;
  assert.deepEqual(generation.usageEnvelope?.response, {
    input_tokens: 100, output_tokens: 10, total_tokens: 110,
    input_tokens_details: { cached_tokens: 20, cache_write_tokens: 4 },
  });
  assert.deepEqual(generation.imageUsageEnvelope, {});
});

test("response IDs deduplicate conflicts while distinct and legacy attempts remain separate", () => {
  const data = {
    jobs: [
      { id: "job-a", generation_started_at: "2026-10-20T10:00:00Z", state: "imported",
        response_id: "same-response", usage: { input_tokens: 3, output_tokens: 1 }, cost_usd_estimate: 0.01 },
      { id: "job-b", generation_started_at: "2026-10-20T10:01:00Z", state: "imported",
        response_id: "same-response", usage: { input_tokens: 9, output_tokens: 1 }, cost_usd_estimate: 0.02,
        generation_error: "Conflicting saved status." },
      { id: "job-c", generation_started_at: "2026-10-20T10:02:00Z", state: "imported",
        response_id: "different-response-a", usage: { input_tokens: 3, output_tokens: 1 }, prompt: "same prompt" },
      { id: "job-d", generation_started_at: "2026-10-20T10:03:00Z", state: "imported",
        response_id: "different-response-b", usage: { input_tokens: 3, output_tokens: 1 }, prompt: "same prompt" },
    ],
    annotations: [{ id: "annotation-1", guide_rule_reviews: [
      { created_at: "2026-10-20T11:00:00Z", prompt: "same prompt", usage: { input_tokens: 1 } },
      { created_at: "2026-10-20T11:00:00Z", prompt: "same prompt", usage: { input_tokens: 1 } },
    ] }],
  } as unknown as Library;

  const ledger = collectUsageLedger(data);
  assert.equal(ledger.entries.length, 5);
  assert.equal(ledger.duplicateResponseRecords, 1);
  assert.equal(ledger.inconsistentDuplicateRecords, 1);
  assert.equal(ledger.conflicts.length, 3);
  assert.equal(summarizeUsage(ledger.entries, ledger).conflictingDuplicateRecords, 1);
  assert.equal(ledger.entries.find((entry) => entry.responseId === "same-response")?.responseUsage.inputTokens, 3);
  assert.equal(ledger.entries.filter((entry) => !entry.responseId).length, 2);
});

test("provider response attempt files keep retries distinct without double counting the job summary", () => {
  const data = {
    jobs: [{
      id: "generation-with-evidence",
      state: "generation_failed",
      generation_started_at: "2026-10-20T12:00:00Z",
      response_id: "response-second",
      usage: { input_tokens: 19, output_tokens: 4 },
      image_usage: { output_tokens: 8 },
      provider_response_runs: [
        { id: "attempt-one", created_at: "2026-10-20T11:59:00Z", status: "failed",
          provider_status: "incomplete", response_id: "response-first",
          usage: { input_tokens: 11, output_tokens: 2 }, image_usage: { output_tokens: 5 } },
        { id: "attempt-two", created_at: "2026-10-20T12:01:00Z", status: "completed",
          provider_status: "completed", response_id: "response-second",
          usage: { input_tokens: 19, output_tokens: 4 }, image_usage: { output_tokens: 8 } },
      ],
    }],
  } as unknown as Library;
  const ledger = collectUsageLedger(data);
  assert.equal(ledger.entries.length, 2);
  assert.equal(ledger.duplicateResponseRecords, 0);
  assert.deepEqual(ledger.entries.map((entry) => entry.responseId), ["response-first", "response-second"]);
  assert.equal(summarizeUsage(ledger.entries).responseUsage.inputTokens, 30);
  assert.equal(summarizeUsage(ledger.entries).toolUsage.outputTokens, 13);
});

test("text-only requests mark image-tool usage not applicable instead of missing", () => {
  const data = {
    learn_sessions: [{
      id: "discussion-text-only",
      reference_name: "Reference",
      messages: [{ role: "assistant", text: "A text response." }],
      requests: [{ created_at: "2026-10-20T12:00:00Z", response_id: "text-response",
        usage: { input_tokens: 4, output_tokens: 2 }, image_usage: {} }],
    }],
  } as unknown as Library;
  const ledger = collectUsageLedger(data);
  assert.equal(ledger.entries[0].toolUsage.availability, "not_applicable");
  assert.equal(summarizeUsage(ledger.entries).toolUsage.notApplicableRequests, 1);
  assert.equal(summarizeUsage(ledger.entries).toolUsage.unavailableRequests, 0);
});

test("offline report shares UI accounting and leaves its source manifest unchanged", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "usage-baseline-"));
  const libraryDir = path.join(root, "library");
  const outputDir = path.join(root, "reports");
  const sourcePath = path.join(libraryDir, "library.json");
  fs.mkdirSync(libraryDir, { recursive: true });
  fs.writeFileSync(sourcePath, JSON.stringify(fixture()));
  const before = fs.readFileSync(sourcePath);
  const beforeHash = createHash("sha256").update(before).digest("hex");
  try {
    const expected = summarizeUsage(collectUsageLedger(fixture()).entries);
    const written = writeUsageBaselineReport(sourcePath, outputDir);
    const after = fs.readFileSync(sourcePath);
    const saved = JSON.parse(fs.readFileSync(written.jsonPath, "utf8"));

    assert.deepEqual(after, before);
    assert.equal(written.report.sourceManifestSha256, beforeHash);
    assert.equal(written.report.sourceManifestReadOnlyVerified, true);
    assert.equal(written.report.requests.total, expected.requestCount);
    assert.equal(written.report.requests.byCategory.score_learning.requestCount, 2);
    assert.deepEqual(written.report.responseUsage, expected.responseUsage);
    assert.equal(written.report.toolUsage.outputTokens, 6);
    assert.equal(written.report.costEstimates.totalUsd, null);
    assert.equal(saved.requests.total, expected.requestCount);
    assert.doesNotMatch(fs.readFileSync(written.markdownPath, "utf8"), /private prompt ignored/);
    assert.doesNotMatch(JSON.stringify(saved), /private prompt ignored/);
    assert.throws(() => writeUsageBaselineReport(sourcePath, path.join(libraryDir, "reports")), /outside the production library/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
