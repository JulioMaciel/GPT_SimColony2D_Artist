import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { CorrectionAssessment, Library } from "../shared/types";
import { shouldSkipCorrectionDetail } from "../shared/corrections";

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const isRecord = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const isWithin = (parent: string, candidate: string) => {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
};
function canonicalPotentialPath(value: string) {
  let cursor = path.resolve(value);
  const missing: string[] = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    missing.unshift(path.basename(cursor));
    cursor = parent;
  }
  return path.resolve(fs.realpathSync(cursor), ...missing);
}

function uniqueReviewAttempts(jobs: unknown[]) {
  const attempts = new Map<string, { job: Record<string, any>; review: Record<string, any>; source: "archive" | "current" }>();
  for (const rawJob of jobs) {
    if (!isRecord(rawJob)) continue;
    const job = rawJob;
    const jobKey = String(job.id || "unknown-job");
    const legacyArchiveKeys = new Map<string, string[]>();
    const legacyArchiveCounts = new Map<string, number>();
    for (const value of Array.isArray(job.correction_review_runs) ? job.correction_review_runs : []) {
      if (!isRecord(value)) continue;
      const review = value;
      const fingerprint = sha256(JSON.stringify(review));
      let identity: string;
      if (typeof review.id === "string" && review.id) identity = `id:${review.id}`;
      else {
        const occurrence = legacyArchiveCounts.get(fingerprint) || 0;
        legacyArchiveCounts.set(fingerprint, occurrence + 1);
        identity = `legacy:${fingerprint}:archive:${occurrence}`;
        const keys = legacyArchiveKeys.get(fingerprint) || [];
        keys.push(`${jobKey}\0${identity}`);
        legacyArchiveKeys.set(fingerprint, keys);
      }
      const key = `${jobKey}\0${identity}`;
      attempts.set(key, { job, review, source: "archive" });
    }
    if (!isRecord(job.correction_review)) continue;
    const review = job.correction_review;
    let identity: string;
    if (typeof review.id === "string" && review.id) identity = `id:${review.id}`;
    else {
      const fingerprint = sha256(JSON.stringify(review));
      // An ID-less current record can alias only one archived attempt. Preserve
      // additional identical archived records as distinct attempts.
      const aliases = legacyArchiveKeys.get(fingerprint);
      const alias = aliases?.pop();
      identity = alias ? alias.slice(jobKey.length + 1) : `legacy:${fingerprint}:current`;
    }
    const key = `${jobKey}\0${identity}`;
    attempts.set(key, { job, review, source: "current" });
  }
  return [...attempts.values()];
}

function assessmentIsComplete(assessment: unknown, expectedIds: string[]) {
  if (!isRecord(assessment) || !["overview", "detail"].includes(assessment.pass) ||
    !["passed", "needs_changes", "uncertain"].includes(assessment.status) || assessment.error ||
    !Array.isArray(assessment.corrections) || assessment.corrections.length !== expectedIds.length) return false;
  const expected = new Set(expectedIds), seen = new Set<string>();
  for (const raw of assessment.corrections) {
    if (!isRecord(raw) || typeof raw.annotation_id !== "string" || !expected.has(raw.annotation_id) || seen.has(raw.annotation_id) ||
      !["satisfied", "unmet", "uncertain", "superseded"].includes(raw.status) ||
      typeof raw.evidence !== "string" || !raw.evidence.trim() || typeof raw.repair_instruction !== "string" ||
      (raw.status === "unmet" && !raw.repair_instruction.trim())) return false;
    seen.add(raw.annotation_id);
  }
  return seen.size === expected.size;
}

function wallTargetIds(references: unknown): string[] {
  if (!Array.isArray(references)) return [];
  const ids = new Set<string>();
  for (const raw of references) {
    if (!isRecord(raw) || raw.role !== "Wall construction target") continue;
    for (const id of Array.isArray(raw.target_annotation_ids) ? raw.target_annotation_ids : [])
      if (typeof id === "string") ids.add(id);
    for (const target of Array.isArray(raw.wall_targets) ? raw.wall_targets : [])
      if (isRecord(target) && typeof target.annotation_id === "string") ids.add(target.annotation_id);
  }
  return [...ids];
}

