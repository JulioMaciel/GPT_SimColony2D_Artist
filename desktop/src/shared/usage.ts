import type { Library } from "./types";

export const USAGE_CATEGORIES = [
  "image_generation",
  "highlight_analysis",
  "correction_assessment",
  "wall_localization",
  "score_learning",
  "practice_learning",
  "reusable_rule_check",
  "historical_guide_proposal",
  "reference_discussion",
] as const;

export type UsageCategory = (typeof USAGE_CATEGORIES)[number];
export type UsageRequestStatus = "succeeded" | "failed" | "in_progress" | "unknown";
export type UsageAvailability = "recorded" | "unavailable" | "not_applicable";

export interface UsageScopeRecord {
  availability: UsageAvailability;
  /** The provider-reported fields for this scope, retained without flattening. */
  raw: Record<string, unknown> | null;
  /** Numeric leaf fields, keyed by their original dotted path. */
  fields: Record<string, number>;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
}

export interface UsageLedgerEntry {
  /** Internal stable key for rendering; response IDs are not shown in reports. */
  key: string;
  category: UsageCategory;
  title: string;
  createdAt: string;
  status: UsageRequestStatus;
  responseId: string;
  attemptIdentity: string;
  responseUsage: UsageScopeRecord;
  toolUsage: UsageScopeRecord;
  /** Full provider usage envelopes remain available beside the normalized scopes. */
  usageEnvelope: Record<string, unknown> | null;
  imageUsageEnvelope: Record<string, unknown> | null;
  costUsdEstimate: number | null;
  costEstimateComplete: boolean;
}

export interface UsageLedgerConflict {
  kind: "category" | "status" | "response_usage" | "tool_usage" | "cost_estimate" | "tool_scopes";
  category: UsageCategory;
}

export interface UsageLedger {
  entries: UsageLedgerEntry[];
  duplicateResponseRecords: number;
  inconsistentDuplicateRecords: number;
  conflicts: UsageLedgerConflict[];
}

export interface UsageScopeSummary {
  recordedRequests: number;
  unavailableRequests: number;
  notApplicableRequests: number;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheReadRequests: number;
  cacheWriteTokens: number | null;
  cacheWriteRequests: number;
  /** Totals for every reported numeric detail path; detail fields may overlap. */
  fieldTotals: Record<string, number>;
}

export interface UsageSummary {
  requestCount: number;
  statuses: Record<UsageRequestStatus, number>;
  responseUsage: UsageScopeSummary;
  toolUsage: UsageScopeSummary;
  requestsWithoutResponseId: number;
  failedRequestsWithoutResponseUsage: number;
  failedRequestsWithoutToolUsage: number;
  costEstimates: {
    recordedRequests: number;
    completeRequests: number;
    totalUsd: number | null;
  };
  duplicateResponseRecords: number;
  conflictingDuplicateRecords: number;
}

interface Candidate {
  category: UsageCategory;
  title: string;
  createdAt: string;
  status: UsageRequestStatus;
  responseId: string;
  attemptIdentity: string;
  responseRaw: Record<string, unknown> | null;
  toolRaw: Record<string, unknown> | null;
  usageEnvelope: Record<string, unknown> | null;
  imageUsageRaw: Record<string, unknown> | null;
  costUsdEstimate: number | null;
  costEstimateComplete: boolean;
  sourceRank: number;
  order: number;
  conflictingToolScopes: boolean;
  toolApplicable: boolean;
}

type PlainRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is PlainRecord =>
  !!value && typeof value === "object" && !Array.isArray(value);

