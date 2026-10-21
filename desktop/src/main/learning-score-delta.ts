import { createHash } from "node:crypto";
import type { GuideRule } from "../shared/types";
import { learnedRuleKey, readLearnedRules, replaceLearnedRules, type LearnedRule } from "../shared/learned-rules.ts";
import { resolveRuleCitation, type FrozenEditableRule, type FrozenRuleCatalog } from "./rules";

export interface ScoreDeltaRevisionEvidence {
  revision_id: string;
  scene_id: string;
  parent_id?: string | null;
  score?: number | null;
  user_evidence?: readonly string[];
}

export type ScoreDeltaSupport =
  | { revision_id: string; visual_observation: string; user_quote?: never }
  | { revision_id: string; user_quote: string; visual_observation?: never };

interface ScoreDeltaOperationBase {
  evidence: readonly ScoreDeltaSupport[];
}

export type ScoreDeltaOperation =
  | (ScoreDeltaOperationBase & { kind: "add"; text: string; applies_to: string })
  | (ScoreDeltaOperationBase & { kind: "revise"; target_citation_id: string; target_contribution_id: string; text: string; applies_to: string })
  | (ScoreDeltaOperationBase & { kind: "withdraw"; target_citation_id: string; target_contribution_id: string });

export interface ScoreDeltaInput {
  base_catalog_id: string;
  source_id: string;
  selected_revision_id: string;
  revisions: readonly ScoreDeltaRevisionEvidence[];
  operations: readonly ScoreDeltaOperation[];
}

export interface AvailableScoreContribution {
  contribution_id: string;
  citation_id: string;
  rule_id: string;
  text: string;
  source_id: string;
  applies_to: string;
}

export type ScoreDeltaFailureReason = "stale_catalog" | "invalid_source" | "invalid_evidence_chain" |
  "invalid_evidence" | "invalid_operation" | "duplicate_operation" | "stale_target" | "ineligible_target";

export type ScoreDeltaResult =
  | { ok: true; changed: boolean; guide_text: string; learned_rules: LearnedRule[] }
  | { ok: false; reason: ScoreDeltaFailureReason };

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();
const normalizedEvidence = (text: string) => collapse(text).toLowerCase();

function contributionId(catalogId: string, citationId: string, sourceId: string, appliesTo: string) {
  return createHash("sha256").update(JSON.stringify([catalogId, citationId, sourceId, appliesTo])).digest("hex").slice(0, 24);
}

function contributorsOf(rule: FrozenEditableRule) {
  if (rule.contributors?.length) return rule.contributors;
  if (rule.source.kind === "score") return [{ source: rule.source, applies_to: rule.applies_to, confidence: rule.confidence }];
  return [];
}

/** List only active, inferred score contributions that can be changed in this frozen catalog. */
export function availableScoreContributions(catalog: FrozenRuleCatalog): AvailableScoreContribution[] {
  const learned = new Set(readLearnedRules(catalog.guide.text, baseRules(catalog)).map((rule) => learnedRuleKey(rule.text)));
  return catalog.guide.rules.flatMap((rule) => rule.status === "active" && rule.eligible_for_replacement
    ? contributorsOf(rule).flatMap((contributor) => contributor.source.kind === "score" && contributor.confidence === "inferred" &&
      learned.has(learnedRuleKey(rule.text))
      ? [{ contribution_id: contributionId(catalog.catalog_id, rule.citation_id, contributor.source.id, contributor.applies_to),
        citation_id: rule.citation_id, rule_id: rule.id, text: rule.text, source_id: contributor.source.id,
        applies_to: contributor.applies_to }]
      : [])
    : []);
}

function cloneRule(rule: LearnedRule): LearnedRule {
  return { text: rule.text, contributors: rule.contributors.map((contributor) => ({
    source: { ...contributor.source }, applies_to: contributor.applies_to, confidence: contributor.confidence,
  })) };
}

function baseRules(catalog: FrozenRuleCatalog): GuideRule[] {
  return catalog.guide.rules.map((rule) => ({
    id: rule.id, text: rule.text, applies_to: rule.applies_to,
    source: { ...rule.source },
    contributors: rule.contributors?.map((contributor) => ({ ...contributor, source: { ...contributor.source } })),
    confidence: rule.confidence, status: rule.status, superseded_by: rule.superseded_by,
  }));
}

function validateEvidenceChain(input: ScoreDeltaInput) {
  if (typeof input.selected_revision_id !== "string" || !input.selected_revision_id ||
      !Array.isArray(input.revisions) || !input.revisions.length) return false;
  const ids = new Set<string>();
  const sceneId = input.revisions[0]?.scene_id;
  for (let index = 0; index < input.revisions.length; index++) {
    const revision = input.revisions[index];
    if (!revision || typeof revision.revision_id !== "string" || !revision.revision_id.trim() ||
        typeof revision.scene_id !== "string" || !revision.scene_id || revision.scene_id !== sceneId ||
        ids.has(revision.revision_id)) return false;
    if (revision.score !== undefined && revision.score !== null &&
        (typeof revision.score !== "number" || !Number.isFinite(revision.score))) return false;
    if (revision.user_evidence !== undefined && (!Array.isArray(revision.user_evidence) ||
        !revision.user_evidence.every((item: unknown) => typeof item === "string"))) return false;
    if (index > 0 && revision.parent_id !== input.revisions[index - 1].revision_id) return false;
    ids.add(revision.revision_id);
  }
  return input.revisions.at(-1)?.revision_id === input.selected_revision_id;
}