function tokenCount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

export interface CorrectionReplayReport {
  schemaVersion: 1;
  generatedAt: string;
  sourceManifestSha256: string;
  sourceManifestReadOnlyVerified: boolean;
  method: string[];
  reviewAttempts: { unique: number; completePairs: number; incompleteOrUnpaired: number };
  replay: {
    eligibleReviews: number;
    detailCallsThatWouldBeSkipped: number;
    detailTokenMeasurementsComplete: number;
    detailTokenMeasurementsUnavailable: number;
    detailInputTokensRecorded: number;
    detailOutputTokensRecorded: number;
    detailTokensAvoidedIfAllMeasurementsKnown: number | null;
    detailTokensKnownSubtotal: number;
    disagreementItems: number;
    overviewUnmetDetailSatisfiedPotentialFalseFailures: number;
  };
  wallTargets: {
    reviewsWithTargets: number;
    allOverviewUnmetReviewsExcluded: number;
    targetedCorrectionsInExcludedReviews: number;
  };
  downstreamRedrawCost: {
    status: "unavailable";
    reason: string;
  };
}

function markdown(report: CorrectionReplayReport) {
  const replay = report.replay;
  const tokens = replay.detailTokensAvoidedIfAllMeasurementsKnown === null
    ? `Unavailable (${replay.detailTokensKnownSubtotal.toLocaleString("en-US")} tokens in complete saved measurements; ${replay.detailTokenMeasurementsUnavailable} eligible detail checks have incomplete or unavailable usage)`
    : replay.detailTokensAvoidedIfAllMeasurementsKnown.toLocaleString("en-US");
  return [
    "# Conditional correction-check replay",
    "",
    `Generated: ${report.generatedAt}`,
    `Source manifest SHA-256: \`${report.sourceManifestSha256}\``,
    `Source unchanged during analysis: ${report.sourceManifestReadOnlyVerified ? "yes" : "no"}`,
    "",
    "This is a read-only counterfactual over saved assessments. It does not call a provider, alter a review, or establish which visual verdict was correct.",
    "",
    "## Replay totals",
    "",
    `- Unique review attempts: ${report.reviewAttempts.unique.toLocaleString("en-US")} (${report.reviewAttempts.completePairs.toLocaleString("en-US")} complete overview/detail pairs; ${report.reviewAttempts.incompleteOrUnpaired.toLocaleString("en-US")} incomplete or unpaired). Current review records that alias an archived run are counted once.`,
    `- Detail calls the conditional rule would skip: ${replay.detailCallsThatWouldBeSkipped.toLocaleString("en-US")} across ${replay.eligibleReviews.toLocaleString("en-US")} eligible reviews.`,
    `- Recorded detail input tokens: ${replay.detailInputTokensRecorded.toLocaleString("en-US")}; output tokens: ${replay.detailOutputTokensRecorded.toLocaleString("en-US")}.`,
    `- Detail tokens avoided if every eligible detail measurement is available: ${tokens}.`,
    `- Whole-image/detail disagreements: ${replay.disagreementItems.toLocaleString("en-US")} correction items.`,
    `- Overview-unmet/detail-satisfied cases: ${replay.overviewUnmetDetailSatisfiedPotentialFalseFailures.toLocaleString("en-US")} correction items. Treat these as potential false failures, not ground truth.`,
    "",
    "## Wall targets and downstream cost",
    "",
    `- Reviews containing wall construction targets: ${report.wallTargets.reviewsWithTargets.toLocaleString("en-US")}.`,
    `- All-unmet overviews that remain ineligible because they contain wall targets: ${report.wallTargets.allOverviewUnmetReviewsExcluded.toLocaleString("en-US")} reviews covering ${report.wallTargets.targetedCorrectionsInExcludedReviews.toLocaleString("en-US")} targeted corrections.`,
    `- Downstream redraw cost: unavailable. ${report.downstreamRedrawCost.reason}`,
    "",
    "## Method and limits",
    "",
    ...report.method.map((line) => `- ${line}`),
    "- A detail pass is replay-eligible only when the saved overview is complete and every required correction is unmet, and the review has no wall construction target.",
    "- The default policy remains two passes. This replay does not establish image quality, human correction completion, redraw savings, or a rollout decision.",
    "",
  ].join("\n");
}

