import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { catalogRules, parsePreferenceReview, preferences, protectedRuleContext } from "../src/main/rules";
import { regionRect } from "../src/main/regions";
import { reconcileCorrections } from "../src/main/corrections";
import { validateRatings, summarizeHumanRatings } from "../tools/benchmark-report";
import type { AnnotationSnapshot, CorrectionAssessment } from "../src/shared/types";
import { consolidateLearnedRules, mergeLearnedRules, readLearnedRules } from "../src/shared/learned-rules";
import { generationGuide } from "../src/main/prompts";
import { writeRuleRenderReport } from "../src/main/rule-report";

test("clean crops clamp normalized legacy and current points without changing pixel scale", () => {
  const current = [{ x: .1, y: .2 }, { x: .3, y: .4 }];
  assert.deepEqual(regionRect(current, 1000, 500), { x: 56, y: 56, width: 288, height: 188 });
  assert.deepEqual(regionRect([[.1, .2], [.3, .4]] as any, 1000, 500), regionRect(current, 1000, 500));
  assert.deepEqual(regionRect([{ x: 0, y: 0 }, { x: 1, y: 1 }], 1000, 500), { x: 0, y: 0, width: 1000, height: 500 });
  assert.equal(regionRect([{ x: -1, y: 0 }, { x: .2, y: .2 }], 1000, 500), undefined);
});
test("independent visual disagreement is uncertain and retains both observations", () => {
  const annotations = [{ id: "wall" }] as AnnotationSnapshot[];
  const pass = (status: "satisfied" | "unmet", name: "overview" | "detail"): CorrectionAssessment => ({ pass: name, status: status === "satisfied" ? "passed" : "needs_changes", prompt: "check",
    corrections: [{ annotation_id: "wall", status, evidence: name === "overview" ? "The face appears present." : "The side face remains missing.", repair_instruction: status === "unmet" ? "Draw the left face." : "" }] });
  const merged = reconcileCorrections([pass("satisfied", "overview"), pass("unmet", "detail")], annotations);
  assert.equal(merged.status, "uncertain"); assert.deepEqual(merged.disagreements, ["wall"]);
  assert.match(merged.corrections[0].evidence, /face appears present/); assert.match(merged.corrections[0].evidence, /remains missing/);
  assert.equal(merged.corrections[0].repair_instruction, "Draw the left face.");
  assert.equal(reconcileCorrections([pass("satisfied", "overview")], annotations).status, "uncertain");
  assert.equal(reconcileCorrections([pass("unmet", "detail")], annotations).corrections[0].repair_instruction, "Draw the left face.");
});
test("rule history retains sources, scope and replaced or retired instructions", () => {
  const old = catalogRules("## Materials\nUse quiet rock facets.\nUse dark outlines.");
  const next = catalogRules("## Materials\nUse light outlines.\n<!-- BEGIN REFERENCE LEARNING ref-1 -->\n## Reference preference\n- Use quiet rock facets.\n<!-- END REFERENCE LEARNING ref-1 -->", old,
    { kind: "reference", id: "ref-1" }, { "Use dark outlines.": "Use light outlines." }, { "Use light outlines.": "Internal object outlines" });
  assert.equal(next.find((r) => r.text === "Use dark outlines.")?.status, "superseded");
  assert.equal(next.find((r) => r.text === "Use quiet rock facets.")?.source.kind, "seed");
  assert.deepEqual(next.find((r) => r.text === "Use quiet rock facets.")?.contributors?.map((item) => [item.source.kind, item.source.id]).sort(),
    [["reference", "ref-1"], ["seed", ""]]);
  assert.equal(next.find((r) => r.text === "Use light outlines.")?.applies_to, "Internal object outlines");
  assert.equal(catalogRules("Use light outlines.", next).find((r) => r.text === "Use quiet rock facets.")?.status, "retired");
  assert.deepEqual(preferences("Use quiet rock facets. Keep crisp contours."), ["Use quiet rock facets.", "Keep crisp contours."]);
});
test("replacement requires a real human quote, exact old rule and an unprotected explicit preference", () => {
  const guide = "## Materials\nUse dark internal outlines.\n## Camera and construction grid\nUse orthographic projection.";
  const rules = catalogRules(guide);
  const protectedRules = protectedRuleContext("global");
  const response = { decision: "replace", reason: "A newer explicit preference replaces the earlier one.", existing_rule: "Use dark internal outlines.",
    existing_rule_origin: "editable_guide", replacement_quote: "Replace dark internal outlines with lighter ones.", applies_to: "Internal outlines" };
  const parse = (source: any, change = {}) => parsePreferenceReview(JSON.stringify({ ...response, ...change }), guide, "Use light internal outlines.", source, rules, protectedRules);
  assert.equal(parse({ kind: "reference", feedback: { messages: [response.replacement_quote] } }).decision, "replace");
  assert.equal(parse({ kind: "score", feedback: [response.replacement_quote] }).decision, "conflict");
  assert.equal(parse({ kind: "reference", feedback: { messages: ["Study the reference."], confirmed_proposals: response.replacement_quote } }).decision, "conflict");
  assert.equal(parse({ kind: "highlight", feedback: [response.replacement_quote] }, { existing_rule: "Use orthographic projection." }).decision, "conflict");
  assert.throws(() => parse({ kind: "highlight", feedback: [] }, { existing_rule: "invented" }), /cite an exact current rule/);
  const protectedRule = protectedRules.find((item) => item.id === "environment-scope-and-camera")!;
  const conflict = parsePreferenceReview(JSON.stringify({ decision: "conflict", reason: "This would change the protected camera.",
    existing_rule: protectedRule.text, existing_rule_origin: "protected_policy" }), guide, "Use an isometric projection.",
    { kind: "highlight", feedback: [] }, rules, protectedRules);
  assert.equal(conflict.existing_rule_origin, "protected_policy");
  assert.equal(conflict.decision, "conflict");
  const guideConflict = parsePreferenceReview(JSON.stringify({ decision: "conflict", reason: "This contradicts the current camera rule.",
    existing_rule: "Use orthographic projection.", existing_rule_origin: "editable_guide" }), guide, "Use an isometric projection.",
    { kind: "highlight", feedback: [] }, rules, protectedRules);
  assert.equal(guideConflict.existing_rule_origin, "editable_guide");
  assert.equal(guideConflict.decision, "conflict");
  assert.throws(() => parsePreferenceReview(JSON.stringify({ decision: "conflict", reason: "Camera conflict.",
    existing_rule: protectedRule.text, existing_rule_origin: "editable_guide" }), guide, "Use an isometric projection.",
    { kind: "highlight", feedback: [] }, rules, protectedRules), /exact current rule/);
});