function validateSupport(items: readonly ScoreDeltaSupport[], revisions: readonly ScoreDeltaRevisionEvidence[]) {
  if (!Array.isArray(items) || !items.length || items.length > 8) return false;
  const byId = new Map(revisions.map((revision) => [revision.revision_id, revision]));
  const used = new Set<string>();
  let hasScoredRevision = false;
  for (const item of items) {
    if (!item || typeof item.revision_id !== "string" || used.has(item.revision_id)) return false;
    const revision = byId.get(item.revision_id);
    if (!revision) return false;
    used.add(item.revision_id);
    if (typeof revision.score === "number" && Number.isFinite(revision.score)) hasScoredRevision = true;
    const visual = item.visual_observation;
    const quote = item.user_quote;
    if (typeof visual === "string" && quote === undefined) {
      const detail = collapse(visual);
      if (detail.length < 24 || detail.split(/\s+/).length < 4) return false;
    } else if (typeof quote === "string" && visual === undefined) {
      const detail = collapse(quote);
      if (detail.length < 12) return false;
      const supplied = (revision.user_evidence || []).some((candidate) =>
        normalizedEvidence(candidate).includes(normalizedEvidence(detail)));
      if (!supplied) return false;
    } else return false;
  }
  return hasScoredRevision;
}

function cleanedRule(value: unknown) {
  if (typeof value !== "string") return undefined;
  const text = collapse(value);
  if (!text || text.length > 500 || /[\r\n<>]/.test(value) || text.startsWith("- ") || text.startsWith("* ") || text.includes("<!--"))
    return undefined;
  return text;
}

function targetRule(catalog: FrozenRuleCatalog, citationId: string) {
  const resolution = resolveRuleCitation(catalog, { id: citationId, catalog_id: catalog.catalog_id, module: catalog.module });
  if (!resolution.ok) return undefined;
  return catalog.guide.rules.find((rule) => rule.citation_id === resolution.citation_id);
}