export function buildCorrectionReplayReport(library: Pick<Library, "jobs">, sourceManifestSha256: string, generatedAt = new Date().toISOString()): CorrectionReplayReport {
  const attempts = uniqueReviewAttempts(library.jobs as unknown[]);
  let completePairs = 0, eligibleReviews = 0, detailInputTokensRecorded = 0, detailOutputTokensRecorded = 0;
  let detailTokenMeasurementsComplete = 0, detailTokenMeasurementsUnavailable = 0, detailTokensKnownSubtotal = 0;
  let disagreementItems = 0, potentialFalseFailures = 0, reviewsWithTargets = 0;
  let allOverviewUnmetReviewsExcluded = 0, targetedCorrectionsInExcludedReviews = 0;
  for (const { job, review } of attempts) {
    const snapshots = Array.isArray(job.annotation_snapshots) ? job.annotation_snapshots : [];
    const expectedIds = snapshots.filter(isRecord).map((item: Record<string, any>) => item.id).filter((id: unknown): id is string => typeof id === "string");
    const uniqueExpectedIds = [...new Set(expectedIds)];
    const assessments = Array.isArray(review.assessments) ? review.assessments : [];
    const overviewRows = assessments.filter((assessment: unknown) => isRecord(assessment) && assessment.pass === "overview");
    const detailRows = assessments.filter((assessment: unknown) => isRecord(assessment) && assessment.pass === "detail");
    const overview = overviewRows.length === 1 ? overviewRows[0] as CorrectionAssessment : undefined;
    const detail = detailRows.length === 1 ? detailRows[0] as CorrectionAssessment : undefined;
    const snapshotsComplete = uniqueExpectedIds.length > 0 && uniqueExpectedIds.length === expectedIds.length && expectedIds.length === snapshots.length;
    const overviewComplete = !!overview && snapshotsComplete && assessmentIsComplete(overview, uniqueExpectedIds);
    const detailComplete = !!detail && snapshotsComplete && assessmentIsComplete(detail, uniqueExpectedIds);
    const pairComplete = overviewComplete && detailComplete;
    if (pairComplete) completePairs++;
    const targetIds = wallTargetIds(job.references);
    const hasTargets = targetIds.length > 0 || (Array.isArray(job.references) && job.references.some((reference: unknown) => isRecord(reference) && reference.role === "Wall construction target"));
    if (hasTargets) reviewsWithTargets++;
    const overviewAllUnmet = !!overview && overviewComplete && shouldSkipCorrectionDetail(overview, uniqueExpectedIds, false);
    const replayEligible = overviewAllUnmet && !hasTargets;
    if (overviewAllUnmet && hasTargets) {
      allOverviewUnmetReviewsExcluded++;
      targetedCorrectionsInExcludedReviews += targetIds.length || (overview?.corrections || []).filter((item) => uniqueExpectedIds.includes(item.annotation_id)).length;
    }
    if (!pairComplete || !overview || !detail) continue;
    const detailsById = new Map(detail.corrections.map((item) => [item.annotation_id, item]));
    for (const item of overview.corrections) {
      const other = detailsById.get(item.annotation_id);
      if (!other) continue;
      if (item.status !== other.status) disagreementItems++;
      if (item.status === "unmet" && other.status === "satisfied") potentialFalseFailures++;
    }
    if (!replayEligible) continue;
    eligibleReviews++;
    const usage = isRecord(detail.usage) ? detail.usage : undefined;
    const inputTokens = tokenCount(usage?.input_tokens);
    const outputTokens = tokenCount(usage?.output_tokens);
    if (inputTokens !== undefined) detailInputTokensRecorded += inputTokens;
    if (outputTokens !== undefined) detailOutputTokensRecorded += outputTokens;
    if (inputTokens !== undefined && outputTokens !== undefined) {
      detailTokenMeasurementsComplete++;
      detailTokensKnownSubtotal += inputTokens + outputTokens;
    } else detailTokenMeasurementsUnavailable++;
  }
  const sourceManifestReadOnlyVerified = false;
  return {
    schemaVersion: 1,
    generatedAt,
    sourceManifestSha256,
    sourceManifestReadOnlyVerified,
    method: [
      "Read jobs and review histories directly from the selected manifest; no library store, recovery, migration, or write was used.",
      "Archived review attempts are included. A current review with the same job and review ID as an archived run is an alias and is counted once.",
      "Only one complete, successfully parsed overview and one complete, successfully parsed detail assessment count as a paired review.",
      "Token values are response-scope input_tokens plus output_tokens only. Cache detail fields are not added again. Missing or partial values remain unavailable.",
    ],
    reviewAttempts: { unique: attempts.length, completePairs, incompleteOrUnpaired: attempts.length - completePairs },
    replay: {
      eligibleReviews,
      detailCallsThatWouldBeSkipped: eligibleReviews,
      detailTokenMeasurementsComplete,
      detailTokenMeasurementsUnavailable,
      detailInputTokensRecorded,
      detailOutputTokensRecorded,
      detailTokensAvoidedIfAllMeasurementsKnown: detailTokenMeasurementsUnavailable ? null : detailTokensKnownSubtotal,
      detailTokensKnownSubtotal,
      disagreementItems,
      overviewUnmetDetailSatisfiedPotentialFalseFailures: potentialFalseFailures,
    },
    wallTargets: { reviewsWithTargets, allOverviewUnmetReviewsExcluded, targetedCorrectionsInExcludedReviews },
    downstreamRedrawCost: {
      status: "unavailable",
      reason: "Saved review usage does not provide a complete, causally linked cost for follow-up image generation; no downstream dollar estimate is inferred.",
    },
  };
}

