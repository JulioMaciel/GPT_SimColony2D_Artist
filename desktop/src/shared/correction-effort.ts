import type { CorrectionAssessment, CorrectionReview, Job, Usage } from "./types";

export interface TokenUsageTotal {
  inputTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  measuredRequests: number;
  requestCount: number | null;
}

export interface CorrectionEffortSummary {
  imageRequests: number | null;
  reviewCalls: number | null;
  unconfirmedReviewAttempts: number;
  generationMs: number | null;
  reviewMs: number | null;
  totalCallMs: number | null;
  generationResponseTokens: TokenUsageTotal;
  imageToolTokens: TokenUsageTotal;
  reviewResponseTokens: TokenUsageTotal;
  generationCostUsd: number | null;
  generationCostComplete: boolean;
}

interface UsageRecord { usage?: Usage; image_usage?: Usage }

function sumTokenField(records: UsageRecord[], field: "input_tokens" | "output_tokens"): number | null {
  const values = records.map((record) => record.usage?.[field]).filter((value): value is number =>
    typeof value === "number" && Number.isFinite(value));
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}

function sumTotalTokens(records: UsageRecord[]): number | null {
  const values = records.map((record) => record.usage?.total_tokens).filter((value): value is number =>
    typeof value === "number" && Number.isFinite(value));
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}

function tokenTotal(records: UsageRecord[], requestCount: number | null): TokenUsageTotal {
  const measuredRequests = records.filter((record) =>
    [record.usage?.input_tokens, record.usage?.output_tokens, record.usage?.total_tokens].some((value) =>
      typeof value === "number" && Number.isFinite(value))).length;
  return {
    inputTokens: sumTokenField(records, "input_tokens"),
    outputTokens: sumTokenField(records, "output_tokens"),
    totalTokens: sumTotalTokens(records),
    measuredRequests,
    requestCount,
  };
}

function validDuration(start?: string, end?: string): number | null {
  if (!start || !end) return null;
  const startMs = Date.parse(start), endMs = Date.parse(end);
  return Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs ? endMs - startMs : null;
}

function assessmentIdentity(review: CorrectionReview, assessment: CorrectionAssessment) {
  return assessment.id || assessment.response_id || assessment.provider_response_file ||
    `${review.id}:${assessment.pass}:${assessment.created_at || "unknown"}`;
}

function hasCallEvidence(assessment: CorrectionAssessment) {
  return !!(assessment.response_id || assessment.response_text || assessment.provider_response_file ||
    assessment.usage || assessment.image_usage);
}

function savedReviewCalls(job: Job) {
  const runs = job.correction_review_runs?.length
    ? job.correction_review_runs
    : job.correction_review ? [job.correction_review] : [];
  const seen = new Set<string>();
  const confirmed: CorrectionAssessment[] = [];
  let unconfirmedAttempts = 0;
  for (const review of runs) {
    const assessments = review.assessments || [];
    for (const assessment of assessments) {
      const key = assessmentIdentity(review, assessment);
      if (seen.has(key)) continue;
      seen.add(key);
      if (hasCallEvidence(assessment)) confirmed.push(assessment);
      else if (assessment.error || assessment.duration_ms !== undefined) unconfirmedAttempts += 1;
    }
    if (!assessments.length && (review.response_id || review.usage)) {
      const key = review.response_id || review.id;
      if (!seen.has(key)) {
        seen.add(key);
        confirmed.push({ pass: "overview", status: review.status, corrections: review.corrections,
          prompt: "", response_id: review.response_id, usage: review.usage });
      }
    }
  }
  const hasReviewEvidence = runs.some((review) => review.assessments?.length || review.response_id || review.usage || review.error);
  return {
    calls: confirmed,
    count: confirmed.length,
    unconfirmedAttempts,
    known: confirmed.length > 0 || !hasReviewEvidence,
  };
}

function imageRequestCount(job: Job): number | null {
  const attempts = job.provider_response_runs;
  if (attempts?.length) return attempts.length;
  if (job.response_id || job.generated_at) return 1;
  if (!job.generation_started_at) return 0;
  return null;
}

export function correctionEffortSummary(job: Job): CorrectionEffortSummary {
  const attempts = job.provider_response_runs || [];
  const imageRequests = imageRequestCount(job);
  const generationRecords: UsageRecord[] = attempts.length
    ? attempts
    : job.response_id || job.generated_at || job.usage || job.image_usage
      ? [{ usage: job.usage, image_usage: job.image_usage }]
      : [];
  const review = savedReviewCalls(job);
  const reviewCalls = review.known ? review.count : null;
  const generationMs = imageRequests === 1 ? validDuration(job.generation_started_at, job.generated_at) : null;
  const reviewMs = reviewCalls === 0 ? 0
    : reviewCalls !== null && review.calls.length === reviewCalls && review.calls.every((call) =>
      typeof call.duration_ms === "number" && Number.isFinite(call.duration_ms))
      ? review.calls.reduce((total, call) => total + call.duration_ms!, 0)
      : null;
  const totalCallMs = generationMs !== null && reviewMs !== null ? generationMs + reviewMs : null;
  const costs = attempts.length
    ? attempts.map((attempt) => attempt.cost_usd_estimate)
    : [job.cost_usd_estimate];
  const measuredCosts = costs.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return {
    imageRequests,
    reviewCalls,
    unconfirmedReviewAttempts: review.unconfirmedAttempts,
    generationMs,
    reviewMs,
    totalCallMs,
    generationResponseTokens: tokenTotal(generationRecords, imageRequests),
    imageToolTokens: tokenTotal(generationRecords.map((record) => ({ usage: record.image_usage })), imageRequests),
    reviewResponseTokens: tokenTotal(review.calls.map((call) => ({ usage: call.usage })), reviewCalls),
    generationCostUsd: measuredCosts.length ? measuredCosts.reduce((total, value) => total + value, 0) : null,
    generationCostComplete: measuredCosts.length > 0 && measuredCosts.length === costs.length &&
      (attempts.length ? attempts.every((attempt) => attempt.cost_estimate_complete === true)
        : job.cost_estimate_complete === true),
  };
}

export function correctionProgressSummary(job: Job): string {
  const review = job.correction_review;
  if (!review) return "Not checked";
  const creatureOutcomes = (review.creature_visual_checks?.views || []).flatMap((view) =>
    view.boundary ? [view.boundary.progress.outcome] : []);
  const outcomes = creatureOutcomes.length ? creatureOutcomes :
    review.corrections.flatMap((correction) => correction.progress ? [correction.progress.outcome] : []);
  if (!outcomes.length) return "Not recorded by this check";
  const unique = new Set(outcomes);
  if (unique.size > 1) return "Mixed across requested changes or views";
  switch (outcomes[0]) {
    case "improved": return "Improved, still awaiting completion";
    case "unchanged": return "No visible improvement";
    case "regressed": return "Moved farther from the requested outcome";
    default: return "Uncertain";
  }
}