const records = (value: unknown): PlainRecord[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

const finiteNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function numericLeaves(value: unknown, prefix = "", result: Record<string, number> = {}) {
  if (Array.isArray(value)) {
    value.forEach((child, index) => numericLeaves(child, prefix ? `${prefix}.${index}` : String(index), result));
  } else if (isRecord(value)) {
    for (const [key, child] of Object.entries(value))
      numericLeaves(child, prefix ? `${prefix}.${key}` : key, result);
  } else {
    const number = finiteNumber(value);
    if (number !== null && prefix) result[prefix] = number;
  }
  return result;
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (isRecord(value))
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function valueAtPath(value: PlainRecord, dottedPath: string): unknown {
  let current: unknown = value;
  for (const part of dottedPath.split(".")) {
    if (!isRecord(current)) return undefined;
    current = current[part];
  }
  return current;
}

function firstNumber(value: PlainRecord | null, paths: string[]): number | null {
  if (!value) return null;
  for (const dottedPath of paths) {
    const found = finiteNumber(valueAtPath(value, dottedPath));
    if (found !== null) return found;
  }
  return null;
}

const CACHE_READ_PATHS = [
  "input_tokens_details.cached_tokens",
  "cached_tokens",
  "cache_read_input_tokens",
  "cache_read_tokens",
  "cache_reads",
];

const CACHE_WRITE_PATHS = [
  "input_tokens_details.cache_write_tokens",
  "input_tokens_details.cache_creation_tokens",
  "cache_creation_input_tokens",
  "cache_write_input_tokens",
  "cache_write_tokens",
  "cache_writes",
];

function scopeRecord(raw: PlainRecord | null, applicable = true): UsageScopeRecord {
  const fields = raw ? numericLeaves(raw) : {};
  return {
    availability: Object.keys(fields).length ? "recorded" : applicable ? "unavailable" : "not_applicable",
    raw,
    fields,
    inputTokens: firstNumber(raw, ["input_tokens", "prompt_tokens"]),
    outputTokens: firstNumber(raw, ["output_tokens", "completion_tokens"]),
    cacheReadTokens: firstNumber(raw, CACHE_READ_PATHS),
    cacheWriteTokens: firstNumber(raw, CACHE_WRITE_PATHS),
  };
}

function asUsageRecord(value: unknown): PlainRecord | null {
  return isRecord(value) ? value : null;
}

function statusOf(record: PlainRecord, forced?: UsageRequestStatus): UsageRequestStatus {
  if (forced) return forced;
  const rawStatus = text(record.status || record.state).toLowerCase();
  const hasError = [record.error, record.generation_error, record.analysis_error, record.last_error]
    .some((value) => typeof value === "string" && !!value.trim());
  if (hasError || /fail|error|cancel/.test(rawStatus)) return "failed";
  if (/reviewing|analyzing|generating|thinking|updating|saving|running/.test(rawStatus)) return "in_progress";
  if (/complete|import|passed|ready|needs_changes|no_change|satisfied|unmet|uncertain|superseded|done/.test(rawStatus))
    return "succeeded";
  return "unknown";
}

function splitUsage(record: PlainRecord, omitUsage = false) {
  const rawUsage = omitUsage
    ? null
    : (record.usage ?? record.guide_update_usage ?? record.guide_learning_usage);
  const envelope = asUsageRecord(rawUsage);
  const isEnvelope = !!envelope && ("response" in envelope || "image_generation" in envelope);
  const nestedResponse = isEnvelope ? asUsageRecord(envelope!.response) : null;
  const nestedTool = isEnvelope ? asUsageRecord(envelope!.image_generation) : null;
  const responseRaw = isEnvelope ? nestedResponse : envelope;
  const topTool = omitUsage ? null : asUsageRecord(record.image_usage ?? record.imageUsage);
  const topToolHasMeasurements = Object.keys(numericLeaves(topTool)).length > 0;
  const nestedToolHasMeasurements = Object.keys(numericLeaves(nestedTool)).length > 0;
  const toolRaw = topToolHasMeasurements ? topTool : nestedTool || topTool;
  return {
    envelope,
    responseRaw,
    toolRaw,
    topTool,
    nestedTool,
    conflictingToolScopes: topToolHasMeasurements && nestedToolHasMeasurements &&
      stableJson(topTool) !== stableJson(nestedTool),
  };
}

function makeCandidate(
  record: PlainRecord,
  category: UsageCategory,
  fallbackIdentity: string,
  title: string,
  order: number,
  options: {
    createdAt?: string;
    forcedStatus?: UsageRequestStatus;
    sourceRank?: number;
    omitUsage?: boolean;
    responseId?: string;
    toolApplicable?: boolean;
  } = {},
): Candidate {
  const split = splitUsage(record, options.omitUsage);
  const responseId = options.responseId ?? text(record.response_id ?? record.responseId);
  return {
    category,
    title,
    createdAt: options.createdAt || text(record.created_at || record.createdAt || record.generated_at || record.generation_started_at || record.started_at || record.updated_at),
    status: statusOf(record, options.forcedStatus),
    responseId,
    attemptIdentity: fallbackIdentity,
    responseRaw: split.responseRaw,
    toolRaw: split.toolRaw,
    usageEnvelope: split.envelope,
    imageUsageRaw: split.topTool,
    costUsdEstimate: finiteNumber(record.cost_usd_estimate),
    costEstimateComplete: record.cost_estimate_complete === true,
    sourceRank: options.sourceRank ?? 0,
    order,
    conflictingToolScopes: split.conflictingToolScopes,
    toolApplicable: options.toolApplicable ?? ["image_generation", "reference_discussion"].includes(category),
  };
}

function hasUsageEvidence(record: PlainRecord): boolean {
  const split = splitUsage(record);
  return !!text(record.response_id || record.responseId) ||
    Object.keys(numericLeaves(split.responseRaw)).length > 0 ||
    Object.keys(numericLeaves(split.toolRaw)).length > 0;
}

function latestAttemptTimestamp(runs: PlainRecord[]) {
  return runs.map((run) => text(run.created_at || run.started_at)).filter(Boolean).sort().at(-1) || "";
}

function sourceRecordId(record: PlainRecord, fallback: string) {
  return text(record.id) || fallback;
}

function attemptRecordIdentity(record: PlainRecord, index: number) {
  const id = text(record.id);
  if (id) return id;
  const created = text(record.created_at || record.started_at);
  return created ? created + "#" + index : "index-" + index;
}

/**
 * Collect only provider-attempt records. Parent snapshots, revision copies,
 * learning-history snapshots, embedded correction reviews and owner summaries
 * are excluded when a more specific attempt record exists.
 */
export function collectUsageLedger(library: Library | PlainRecord): UsageLedger {
  const data = library as PlainRecord;
  const candidates: Candidate[] = [];
  const scenes = records(data.scenes);
  const sceneTitles = new Map(scenes.map((scene) => [text(scene.id), text(scene.title)]));
  const push = (...args: Parameters<typeof makeCandidate>) => candidates.push(makeCandidate(...args));

  for (const [index, job] of records(data.jobs).entries()) {
    const jobId = sourceRecordId(job, `job-${index}`);
    const started = text(job.generation_started_at);
    const responded = text(job.generated_at);
    const hasResponse = hasUsageEvidence(job);
    const sceneTitle = sceneTitles.get(text(job.scene_id));
    const title = sceneTitle ? `${sceneTitle} generation` : "Scene generation";
    const responseRuns = records(job.provider_response_runs);
    if (responseRuns.length) {
      for (const [runIndex, run] of responseRuns.entries())
        push(run, "image_generation", `${jobId}:generation-attempt:${attemptRecordIdentity(run, runIndex)}`,
          title, candidates.length, { createdAt: text(run.created_at) || undefined });
    }
    const hasRequestRecord = !!started || !!responded || hasResponse ||
      ["generating", "generation_failed", "import_failed"].includes(text(job.state));

    // A retry on an older job can overwrite its start time while retaining the
    // previous response metadata. Keep that saved response and the newer
    // unmeasured attempt as two distinct requests.
    const startedMs = Date.parse(started), respondedMs = Date.parse(responded);
    if (!responseRuns.length && started && responded && Number.isFinite(startedMs) && Number.isFinite(respondedMs) &&
      startedMs > respondedMs && hasResponse) {
      push(job, "image_generation", jobId + ":generation-response:" + responded, title, candidates.length,
        { createdAt: responded, forcedStatus: "succeeded" });
      push(job, "image_generation", jobId + ":generation-attempt:" + started, title, candidates.length,
        { createdAt: started, forcedStatus: statusOf(job), omitUsage: true, responseId: "" });
    } else if (!responseRuns.length && hasRequestRecord) {
      push(job, "image_generation", jobId + ":generation:" + (started || responded || "legacy"), title, candidates.length,
        { createdAt: responded || started || undefined });
    }

    const plans = records(job.repaint_plan_runs);
    const planRecords = plans.length ? plans : records(job.repaint_plan ? [job.repaint_plan] : []);
    for (const [planIndex, plan] of planRecords.entries())
      push(plan, "wall_localization", `${jobId}:repaint:${attemptRecordIdentity(plan, planIndex)}`,
        "Wall repaint localization", candidates.length, { sourceRank: 0 });

    const reviewRuns = records(job.correction_review_runs);
    const reviews = reviewRuns.length ? reviewRuns : records(job.correction_review ? [job.correction_review] : []);
    for (const [reviewIndex, review] of reviews.entries()) {
      const reviewId = attemptRecordIdentity(review, reviewIndex);
      const assessments = records(review.assessments);
      if (assessments.length) {
        for (const [assessmentIndex, assessment] of assessments.entries()) {
          const pass = text(assessment.pass) || `assessment-${assessmentIndex + 1}`;
          push(assessment, "correction_assessment", `${jobId}:correction:${reviewId}:${pass}:${assessmentIndex}`,
            `Correction ${pass} check`, candidates.length,
            { createdAt: text(assessment.created_at) || text(review.created_at) || undefined });
        }
      } else if (text(review.created_at) || hasUsageEvidence(review) || text(review.status)) {
        push(review, "correction_assessment", `${jobId}:correction:${reviewId}`, "Highlighted correction check", candidates.length);
      }
    }
  }

  for (const [index, annotation] of records(data.annotations).entries()) {
    const ownerId = sourceRecordId(annotation, `annotation-${index}`);
    const runs = records(annotation.analysis_runs);
    for (const [runIndex, run] of runs.entries())
      push(run, "highlight_analysis", `${ownerId}:analysis:${attemptRecordIdentity(run, runIndex)}`,
        "Highlighted-region review", candidates.length,
        { forcedStatus: statusOf(run) === "unknown" ? "succeeded" : undefined });

    const started = text(annotation.analysis_started_at);
    const latestRun = latestAttemptTimestamp(runs);
    const hasNewUnrecordedAttempt = !!started && (!latestRun || started > latestRun) &&
      (text(annotation.status) === "analyzing" || !!text(annotation.analysis_error));
    if (hasNewUnrecordedAttempt) {
      const failed = !!text(annotation.analysis_error) || text(annotation.status) !== "analyzing";
      push(annotation, "highlight_analysis", `${ownerId}:analysis-attempt:${started}`, "Highlighted-region review", candidates.length,
        { createdAt: started, forcedStatus: failed ? "failed" : "in_progress", omitUsage: true, responseId: "" });
    } else if (!runs.length && (hasUsageEvidence(annotation) || started)) {
      push(annotation, "highlight_analysis", `${ownerId}:analysis:legacy`, "Highlighted-region review", candidates.length,
        { sourceRank: 1, createdAt: started || undefined });
    }
  }

  const ruleOwners = [
    ...records(data.annotations),
    ...records(data.feedback),
    ...records(data.style_sessions),
    ...records(data.learn_sessions),
  ];
  for (const [ownerIndex, owner] of ruleOwners.entries()) {
    const ownerId = sourceRecordId(owner, `rule-owner-${ownerIndex}`);
    for (const [reviewIndex, review] of records(owner.guide_rule_reviews).entries())
      push(review, "reusable_rule_check", `${ownerId}:rule-review:${attemptRecordIdentity(review, reviewIndex)}`,
        "Reusable preference check", candidates.length);
  }

  for (const [ownerIndex, owner] of records(data.feedback).entries()) {
    const ownerId = sourceRecordId(owner, `feedback-${ownerIndex}`);
    const runs = records(owner.guide_learning_runs);
    for (const [runIndex, run] of runs.entries())
      push(run, "score_learning", `${ownerId}:score-learning:${attemptRecordIdentity(run, runIndex)}`,
        "Kept-version style learning", candidates.length);
    if (!runs.length && (hasUsageEvidence(owner) || text(owner.guide_learning_updated_at) ||
      ["failed", "updating", "completed", "completed_no_change"].includes(text(owner.guide_learning_status)))) {
      const summaryRecord = {
        ...owner,
        status: owner.guide_learning_status,
        error: owner.guide_learning_error,
        response_id: owner.guide_learning_response_id,
        usage: owner.guide_learning_usage,
      };
      push(summaryRecord, "score_learning", `${ownerId}:score-learning:legacy`, "Kept-version style learning", candidates.length,
        { sourceRank: 1, createdAt: text(owner.guide_learning_updated_at) || undefined });
    }
    for (const [proposalIndex, proposal] of records(owner.guide_proposals).entries())
      push(proposal, "historical_guide_proposal", `${ownerId}:guide-proposal:${attemptRecordIdentity(proposal, proposalIndex)}`,
        "Historical guide proposal", candidates.length,
        { forcedStatus: statusOf(proposal) === "unknown" ? "succeeded" : undefined });
  }

  for (const [ownerIndex, owner] of records(data.style_sessions).entries()) {
    const ownerId = sourceRecordId(owner, `practice-${ownerIndex}`);
    const runs = records(owner.guide_learning_runs);
    for (const [runIndex, run] of runs.entries())
      push(run, "practice_learning", `${ownerId}:practice-learning:${attemptRecordIdentity(run, runIndex)}`,
        "Practice style learning", candidates.length);
    if (!runs.length && (hasUsageEvidence({ ...owner, usage: owner.guide_update_usage, response_id: owner.guide_update_response_id }) ||
      text(owner.guide_update_started_at) || ["guide_update_failed", "updating_guide", "completed_no_change", "completed"].includes(text(owner.status)))) {
      const summaryRecord = { ...owner, response_id: owner.guide_update_response_id, usage: owner.guide_update_usage };
      push(summaryRecord, "practice_learning", `${ownerId}:practice-learning:legacy`, "Practice style learning", candidates.length,
        { sourceRank: 1, createdAt: text(owner.guide_update_updated_at || owner.guide_update_started_at) || undefined });
    }
  }

  for (const [ownerIndex, session] of records(data.learn_sessions).entries()) {
    const ownerId = sourceRecordId(session, `learning-session-${ownerIndex}`);
    const requests = records(session.requests);
    const assistantMessages = records(session.messages).filter((message) => text(message.role) === "assistant");
    for (const [requestIndex, request] of requests.entries())
      push(request, "reference_discussion", `${ownerId}:discussion:${attemptRecordIdentity(request, requestIndex)}`,
        text(session.reference_name) || "Reference discussion", candidates.length, {
          forcedStatus: statusOf(request) === "unknown" ? "succeeded" : undefined,
          toolApplicable: Object.keys(numericLeaves(splitUsage(request).toolRaw)).length > 0 ||
            (typeof request.sample === "boolean" ? request.sample : !!text(assistantMessages[requestIndex]?.example_path)),
        });
    const updated = text(session.updated_at);
    const latestRequest = latestAttemptTimestamp(requests);
    if (text(session.status) === "failed" && text(session.last_error) && updated && (!latestRequest || updated > latestRequest))
      push(session, "reference_discussion", `${ownerId}:discussion-attempt:${updated}`, text(session.reference_name) || "Reference discussion",
        candidates.length, { createdAt: updated, forcedStatus: "failed", omitUsage: true, responseId: "" });
  }

  return deduplicateCandidates(candidates);
}

function deduplicateCandidates(candidates: Candidate[]): UsageLedger {
  const groups = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const key = candidate.responseId ? `response:${candidate.responseId}` : `legacy:${candidate.attemptIdentity}`;
    const group = groups.get(key) || [];
    group.push(candidate);
    groups.set(key, group);
  }

  const entries: UsageLedgerEntry[] = [];
  const conflicts: UsageLedgerConflict[] = [];
  let duplicateResponseRecords = 0;
  let inconsistentDuplicateRecords = 0;
  for (const [groupKey, group] of groups) {
    group.sort((a, b) => a.sourceRank - b.sourceRank || a.order - b.order);
    const primary = group[0];
    const category = primary.category;
    let hasInconsistentDuplicate = false;
    const addConflict = (kind: UsageLedgerConflict["kind"]) => {
      conflicts.push({ kind, category });
      if (group.length > 1) hasInconsistentDuplicate = true;
    };
    if (primary.conflictingToolScopes || group.some((candidate) => candidate.conflictingToolScopes)) addConflict("tool_scopes");
    if (group.length > 1 && primary.responseId) {
      duplicateResponseRecords += group.length - 1;
      if (group.some((candidate) => candidate.category !== primary.category)) addConflict("category");
      const statuses = group.map((candidate) => candidate.status).filter((status) => status !== "unknown");
      if (statuses.some((status) => status !== statuses[0])) addConflict("status");
      for (const [kind, field] of [["response_usage", "responseRaw"], ["tool_usage", "toolRaw"]] as const) {
        const measured = group.map((candidate) => candidate[field]).filter((value) =>
          Object.keys(numericLeaves(value)).length > 0);
        if (measured.length > 1 && measured.some((value) => stableJson(value) !== stableJson(measured[0]))) addConflict(kind);
      }
      const costs = group.map((candidate) => candidate.costUsdEstimate).filter((value): value is number => value !== null);
      if (costs.length > 1 && costs.some((value) => value !== costs[0])) addConflict("cost_estimate");
    }
    if (hasInconsistentDuplicate) inconsistentDuplicateRecords++;
    const bestScope = (field: "responseRaw" | "toolRaw") => {
      const withMeasurements = group.filter((candidate) => Object.keys(numericLeaves(candidate[field])).length > 0);
      if (withMeasurements.length)
        return withMeasurements.sort((a, b) => a.sourceRank - b.sourceRank ||
          Object.keys(numericLeaves(b[field])).length - Object.keys(numericLeaves(a[field])).length || a.order - b.order)[0][field];
      return primary[field];
    };
    const status = primary.status !== "unknown" ? primary.status : group.find((candidate) => candidate.status !== "unknown")?.status || "unknown";
    const cost = primary.costUsdEstimate !== null ? primary.costUsdEstimate : group.find((candidate) => candidate.costUsdEstimate !== null)?.costUsdEstimate ?? null;
    entries.push({
      key: groupKey,
      category,
      title: primary.title,
      createdAt: primary.createdAt || group.find((candidate) => candidate.createdAt)?.createdAt || "",
      status,
      responseId: primary.responseId,
      attemptIdentity: primary.attemptIdentity,
      responseUsage: scopeRecord(bestScope("responseRaw")),
      toolUsage: scopeRecord(bestScope("toolRaw"), primary.toolApplicable),
      usageEnvelope: primary.usageEnvelope,
      imageUsageEnvelope: primary.imageUsageRaw,
      costUsdEstimate: cost,
      costEstimateComplete: group.some((candidate) => candidate.costUsdEstimate === cost && candidate.costEstimateComplete),
    });
  }
  entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key));
  return { entries, duplicateResponseRecords, inconsistentDuplicateRecords, conflicts };
}