export function writeCorrectionReplayReport(sourceManifestPath: string, outputDirectory: string) {
  if (!sourceManifestPath?.trim() || !outputDirectory?.trim()) throw Error("Provide both a source manifest file and an explicit output folder.");
  const sourcePath = path.resolve(sourceManifestPath), outputPath = path.resolve(outputDirectory);
  if (!fs.statSync(sourcePath).isFile()) throw Error("The source path must be a library manifest file.");
  const sourceRoot = fs.realpathSync(path.dirname(sourcePath));
  if (isWithin(sourceRoot, canonicalPotentialPath(outputPath))) throw Error("Choose an output folder outside the source library.");
  const sourceBytes = fs.readFileSync(sourcePath), sourceManifestSha256 = sha256(sourceBytes);
  let value: unknown;
  try { value = JSON.parse(sourceBytes.toString("utf8")); }
  catch { throw Error("The source manifest is not valid JSON."); }
  if (!isRecord(value) || !Array.isArray(value.jobs)) throw Error("The selected manifest has no readable job collection.");
  const generatedAt = new Date().toISOString();
  const report = buildCorrectionReplayReport(value as Pick<Library, "jobs">, sourceManifestSha256, generatedAt);
  fs.mkdirSync(outputPath, { recursive: true });
  const base = `correction-replay-${generatedAt.replaceAll(":", "-").replaceAll(".", "-")}`;
  const jsonPath = path.join(outputPath, `${base}.json`), markdownPath = path.join(outputPath, `${base}.md`);
  report.sourceManifestReadOnlyVerified = sha256(fs.readFileSync(sourcePath)) === sourceManifestSha256;
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
  fs.writeFileSync(markdownPath, markdown(report), { flag: "wx" });
  if (!report.sourceManifestReadOnlyVerified) throw Error("The source manifest changed during report generation.");
  return { report, jsonPath, markdownPath };
}
