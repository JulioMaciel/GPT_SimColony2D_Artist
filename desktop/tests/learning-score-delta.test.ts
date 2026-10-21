import { test } from "node:test";
import assert from "node:assert/strict";
import { replaceLearnedRules, type LearnedRule } from "../src/shared/learned-rules.ts";
import { catalogRules, freezeRuleCatalog, type FrozenRuleCatalog } from "../src/main/rules";
import { availableScoreContributions, mergeScoreDelta, type ScoreDeltaOperation, type ScoreDeltaRevisionEvidence } from "../src/main/learning-score-delta";

const scoreRule: LearnedRule = {
  text: "Reduce small rock speckles.",
  contributors: [{ source: { kind: "score", id: "score-run-old" }, applies_to: "Rock texture", confidence: "inferred" }],
};
const sharedRule: LearnedRule = {
  text: "Keep rock facets crisp.",
  contributors: [
    { source: { kind: "score", id: "score-run-shared" }, applies_to: "Rock texture", confidence: "inferred" },
    { source: { kind: "manual", id: "guide-owner" }, applies_to: "Rock surfaces", confidence: "explicit" },
  ],
};
const otherRule: LearnedRule = {
  text: "Keep cloth patterns restrained.",
  contributors: [{ source: { kind: "reference", id: "reference-1" }, applies_to: "Cloth", confidence: "explicit" }],
};
const revisions: ScoreDeltaRevisionEvidence[] = [
  { revision_id: "revision-root", parent_id: "", scene_id: "scene-1", score: 5 },
  { revision_id: "revision-selected", parent_id: "revision-root", scene_id: "scene-1", score: 8,
    user_evidence: ["Keep the rock edges crisp and avoid mottling."] },
];

function makeCatalog(extra = "") {
  const learned = [scoreRule, sharedRule, otherRule].map((rule) => ({
    text: rule.text, contributors: rule.contributors.map((item) => ({
      source: { ...item.source }, applies_to: item.applies_to, confidence: item.confidence,
    })),
  }));
  const text = replaceLearnedRules(`# Explicit guide\n\nDraw clear silhouettes.${extra ? `\n${extra}` : ""}`, learned);
  const rules = catalogRules(text, [], { kind: "manual", id: "guide-owner" });
  return freezeRuleCatalog({ module: "scenes", guide: { id: "guide-1", text, rules }, protected_rules: [] });
}

function apply(catalog: FrozenRuleCatalog, operations: ScoreDeltaOperation[], supplied = revisions, sourceId = "score-run-new") {
  return mergeScoreDelta(catalog, {
    base_catalog_id: catalog.catalog_id, source_id: sourceId,
    selected_revision_id: supplied.at(-1)?.revision_id || "", revisions: supplied, operations,
  });
}

const visual = { revision_id: "revision-selected",
  visual_observation: "The scored image keeps the rock facets crisp with fewer small marks." } as const;
const addRockTexture: ScoreDeltaOperation = {
  kind: "add", text: "Keep rock textures crisp with restrained interior marks.", applies_to: "Rock texture", evidence: [visual],
};

test("adds one supported score rule while rendering unchanged guide rules from the frozen base", () => {
  const catalog = makeCatalog();
  const result = apply(catalog, [addRockTexture]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.changed, true);
  assert.match(result.guide_text, /Draw clear silhouettes/);
  assert.match(result.guide_text, /Keep rock facets crisp/);
  assert.match(result.guide_text, /Keep cloth patterns restrained/);
  assert.match(result.guide_text, /Keep rock textures crisp with restrained interior marks/);
  const added = result.learned_rules.find((rule) => rule.text === addRockTexture.text);
  assert.equal(added?.contributors[0].source.id, "score-run-new");
  assert.equal(added?.contributors[0].confidence, "inferred");
});