test("compatible scoped style rules can be added without treating drawing language as protected policy", () => {
  const environmentPolicy = protectedRuleContext("global");
  const creaturePolicy = protectedRuleContext("creature");
  assert.ok(environmentPolicy.some((rule) => rule.id === "environment-grid-and-footprints"));
  assert.ok(!environmentPolicy.some((rule) => /NO arms|NO weapons/.test(rule.text)));
  assert.ok(creaturePolicy.some((rule) => rule.id === "creature-anatomy-and-equipment" && /NO arms/.test(rule.text)));
  assert.ok(!creaturePolicy.some((rule) => rule.id.startsWith("environment-")));
  const guide = "## Materials\nUse quiet stone surfaces with crisp facets.";
  const rules = catalogRules(guide);
  const parsed = parsePreferenceReview(JSON.stringify({ decision: "add", reason: "This preserves the wall construction while refining the material treatment.",
    existing_rule: "", existing_rule_origin: "none", applies_to: "Stone walls with readable faces" }), guide,
    "Keep stone wall faces readable while reducing surface mottling.", { kind: "highlight", feedback: ["Keep stone wall faces readable"] }, rules, protectedRuleContext("global"));
  assert.equal(parsed.decision, "add");
  assert.equal(parsed.applies_to, "Stone walls with readable faces");
  const replace = parsePreferenceReview(JSON.stringify({ decision: "replace", reason: "The user explicitly changed the style preference.",
    existing_rule: "Use quiet stone surfaces with crisp facets.", existing_rule_origin: "editable_guide",
    replacement_quote: "Replace quiet facets with a looser hand-inked finish.", applies_to: "Stone rendering" }), guide,
    "Use a looser hand-inked finish on stone.", { kind: "highlight", feedback: ["Replace quiet facets with a looser hand-inked finish."] },
    rules, protectedRuleContext("global"));
  assert.equal(replace.decision, "replace");
});