function summarizeScope(entries: UsageLedgerEntry[], field: "responseUsage" | "toolUsage"): UsageScopeSummary {
  const fieldTotals: Record<string, number> = {};
  let recordedRequests = 0;
  let unavailableRequests = 0;
  let notApplicableRequests = 0;
  let inputTokens = 0, inputSeen = false;
  let outputTokens = 0, outputSeen = false;
  let cacheReadTokens = 0, cacheReadRequests = 0;
  let cacheWriteTokens = 0, cacheWriteRequests = 0;
  for (const entry of entries) {
    const scope = entry[field];
    if (scope.availability === "recorded") recordedRequests++;
    else if (scope.availability === "unavailable") unavailableRequests++;
    else notApplicableRequests++;
    for (const [key, value] of Object.entries(scope.fields)) fieldTotals[key] = (fieldTotals[key] || 0) + value;
    if (scope.inputTokens !== null) { inputTokens += scope.inputTokens; inputSeen = true; }
    if (scope.outputTokens !== null) { outputTokens += scope.outputTokens; outputSeen = true; }
    if (scope.cacheReadTokens !== null) { cacheReadTokens += scope.cacheReadTokens; cacheReadRequests++; }
    if (scope.cacheWriteTokens !== null) { cacheWriteTokens += scope.cacheWriteTokens; cacheWriteRequests++; }
  }
  return {
    recordedRequests,
    unavailableRequests,
    notApplicableRequests,
    inputTokens: inputSeen ? inputTokens : null,
    outputTokens: outputSeen ? outputTokens : null,
    cacheReadTokens: cacheReadRequests ? cacheReadTokens : null,
    cacheReadRequests,
    cacheWriteTokens: cacheWriteRequests ? cacheWriteTokens : null,
    cacheWriteRequests,
    fieldTotals,
  };
}

