import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import {
  USAGE_CATEGORIES,
  collectUsageLedger,
  summarizeUsage,
  summarizeUsageByCategory,
  usageCategoryLabel,
  type UsageCategory,
  type UsageLedger,
  type UsageScopeSummary,
} from "../shared/usage";
import type { Library } from "../shared/types";

export interface UsageBaselineReport {
  schemaVersion: 1;
  collectedAt: string;
  sourceManifestSha256: string;
  sourceManifestReadOnlyVerified: boolean;
  accountingMethod: string[];
  billingCompleteness: "incomplete";
  requests: {
    total: number;
    byCategory: Record<UsageCategory, ReturnType<typeof summarizeUsage>>;
    statuses: ReturnType<typeof summarizeUsage>["statuses"];
  };
  responseUsage: UsageScopeSummary;
  toolUsage: UsageScopeSummary;
  costEstimates: ReturnType<typeof summarizeUsage>["costEstimates"];
  coverageGaps: {
    responseUsageUnavailable: number;
    toolUsageUnavailable: number;
    toolUsageNotApplicable: number;
    missingResponseIds: number;
    failedRequestsWithoutResponseUsage: number;
    failedRequestsWithoutToolUsage: number;
    byCategory: Record<UsageCategory, {
      requests: number;
      responseUsageUnavailable: number;
      toolUsageUnavailable: number;
      toolUsageNotApplicable: number;
      missingResponseIds: number;
    }>;
  };
  duplicateResponseRecords: number;
  inconsistentDuplicateRecords: number;
  conflictsByKind: Record<string, number>;
}

export interface WrittenUsageBaseline {
  jsonPath: string;
  markdownPath: string;
  report: UsageBaselineReport;
}

const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function isWithin(parent: string, candidate: string) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative));
}