test("accepts a verbatim user quote tied to a scored revision", () => {
  const catalog = makeCatalog();
  const operation: ScoreDeltaOperation = {
    kind: "add", text: "Keep rock edges crisp and avoid mottling.", applies_to: "Rock texture",
    evidence: [{ revision_id: "revision-selected", user_quote: "Keep the rock edges crisp and avoid mottling." }],
  };
  const result = apply(catalog, [operation]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(result.guide_text, /Keep rock edges crisp and avoid mottling/);
});

test("rejects an invalid operation atomically and excludes sibling revisions", () => {
  const catalog = makeCatalog();
  const invalidSibling: ScoreDeltaOperation = {
    ...addRockTexture,
    text: "Add a sibling-only preference for rock shading.",
    evidence: [{ revision_id: "unrelated-sibling", visual_observation: "This sibling has a distinct rock shading treatment." }],
  };
  const result = apply(catalog, [addRockTexture, invalidSibling]);
  assert.deepEqual(result, { ok: false, reason: "invalid_evidence" });
});

test("withdraws only the score contributor and preserves a shared explicit rule", () => {
  const catalog = makeCatalog();
  const target = availableScoreContributions(catalog).find((item) => item.text === sharedRule.text)!;
  const operation: ScoreDeltaOperation = { kind: "withdraw", target_citation_id: target.citation_id,
    target_contribution_id: target.contribution_id, evidence: [visual] };
  const result = apply(catalog, [operation]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(result.guide_text, /Keep rock facets crisp/);
  const retained = result.learned_rules.find((rule) => rule.text === sharedRule.text)!;
  assert.deepEqual(retained.contributors.map((item) => item.source), [{ kind: "manual", id: "guide-owner" }]);
  assert.equal(retained.contributors[0].confidence, "explicit");
});

test("revises one eligible score contribution without removing other contributors", () => {
  const catalog = makeCatalog();
  const target = availableScoreContributions(catalog).find((item) => item.text === scoreRule.text)!;
  const operation: ScoreDeltaOperation = { kind: "revise", target_citation_id: target.citation_id,
    target_contribution_id: target.contribution_id, text: sharedRule.text, applies_to: "Rock texture", evidence: [visual] };
  const result = apply(catalog, [operation]);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.doesNotMatch(result.guide_text, /Reduce small rock speckles/);
  const merged = result.learned_rules.find((rule) => rule.text === sharedRule.text)!;
  assert.ok(merged.contributors.some((item) => item.source.kind === "manual" && item.source.id === "guide-owner"));
  assert.ok(merged.contributors.some((item) => item.source.kind === "score" && item.source.id === "score-run-new"));
});

test("rejects unsupported user quotes, duplicate targets, and stale citations", () => {
  const catalog = makeCatalog();
  const target = availableScoreContributions(catalog).find((item) => item.text === scoreRule.text)!;
  const withdraw: ScoreDeltaOperation = { kind: "withdraw", target_citation_id: target.citation_id,
    target_contribution_id: target.contribution_id, evidence: [visual] };
  const unsupported: ScoreDeltaOperation = { ...withdraw,
    evidence: [{ revision_id: "revision-selected", user_quote: "a quote that was never supplied" }] };
  assert.deepEqual(apply(catalog, [unsupported]), { ok: false, reason: "invalid_evidence" });
  assert.deepEqual(apply(catalog, [withdraw, withdraw]), { ok: false, reason: "duplicate_operation" });
  const conflictingAdd: ScoreDeltaOperation = { kind: "add", text: scoreRule.text, applies_to: "Rock texture", evidence: [visual] };
  assert.deepEqual(apply(catalog, [withdraw, conflictingAdd]), { ok: false, reason: "duplicate_operation" });

  const newerCatalog = makeCatalog("The guide changed after the review began.");
  assert.deepEqual(apply(newerCatalog, [withdraw]), { ok: false, reason: "stale_target" });
});

test("rejects score-only evidence and leaves an empty delta byte-for-byte unchanged", () => {
  const catalog = makeCatalog();
  const scoreOnly = { ...addRockTexture, evidence: [{ revision_id: "revision-selected" }] } as unknown as ScoreDeltaOperation;
  assert.deepEqual(apply(catalog, [scoreOnly]), { ok: false, reason: "invalid_evidence" });
  const result = apply(catalog, []);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.changed, false);
  assert.equal(result.guide_text, catalog.guide.text);
});