export function summarizeUsage(entries: UsageLedgerEntry[], ledger?: UsageLedger): UsageSummary {
  const statuses: Record<UsageRequestStatus, number> = { succeeded: 0, failed: 0, in_progress: 0, unknown: 0 };
  let costRecorded = 0, costComplete = 0, costUsd = 0;
  let costSeen = false;
  for (const entry of entries) {
    statuses[entry.status]++;
    if (entry.costUsdEstimate !== null) {
      costRecorded++;
      costUsd += entry.costUsdEstimate;
      costSeen = true;
      if (entry.costEstimateComplete) costComplete++;
    }
  }
  const responseUsage = summarizeScope(entries, "responseUsage");
  const toolUsage = summarizeScope(entries, "toolUsage");
  return {
    requestCount: entries.length,
    statuses,
    responseUsage,
    toolUsage,
    requestsWithoutResponseId: entries.filter((entry) => !entry.responseId).length,
    failedRequestsWithoutResponseUsage: entries.filter((entry) => entry.status === "failed" && entry.responseUsage.availability === "unavailable").length,
    failedRequestsWithoutToolUsage: entries.filter((entry) => entry.status === "failed" && entry.toolUsage.availability === "unavailable").length,
    costEstimates: { recordedRequests: costRecorded, completeRequests: costComplete, totalUsd: costSeen ? costUsd : null },
    duplicateResponseRecords: ledger?.duplicateResponseRecords || 0,
    conflictingDuplicateRecords: ledger?.inconsistentDuplicateRecords || 0,
  };
}