test("legacy learned sources consolidate once and removing one source preserves duplicates from others", () => {
  const legacy = [
    "# Guide", "", "Base camera rule.", "",
    "<!-- BEGIN HIGHLIGHT LEARNING ann-1 -->", "## Highlight", "- Keep stone facets quiet.", "<!-- END HIGHLIGHT LEARNING ann-1 -->", "",
    "<!-- BEGIN REFERENCE LEARNING ref-2 -->", "## Reference preference", "- Keep stone facets quiet.", "- Keep wood frames warm.", "<!-- END REFERENCE LEARNING ref-2 -->",
  ].join("\n");
  const oldRules = catalogRules(legacy);
  assert.equal(mergeLearnedRules(legacy, [], { source: { kind: "highlight", id: "ann-missing" } }), legacy);
  const consolidated = consolidateLearnedRules(legacy, oldRules);
  assert.equal((consolidated.match(/## Learned preferences/g) || []).length, 1);
  assert.doesNotMatch(consolidated, /BEGIN HIGHLIGHT LEARNING|BEGIN REFERENCE LEARNING/);
  assert.equal((consolidated.match(/- Keep stone facets quiet\./g) || []).length, 1);
  const stone = catalogRules(consolidated, oldRules).find((rule) => rule.text === "Keep stone facets quiet.")!;
  assert.deepEqual(stone.contributors?.map((item) => [item.source.kind, item.source.id]).sort(), [["highlight", "ann-1"], ["reference", "ref-2"]]);
  const updated = mergeLearnedRules(consolidated, ["Use clear, broad stone planes."], {
    source: { kind: "highlight", id: "ann-1" }, scopes: { "Use clear, broad stone planes.": "Natural stone" }, previousRules: catalogRules(consolidated, oldRules),
  });
  const remaining = readLearnedRules(updated);
  const retainedStone = remaining.find((rule) => rule.text === "Keep stone facets quiet.")!;
  assert.deepEqual(retainedStone.contributors.map((item) => [item.source.kind, item.source.id]), [["reference", "ref-2"]]);
  assert.equal((updated.match(/- Keep stone facets quiet\./g) || []).length, 1);
  assert.match(updated, /### Natural stone/);
  const promptText = generationGuide(updated);
  assert.doesNotMatch(promptText, /<!-- RULE|"source"|ann-1|ref-2/);
  assert.match(promptText, /Use clear, broad stone planes/);
});

test("rule coverage report writes a candidate outside the source and leaves the manifest unchanged", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-rule-report-"));
  const library = path.join(root, "library");
  const output = path.join(root, "reports");
  fs.mkdirSync(library);
  const text = "# Guide\n\n<!-- BEGIN HIGHLIGHT LEARNING ann-1 -->\n## Highlight\n- Keep stone facets quiet.\n<!-- END HIGHLIGHT LEARNING ann-1 -->\n\n<!-- BEGIN REFERENCE LEARNING ref-2 -->\n## Reference\n- Keep stone facets quiet.\n<!-- END REFERENCE LEARNING ref-2 -->";
  const source = path.join(library, "library.json");
  fs.writeFileSync(source, JSON.stringify({ guides: [{ id: "guide-1", created_at: "now", text, scope: "global", scene_id: "", status: "applied", parent_id: "" }] }));
  const before = fs.readFileSync(source);
  try {
    const result = writeRuleRenderReport(source, output);
    assert.equal(result.report.sourceManifestReadOnlyVerified, true);
    assert.deepEqual(fs.readFileSync(source), before);
    assert.equal(result.report.guides[0].lostSourceContributions, 0);
    assert.equal(result.report.guides[0].lostActiveRules.length, 0);
    assert.match(fs.readFileSync(result.candidatePaths[0], "utf8"), /Keep stone facets quiet/);
    assert.throws(() => writeRuleRenderReport(source, path.join(library, "inside")), /outside the source library/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test("human rating imports require confirmation, matching image hashes and actual bounded scores", () => {
  const run = { id: "run", jobs: [{ id: "a", image_file: "a.png", image_sha256: "hash-a" }] };
  const value = { run_id: "run", source: "human_gallery", human_confirmed: true, ratings: [{ id: "a", image_sha256: "hash-a", score: 7, note: "Clear edges" }] };
  assert.equal(validateRatings(value, run)[0].score, 7);
  assert.throws(() => validateRatings({ ...value, human_confirmed: false }, run), /actual human/);
  assert.throws(() => validateRatings({ ...value, ratings: [{ ...value.ratings[0], image_sha256: "wrong" }] }, run), /invalid image/);
  assert.throws(() => validateRatings({ ...value, ratings: [value.ratings[0], value.ratings[0]] }, run), /duplicate/);
  assert.throws(() => validateRatings({ ...value, ratings: [{ ...value.ratings[0], score: 0 }] }, run), /score/);
});

test("human comparisons use matched ratings and leave missing pairs unrated", () => {
  const run = { config: { conditions: [{ id: "original" }, { id: "consolidated" }], cases: [{ id: "wall", title: "Wall" }], repetitions: 2 },
    jobs: [
      { id: "a", case_id: "wall", repetition: 1, condition: "original" },
      { id: "b", case_id: "wall", repetition: 1, condition: "consolidated" },
      { id: "c", case_id: "wall", repetition: 2, condition: "original" },
      { id: "d", case_id: "wall", repetition: 2, condition: "consolidated" },
    ], human_ratings: [{ id: "a", score: 4, note: "" }, { id: "b", score: 5, note: "" }, { id: "c", score: 6, note: "" }, { id: "d", score: 5, note: "Grid alignment" }] };
  const full = summarizeHumanRatings(run);
  assert.deepEqual(full.conditions.map((c: any) => [c.count, c.mean]), [[2, 5], [2, 5]]);
  assert.deepEqual(full.pair_preferences, { consolidated: 1, original: 1 });
  assert.equal(full.notes[0].condition, "consolidated");
  const partial = summarizeHumanRatings({ ...run, human_ratings: run.human_ratings.slice(0, 3) });
  assert.deepEqual(partial.pair_preferences, { consolidated: 1, unrated: 1 });
  assert.equal(partial.conditions[1].mean, 5);
});