/** Validate an entire score delta against one frozen guide and revision-chain snapshot, then render it atomically. */
export function mergeScoreDelta(catalog: FrozenRuleCatalog, input: ScoreDeltaInput): ScoreDeltaResult {
  if (!catalog || typeof catalog !== "object" || !catalog.guide || !input || typeof input !== "object")
    return { ok: false, reason: "invalid_operation" };
  if (!Array.isArray(input.operations)) return { ok: false, reason: "invalid_operation" };
  if (input.operations.length === 0)
    return { ok: true, changed: false, guide_text: catalog.guide.text,
      learned_rules: readLearnedRules(catalog.guide.text, baseRules(catalog)).map(cloneRule) };
  if (input.base_catalog_id !== catalog.catalog_id) return { ok: false, reason: "stale_catalog" };
  if (typeof input.source_id !== "string" || !input.source_id.trim() || input.source_id !== input.source_id.trim() ||
      input.source_id === "*" || input.source_id.length > 200)
    return { ok: false, reason: "invalid_source" };
  if (!validateEvidenceChain(input)) return { ok: false, reason: "invalid_evidence_chain" };
  if (input.operations.length > 12) return { ok: false, reason: "invalid_operation" };

  const rules = baseRules(catalog);
  const existingLearned = readLearnedRules(catalog.guide.text, rules).map(cloneRule);
  const available = availableScoreContributions(catalog);
  const plans: ({ kind: "add"; text: string; applies_to: string } |
    { kind: "revise"; text: string; applies_to: string; rule: FrozenEditableRule; source_id: string; old_applies_to: string } |
    { kind: "withdraw"; rule: FrozenEditableRule; source_id: string; old_applies_to: string })[] = [];
  const touchedTargets = new Set<string>();
  const touchedText = new Set<string>();
  const outputKeys = new Set<string>();
  const allCurrentScoreSources = catalog.guide.rules.flatMap((rule) => contributorsOf(rule)
    .filter((contributor) => contributor.source.kind === "score").map((contributor) => contributor.source.id));
  if (allCurrentScoreSources.includes(input.source_id)) return { ok: false, reason: "duplicate_operation" };

  for (const operation of input.operations) {
    if (!operation || !validateSupport(operation.evidence, input.revisions)) return { ok: false, reason: "invalid_evidence" };
    if (operation.kind === "add") {
      const text = cleanedRule(operation.text), appliesTo = cleanedRule(operation.applies_to);
      if (!text || !appliesTo) return { ok: false, reason: "invalid_operation" };
      const key = learnedRuleKey(text);
      if (outputKeys.has(key) || touchedText.has(key)) return { ok: false, reason: "duplicate_operation" };
      outputKeys.add(key);
      const sameLearned = existingLearned.find((rule) => learnedRuleKey(rule.text) === key);
      const sameGuideRule = catalog.guide.rules.find((rule) => rule.status === "active" && learnedRuleKey(rule.text) === key);
      if (!sameLearned && sameGuideRule) return { ok: false, reason: "duplicate_operation" };
      if (sameGuideRule && !sameGuideRule.eligible_for_replacement) return { ok: false, reason: "ineligible_target" };
      plans.push({ kind: "add", text, applies_to: appliesTo });
      continue;
    }
    if (operation.kind !== "revise" && operation.kind !== "withdraw") return { ok: false, reason: "invalid_operation" };
    if (typeof operation.target_citation_id !== "string" || typeof operation.target_contribution_id !== "string")
      return { ok: false, reason: "invalid_operation" };
    const rule = targetRule(catalog, operation.target_citation_id);
    if (!rule) return { ok: false, reason: "stale_target" };
    if (rule.status !== "active" || !rule.eligible_for_replacement) return { ok: false, reason: "ineligible_target" };
    const targetKey = learnedRuleKey(rule.text);
    if (outputKeys.has(targetKey) || touchedText.has(targetKey)) return { ok: false, reason: "duplicate_operation" };
    const contribution = available.find((item) => item.contribution_id === operation.target_contribution_id &&
      item.citation_id === operation.target_citation_id);
    if (!contribution) return { ok: false, reason: "stale_target" };
    if (touchedTargets.has(operation.target_citation_id) || touchedTargets.has(contribution.contribution_id))
      return { ok: false, reason: "duplicate_operation" };
    touchedTargets.add(operation.target_citation_id);
    touchedTargets.add(contribution.contribution_id);
    touchedText.add(targetKey);
    if (operation.kind === "withdraw") {
      plans.push({ kind: "withdraw", rule, source_id: contribution.source_id, old_applies_to: contribution.applies_to });
      continue;
    }
    const text = cleanedRule(operation.text), appliesTo = cleanedRule(operation.applies_to);
    if (!text || !appliesTo) return { ok: false, reason: "invalid_operation" };
    const key = learnedRuleKey(text);
    if (outputKeys.has(key)) return { ok: false, reason: "duplicate_operation" };
    if (touchedText.has(key) && key !== targetKey) return { ok: false, reason: "duplicate_operation" };
    outputKeys.add(key);
    const sameGuideRule = catalog.guide.rules.find((candidate) => candidate.status === "active" && learnedRuleKey(candidate.text) === key);
    if (sameGuideRule && !sameGuideRule.eligible_for_replacement) return { ok: false, reason: "ineligible_target" };
    plans.push({ kind: "revise", text, applies_to: appliesTo, rule, source_id: contribution.source_id, old_applies_to: contribution.applies_to });
  }

  const next = existingLearned.map(cloneRule);
  let mutated = false;
  const findLearned = (text: string) => next.findIndex((rule) => learnedRuleKey(rule.text) === learnedRuleKey(text));
  const removeContribution = (text: string, sourceId: string, appliesTo: string) => {
    const index = findLearned(text);
    if (index < 0) return false;
    const rule = next[index];
    const before = rule.contributors.length;
    rule.contributors = rule.contributors.filter((item) => !(item.source.kind === "score" &&
      item.source.id === sourceId && item.applies_to === appliesTo));
    if (rule.contributors.length === before) return false;
    if (!rule.contributors.length) next.splice(index, 1);
    return true;
  };
  const addContribution = (text: string, appliesTo: string) => {
    const index = findLearned(text);
    const rule = index >= 0 ? next[index] : { text, contributors: [] };
    if (index < 0) next.push(rule);
    const already = rule.contributors.some((item) => item.source.kind === "score" &&
      item.source.id === input.source_id && item.applies_to === appliesTo);
    if (already) return false;
    rule.contributors.push({ source: { kind: "score", id: input.source_id }, applies_to: appliesTo, confidence: "inferred" });
    return true;
  };

  for (const plan of plans) {
    if (plan.kind === "add") {
      mutated = addContribution(plan.text, plan.applies_to) || mutated;
    } else if (plan.kind === "withdraw") {
      if (!removeContribution(plan.rule.text, plan.source_id, plan.old_applies_to))
        return { ok: false, reason: "stale_target" };
      mutated = true;
    } else {
      const isSame = learnedRuleKey(plan.rule.text) === learnedRuleKey(plan.text) && plan.old_applies_to === plan.applies_to;
      if (isSame) continue;
      if (!removeContribution(plan.rule.text, plan.source_id, plan.old_applies_to))
        return { ok: false, reason: "stale_target" };
      addContribution(plan.text, plan.applies_to);
      mutated = true;
    }
  }

  if (!mutated) return { ok: true, changed: false, guide_text: catalog.guide.text, learned_rules: existingLearned };
  const guideText = replaceLearnedRules(catalog.guide.text, next);
  return { ok: true, changed: guideText !== catalog.guide.text, guide_text: guideText, learned_rules: next };
}