export function summarizeUsageByCategory(ledger: UsageLedger) {
  return Object.fromEntries(USAGE_CATEGORIES.map((category) => [
    category,
    summarizeUsage(ledger.entries.filter((entry) => entry.category === category), {
      ...ledger,
      duplicateResponseRecords: 0,
      inconsistentDuplicateRecords: 0,
      conflicts: ledger.conflicts.filter((conflict) => conflict.category === category),
    }),
  ])) as Record<UsageCategory, UsageSummary>;
}

export function usageCategoryLabel(category: UsageCategory): string {
  return ({
    image_generation: "Image generation",
    highlight_analysis: "Highlight analysis",
    correction_assessment: "Correction assessment",
    wall_localization: "Wall localization",
    score_learning: "Score learning",
    practice_learning: "Practice learning",
    reusable_rule_check: "Reusable rule check",
    historical_guide_proposal: "Historical guide proposal",
    reference_discussion: "Reference discussion",
  })[category];
}

/** Main response token count uses only explicit input/output or total fields. */
export function reportedMainlineTokens(scope: UsageScopeRecord): number | null {
  if (scope.inputTokens !== null || scope.outputTokens !== null)
    return (scope.inputTokens ?? 0) + (scope.outputTokens ?? 0);
  const total = scope.fields.total_tokens ?? scope.fields.total_input_tokens;
  return total === undefined ? null : total;
}
