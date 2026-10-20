import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogRules, parsePreferenceReview, preferences } from "../src/main/rules";
import { regionRect } from "../src/main/regions";
import { reconcileCorrections } from "../src/main/corrections";
import { validateRatings, summarizeHumanRatings } from "../tools/benchmark-report";
import type { AnnotationSnapshot, CorrectionAssessment } from "../src/shared/types";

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
  assert.equal(next.find((r) => r.text === "Use light outlines.")?.applies_to, "Internal object outlines");
  assert.equal(catalogRules("Use light outlines.", next).find((r) => r.text === "Use quiet rock facets.")?.status, "retired");
  assert.deepEqual(preferences("Use quiet rock facets. Keep crisp contours."), ["Use quiet rock facets.", "Keep crisp contours."]);
});
test("replacement requires a real human quote, exact old rule and an unprotected explicit preference", () => {
  const guide = "## Materials\nUse dark internal outlines.\n## Camera and construction grid\nUse orthographic projection.";
  const rules = catalogRules(guide);
  const response = { decision: "replace", reason: "A newer explicit preference replaces the earlier one.", existing_rule: "Use dark internal outlines.", replacement_quote: "Replace dark internal outlines with lighter ones.", applies_to: "Internal outlines" };
  const parse = (source: any, change = {}) => parsePreferenceReview(JSON.stringify({ ...response, ...change }), guide, "Use light internal outlines.", source, rules);
  assert.equal(parse({ kind: "reference", feedback: { messages: [response.replacement_quote] } }).decision, "replace");
  assert.equal(parse({ kind: "score", feedback: [response.replacement_quote] }).decision, "conflict");
  assert.equal(parse({ kind: "reference", feedback: { messages: ["Study the reference."], confirmed_proposals: response.replacement_quote } }).decision, "conflict");
  assert.equal(parse({ kind: "highlight", feedback: [response.replacement_quote] }, { existing_rule: "Use orthographic projection." }).decision, "conflict");
  assert.throws(() => parse({ kind: "highlight", feedback: [] }, { existing_rule: "invented" }), /cite an existing/);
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
