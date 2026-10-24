import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { Annotation, Guide } from "../shared/types";
import { consolidateLearnedRules, learnedRuleContributions, learnedRuleOccurrenceCounts, readLearnedRules, learnedRuleKey } from "../shared/learned-rules.ts";
import { ruleRepeatReport } from "../shared/rule-repeats.ts";
import { catalogRules } from "./rules";

const sha256 = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const inside = (root: string, candidate: string) => {
  const relative = path.relative(root, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
};
function currentGuides(value: unknown) {
  if (!value || typeof value !== "object" || !Array.isArray((value as { guides?: unknown }).guides))
    throw Error("The selected manifest has no readable guide collection.");
  const result = new Map<string, Guide>();
  for (const raw of (value as { guides: unknown[] }).guides) {
    if (!raw || typeof raw !== "object") continue;
    const guide = raw as Guide;
    if (guide.status === "applied" && typeof guide.text === "string" && typeof guide.scope === "string")
      result.set(`${guide.scope}\0${guide.scene_id || ""}`, guide);
  }
  return [...result.values()];
}

export function writeRuleRenderReport(sourcePath: string, outputDirectory: string) {
  const source = fs.realpathSync(sourcePath);
  const sourceRoot = fs.realpathSync(path.dirname(source));
  const output = path.resolve(outputDirectory);
  let parent = output;
  while (!fs.existsSync(parent) && path.dirname(parent) !== parent) parent = path.dirname(parent);
  const resolvedParent = fs.realpathSync(parent);
  const resolvedOutput = path.join(resolvedParent, path.relative(parent, output));
  if (inside(sourceRoot, resolvedOutput)) throw Error("The candidate output folder must be outside the source library.");
  const sourceBefore = fs.readFileSync(source);
  const manifestHash = sha256(sourceBefore);
  const library = JSON.parse(sourceBefore.toString("utf8")) as unknown;
  const guides = currentGuides(library);
  if (!guides.length) throw Error("The selected manifest has no applied guides to report.");
  const annotations = library && typeof library === "object" && Array.isArray((library as { annotations?: unknown }).annotations)
    ? (library as { annotations: Annotation[] }).annotations : [];
  const ruleRepeats = ruleRepeatReport(annotations);
  fs.mkdirSync(output, { recursive: true });

  const results = guides.map((guide) => {
    const priorRules = guide.rules || catalogRules(guide.text);
    const candidate = consolidateLearnedRules(guide.text, priorRules);
    const nextRules = catalogRules(candidate, priorRules);
    const beforeActive = priorRules.filter((rule) => rule.status === "active");
    const afterActive = nextRules.filter((rule) => rule.status === "active");
    const beforeTexts = new Set(beforeActive.map((rule) => learnedRuleKey(rule.text)));
    const afterTexts = new Set(afterActive.map((rule) => learnedRuleKey(rule.text)));
    const beforeLearned = readLearnedRules(guide.text, priorRules);
    const afterLearned = readLearnedRules(candidate, priorRules);
    const beforeOccurrences = learnedRuleOccurrenceCounts(guide.text);
    const afterOccurrences = learnedRuleOccurrenceCounts(candidate);
    const duplicateLines = (counts: Map<string, number>) => [...counts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0);
    const beforeContributions = learnedRuleContributions(beforeLearned);
    const afterContributions = learnedRuleContributions(afterLearned);
    const contributionKey = (item: typeof beforeContributions[number]) => JSON.stringify([
      learnedRuleKey(item.text), item.source.kind, item.source.id, item.applies_to, item.confidence,
    ]);
    const beforeContributionKeys = new Set(beforeContributions.map(contributionKey));
    const afterContributionKeys = new Set(afterContributions.map(contributionKey));
    const lostTexts = [...beforeTexts].filter((key) => !afterTexts.has(key));
    const lostContributions = [...beforeContributionKeys].filter((key) => !afterContributionKeys.has(key));
    const addedTexts = [...afterTexts].filter((key) => !beforeTexts.has(key));
    return {
      scope: guide.scope,
      scene_id: guide.scene_id || "",
      guideId: guide.id,
      beforeCharacters: guide.text.length,
      afterCharacters: candidate.length,
      beforeActiveRules: beforeActive.length,
      afterActiveRules: afterActive.length,
      beforeLearnedContributions: beforeContributions.length,
      afterLearnedContributions: afterContributions.length,
      duplicateLearnedLinesBefore: duplicateLines(beforeOccurrences),
      duplicateLearnedLinesAfter: duplicateLines(afterOccurrences),
      duplicateLearnedLinesRemoved: duplicateLines(beforeOccurrences) - duplicateLines(afterOccurrences),
      learnedTopicsBefore: new Set(beforeContributions.map((item) => item.applies_to)).size,
      learnedTopicsAfter: new Set(afterContributions.map((item) => item.applies_to)).size,
      lostActiveRules: lostTexts,
      addedActiveRules: addedTexts,
      lostSourceContributions: lostContributions.length,
      sourceContributionCoverage: beforeContributionKeys.size - lostContributions.length,
      candidate,
    };
  });

  const jsonPath = path.join(output, "rule-render-coverage.json");
  const reportPath = path.join(output, "rule-render-coverage.md");
  const candidatePaths: string[] = [];
  for (const result of results) {
    const fileScope = `${result.scope}${result.scene_id ? `-${result.scene_id}` : ""}`.replace(/[^A-Za-z0-9_-]/g, "-");
    const candidatePath = path.join(output, `candidate-${fileScope}-guide.md`);
    fs.writeFileSync(candidatePath, result.candidate, "utf8");
    candidatePaths.push(candidatePath);
  }
  const report = {
    generatedAt: new Date().toISOString(),
    sourceManifestSha256: manifestHash,
    sourceManifestReadOnlyVerified: false,
    method: "Read-only JSON parse; legacy source blocks normalized into one source-aware learned section; exact text and source contributions compared. No semantic condensation.",
    guides: results.map(({ candidate: _candidate, ...result }) => result),
    rule_repeats: ruleRepeats,
  };
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  const repeatedRuleLines = ruleRepeats.rules.flatMap((group) => [
    `### ${group.decision === "covered" ? "Covered" : "Conflicting"}: ${group.rule_text}`,
    "",
    `Scenes (${group.distinct_scene_count}): ${group.distinct_scene_ids.map((id) => `\`${id}\``).join(", ") || "none"}. Versions: ${group.distinct_scene_revision_count}. Latest date: ${group.latest_date || "unknown"}.`,
    ...(group.flagged ? ["Not changing the result. Consider a style anchor or the tile workflow."] : []),
    "",
    ...group.notes.map((note) => `- ${note.date || "Unknown date"} · annotation \`${note.annotation_id}\` · scene \`${note.scene_id || "unknown"}\` · revision \`${note.revision_id || "unknown"}\` · ${note.comment.replace(/\s+/g, " ")}`),
    "",
  ]);
  const noRuleLines = ruleRepeats.no_rule_proposed.flatMap((note) => [
    `- ${note.date || "Unknown date"} · ${note.decision || "no decision recorded"} · annotation \`${note.annotation_id}\` · scene \`${note.scene_id || "unknown"}\` · revision \`${note.revision_id || "unknown"}\` · ${note.comment.replace(/\s+/g, " ")}`,
  ]);
  const markdown = [
    "# Learned-rule rendering candidate and coverage",
    "",
    `Generated: ${report.generatedAt}`,
    `Source manifest SHA-256: \`${manifestHash}\``,
    "",
    "This report reads the selected manifest directly and does not open, migrate, recover or save the library. The candidate only consolidates learned-rule rendering and exact duplicates; it makes no semantic rewrite or change to the active guide.",
    "",
    ...results.flatMap((result, index) => [
      `## ${result.scope}${result.scene_id ? ` · ${result.scene_id}` : ""} guide`,
      "",
      `Guide version: \`${result.guideId}\``,
      `Active rules: ${result.beforeActiveRules} before; ${result.afterActiveRules} after.`,
      `Learned source contributions: ${result.beforeLearnedContributions} before; ${result.afterLearnedContributions} after; ${result.lostSourceContributions} lost.`,
      `Repeated learned lines: ${result.duplicateLearnedLinesBefore} before; ${result.duplicateLearnedLinesAfter} after; ${result.duplicateLearnedLinesRemoved} removed.`,
      `Learned topics: ${result.learnedTopicsBefore} before; ${result.learnedTopicsAfter} after.`,
      `Text length: ${result.beforeCharacters} before; ${result.afterCharacters} after (${result.afterCharacters - result.beforeCharacters >= 0 ? "+" : ""}${result.afterCharacters - result.beforeCharacters} characters).`,
      `Rule coverage: ${result.lostActiveRules.length} active rule texts lost; ${result.addedActiveRules.length} added.`,
      result.lostActiveRules.length ? `Lost rules: ${result.lostActiveRules.map((item) => `\`${item}\``).join(", ")}` : "All active rule texts are covered.",
      result.addedActiveRules.length ? `Added rules: ${result.addedActiveRules.map((item) => `\`${item}\``).join(", ")}` : "No active rule text was added.",
      `Candidate: \`${path.basename(candidatePaths[index])}\``,
      "",
    ]),
    "## Rules repeated after being saved",
    "",
    "Covered and conflicting annotation reviews are grouped by the cited rule. Counts use distinct scenes and distinct scene plus revision pairs.",
    "",
    ...(repeatedRuleLines.length ? repeatedRuleLines : ["No completed covered or conflicting annotation reviews cite a guide rule.", ""]),
    "### No rule proposed",
    "",
    ...(noRuleLines.length ? noRuleLines : ["No completed annotation reviews were recorded without a rule proposal."]),
    "",
    "Exact duplicate lines are rendered once while contributor IDs, scopes, confidence and catalog history remain represented in guide metadata. Human review and visual validation are still required before any production guide rewrite.",
  ].join("\n");
  fs.writeFileSync(reportPath, markdown, "utf8");
  const sourceAfter = fs.readFileSync(source);
  report.sourceManifestReadOnlyVerified = sha256(sourceAfter) === manifestHash;
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  if (!report.sourceManifestReadOnlyVerified) throw Error("The source manifest changed during report generation.");
  return { report, jsonPath, reportPath, candidatePaths };
}