/** Resolve a path through its closest existing ancestor so symlinked output folders are checked. */
function canonicalPotentialPath(value: string): string {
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

function buildReport(
  sourceManifestSha256: string,
  collectedAt: string,
  sourceManifestReadOnlyVerified: boolean,
  ledger: UsageLedger,
): UsageBaselineReport {
  const overall = summarizeUsage(ledger.entries, ledger);
  const byCategory = summarizeUsageByCategory(ledger);
  const categoryGaps = Object.fromEntries(USAGE_CATEGORIES.map((category) => {
    const entries = ledger.entries.filter((entry) => entry.category === category);
    const summary = byCategory[category];
    return [category, {
      requests: entries.length,
      responseUsageUnavailable: summary.responseUsage.unavailableRequests,
      toolUsageUnavailable: summary.toolUsage.unavailableRequests,
      toolUsageNotApplicable: summary.toolUsage.notApplicableRequests,
      missingResponseIds: summary.requestsWithoutResponseId,
    }];
  })) as UsageBaselineReport["coverageGaps"]["byCategory"];
  const conflictsByKind: Record<string, number> = {};
  for (const conflict of ledger.conflicts)
    conflictsByKind[conflict.kind] = (conflictsByKind[conflict.kind] || 0) + 1;

  return {
    schemaVersion: 1,
    collectedAt,
    sourceManifestSha256,
    sourceManifestReadOnlyVerified,
    accountingMethod: [
      "Count top-level provider attempts only; do not count parent snapshots, revision copies, histories, references, or embedded correction assessments as extra requests.",
      "Deduplicate records with a provider response ID. Prefer attempt records over owner summaries and flag conflicting duplicate usage or categories.",
      "For legacy attempts without a response ID, use the owning record ID plus attempt ID, creation/start timestamp, or stable array index. Similar prompts are never a deduplication key.",
      "Keep response/mainline usage separate from image-tool usage. Empty or absent usage is unavailable, not zero. Numeric fields are preserved and summed by their original paths.",
      "Image-tool usage is not applicable when the saved workflow has no image-generation result. It remains unavailable for image-generation or discussion records where image-tool use is evidenced but usage was absent.",
      "Provider-reported usage is not a complete billing statement. Costs are included only when an explicit numeric estimate is already recorded; image costs are never inferred.",
    ],
    billingCompleteness: "incomplete",
    requests: { total: overall.requestCount, byCategory, statuses: overall.statuses },
    responseUsage: overall.responseUsage,
    toolUsage: overall.toolUsage,
    costEstimates: overall.costEstimates,
    coverageGaps: {
      responseUsageUnavailable: overall.responseUsage.unavailableRequests,
      toolUsageUnavailable: overall.toolUsage.unavailableRequests,
      toolUsageNotApplicable: overall.toolUsage.notApplicableRequests,
      missingResponseIds: overall.requestsWithoutResponseId,
      failedRequestsWithoutResponseUsage: overall.failedRequestsWithoutResponseUsage,
      failedRequestsWithoutToolUsage: overall.failedRequestsWithoutToolUsage,
      byCategory: categoryGaps,
    },
    duplicateResponseRecords: ledger.duplicateResponseRecords,
    inconsistentDuplicateRecords: ledger.inconsistentDuplicateRecords,
    conflictsByKind,
  };
}

function markdown(report: UsageBaselineReport) {
  const format = (value: number | null) => value === null ? "Unavailable" : value.toLocaleString("en-US");
  const categoryRows = USAGE_CATEGORIES.map((category) => {
    const summary = report.requests.byCategory[category];
    const response = summary.responseUsage;
    return "| " + usageCategoryLabel(category) + " | " + summary.requestCount +
      " | " + response.recordedRequests + " | " + response.unavailableRequests +
      " | " + (response.inputTokens === null ? "—" : format(response.inputTokens)) +
      " | " + (response.outputTokens === null ? "—" : format(response.outputTokens)) +
      " | " + (response.cacheReadTokens === null ? "—" : format(response.cacheReadTokens)) +
      " | " + (response.cacheWriteTokens === null ? "—" : format(response.cacheWriteTokens)) +
      " | " + summary.toolUsage.recordedRequests + " | " + summary.toolUsage.unavailableRequests +
      " | " + summary.toolUsage.notApplicableRequests + " |";
  }).join("\n");
  const fields = (scope: UsageScopeSummary) => {
    const rows = Object.entries(scope.fieldTotals).sort(([a], [b]) => a.localeCompare(b));
    return rows.length ? rows.map(([field, value]) => "| " + field + " | " + format(value) + " |").join("\n")
      : "| — | Unavailable |";
  };
  const conflictText = Object.entries(report.conflictsByKind).length
    ? Object.entries(report.conflictsByKind).sort(([a], [b]) => a.localeCompare(b))
      .map(([kind, count]) => "- " + kind + ": " + count).join("\n")
    : "- No inconsistent duplicate records were found.";
  return [
    "# Usage baseline",
    "",
    "- Collected: " + report.collectedAt,
    "- Source manifest SHA-256: " + report.sourceManifestSha256,
    "- Source unchanged during collection: " + (report.sourceManifestReadOnlyVerified ? "yes" : "no; inspect the source before relying on this report"),
    "- Requests identified: " + report.requests.total.toLocaleString("en-US"),
    "- Billing completeness: incomplete; provider records can omit usage and this is not an account invoice.",
    "",
    "## Requests and recorded usage by category",
    "",
    "| Category | Requests | Response usage recorded | Response usage unavailable | Input tokens | Output tokens | Cache reads | Cache writes | Tool usage recorded | Tool usage unavailable | Tool usage not applicable |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    categoryRows,
    "",
    "## Overall response usage fields",
    "",
    "These fields are totaled independently. Detail fields such as cached tokens can be subsets of input tokens, so do not add every row together.",
    "",
    "| Field | Recorded total |",
    "| --- | ---: |",
    fields(report.responseUsage),
    "",
    "## Overall image-tool usage fields",
    "",
    "| Field | Recorded total |",
    "| --- | ---: |",
    fields(report.toolUsage),
    "",
    "## Coverage gaps",
    "",
    "- Response usage unavailable: " + report.coverageGaps.responseUsageUnavailable.toLocaleString("en-US") + " requests.",
    "- Image-tool usage unavailable: " + report.coverageGaps.toolUsageUnavailable.toLocaleString("en-US") + " requests.",
    "- Image-tool usage not applicable: " + report.toolUsage.notApplicableRequests.toLocaleString("en-US") + " requests.",
    "- Missing provider response ID: " + report.coverageGaps.missingResponseIds.toLocaleString("en-US") + " requests; legacy fallback identities were used where possible.",
    "- Failed requests without response usage: " + report.coverageGaps.failedRequestsWithoutResponseUsage.toLocaleString("en-US") + ".",
    "- Failed requests without tool usage: " + report.coverageGaps.failedRequestsWithoutToolUsage.toLocaleString("en-US") + ".",
    "- Duplicate records deduplicated by response ID: " + report.duplicateResponseRecords.toLocaleString("en-US") + ".",
    "- Inconsistent duplicates flagged: " + report.inconsistentDuplicateRecords.toLocaleString("en-US") + ".",
    conflictText,
    "",
    "## Recorded cost estimates",
    "",
    "- Requests with an explicit numeric estimate: " + report.costEstimates.recordedRequests.toLocaleString("en-US") + " of " + report.requests.total.toLocaleString("en-US") + ".",
    "- Estimates marked complete: " + report.costEstimates.completeRequests.toLocaleString("en-US") + ".",
    "- Recorded estimate total: " + (report.costEstimates.totalUsd === null ? "Unavailable" : "$" + report.costEstimates.totalUsd.toFixed(4)) + ".",
    "- No cost is calculated from token or image measurements.",
    "",
    "## Accounting method",
    "",
    ...report.accountingMethod.map((item) => "- " + item),
    "",
  ].join("\n");
}

/** Read and analyze a manifest directly; never opens it through LibraryStore. */
export function writeUsageBaselineReport(sourceManifestPath: string, outputDirectory: string): WrittenUsageBaseline {
  if (!sourceManifestPath?.trim() || !outputDirectory?.trim())
    throw new Error("Provide both a source manifest file and an explicit output folder.");
  const sourcePath = path.resolve(sourceManifestPath);
  const outputPath = path.resolve(outputDirectory);
  if (!fs.statSync(sourcePath).isFile()) throw new Error("The source path must be a library manifest file.");
  const libraryRoot = fs.realpathSync(path.dirname(sourcePath));
  const canonicalOutput = canonicalPotentialPath(outputPath);
  if (isWithin(libraryRoot, canonicalOutput))
    throw new Error("Choose an output folder outside the production library.");

  const sourceBytes = fs.readFileSync(sourcePath);
  const sourceManifestSha256 = sha256(sourceBytes);
  let parsed: unknown;
  try { parsed = JSON.parse(sourceBytes.toString("utf8")); }
  catch { throw new Error("The source manifest is not valid JSON."); }
  if (!isRecord(parsed)) throw new Error("The source manifest must contain a JSON object.");
  const collectedAt = new Date().toISOString();
  const ledger = collectUsageLedger(parsed as Library);
  const sourceManifestReadOnlyVerified = sha256(fs.readFileSync(sourcePath)) === sourceManifestSha256;
  const report = buildReport(sourceManifestSha256, collectedAt, sourceManifestReadOnlyVerified, ledger);

  fs.mkdirSync(outputPath, { recursive: true });
  const safeTimestamp = collectedAt.replaceAll(":", "-").replaceAll(".", "-");
  const base = "usage-baseline-" + safeTimestamp;
  const jsonPath = path.join(outputPath, base + ".json");
  const markdownPath = path.join(outputPath, base + ".md");
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  fs.writeFileSync(markdownPath, markdown(report), { flag: "wx" });
  return { jsonPath, markdownPath, report };
}
