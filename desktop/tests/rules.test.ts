import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { catalogRules, freezeRuleCatalog, parsePreferenceReview, parsePreferenceReviewV2, preferenceReviewPromptV2, preferenceReviewRequestV2, preferences, protectedEditableRule, protectedRuleContext, resolveRuleCitation } from "../src/main/rules";
import { regionRect } from "../src/main/regions";
import { reconcileCorrections } from "../src/main/corrections";
import { validateRatings, summarizeHumanRatings } from "../tools/benchmark-report";
import type { AnnotationSnapshot, CorrectionAssessment } from "../src/shared/types";
import { consolidateLearnedRules, mergeLearnedRules, readLearnedRules } from "../src/shared/learned-rules";
import { generationGuide } from "../src/main/prompts";
import { writeRuleRenderReport } from "../src/main/rule-report";
import { APPROVED_WALL_GUIDE_RULE } from "../src/shared/learned-rules";
import { preferenceReviewResponse } from "./preference-review-fixture";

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

test("frozen rule citations resolve by module and snapshot, retaining lineage and replacement eligibility", () => {
  const poolSentence = "Rivers, shorelines and pools occupy grid cells, with orthogonal runs, stepped banks and restrained irregularity within those cells.";
  const guideText = fs.readFileSync(path.resolve("resources", "ART_DIRECTION.md"), "utf8");
  assert.ok(guideText.includes(poolSentence), "the historically misattributed sentence must remain in the editable art direction");
  const rules = catalogRules(guideText);
  const protectedRules = protectedRuleContext("global");
  const catalog = freezeRuleCatalog({ module: "scenes", guide: { id: "guide-scene-1", text: guideText, rules }, protected_rules: protectedRules });
  const poolRule = catalog.guide.rules.find((rule) => rule.text === poolSentence)!;
  const poolCitation = { id: poolRule.citation_id, catalog_id: catalog.catalog_id, module: "scenes" as const };
  const resolvedPool = resolveRuleCitation(catalog, poolCitation);
  assert.equal(resolvedPool.ok, true);
  if (!resolvedPool.ok) throw new Error("The editable pool/grid rule should resolve.");
  assert.equal(resolvedPool.text, poolSentence);
  assert.equal(resolvedPool.origin, "editable_guide");
  assert.equal(resolvedPool.eligible_for_replacement, true);

  assert.deepEqual(resolveRuleCitation(catalog, { ...poolCitation, id: "unknown-rule" }), { ok: false, reason: "unknown_id" });
  const inactiveRules = rules.map((rule) => ({ ...rule, status: "retired" as const }));
  const inactiveCatalog = freezeRuleCatalog({ module: "scenes", guide: { id: "guide-inactive", text: guideText, rules: inactiveRules }, protected_rules: protectedRules });
  const inactive = inactiveCatalog.guide.rules.find((rule) => rule.text === poolSentence)!;
  assert.deepEqual(resolveRuleCitation(inactiveCatalog, { id: inactive.citation_id, catalog_id: inactiveCatalog.catalog_id, module: "scenes" }),
    { ok: false, reason: "inactive" });
  assert.deepEqual(resolveRuleCitation(catalog, { ...poolCitation, module: "creatures" }), { ok: false, reason: "wrong_module" });
  assert.deepEqual(resolveRuleCitation(catalog, { ...poolCitation, catalog_id: "old-frozen-catalog" }), { ok: false, reason: "stale_identity" });

  const ambiguousRules = [rules[0], { ...rules[0], text: "A second rule sharing the first rule ID." }];
  const ambiguousCatalog = freezeRuleCatalog({ module: "scenes", guide: { id: "guide-ambiguous", text: guideText, rules: ambiguousRules }, protected_rules: protectedRules });
  const ambiguous = ambiguousCatalog.guide.rules[0];
  assert.deepEqual(resolveRuleCitation(ambiguousCatalog, { id: ambiguous.citation_id, catalog_id: ambiguousCatalog.catalog_id, module: "scenes" }),
    { ok: false, reason: "ambiguous" });

  const policy = catalog.protected_policy.rules[0];
  const policyCitation = { id: policy.citation_id, catalog_id: catalog.catalog_id, module: "scenes" as const };
  const resolvedPolicy = resolveRuleCitation(catalog, policyCitation);
  assert.equal(resolvedPolicy.ok, true);
  if (!resolvedPolicy.ok) throw new Error("A protected policy citation should resolve for reference.");
  assert.equal(resolvedPolicy.origin, "protected_policy");
  assert.equal(resolvedPolicy.eligible_for_replacement, false);
  assert.deepEqual(resolveRuleCitation(catalog, policyCitation, "replace"), { ok: false, reason: "ineligible_replacement_target" });
  const creatureCatalog = freezeRuleCatalog({ module: "creatures", guide: { id: "creature-guide", text: "Use clean silhouettes.", rules: catalogRules("Use clean silhouettes.") },
    protected_rules: protectedRuleContext("creature") });
  const creatureRule = creatureCatalog.guide.rules[0];
  assert.deepEqual(resolveRuleCitation(catalog, { id: creatureRule.citation_id, catalog_id: catalog.catalog_id, module: "scenes" }),
    { ok: false, reason: "wrong_module" });

  const oldRules = catalogRules("Use dark outlines.");
  const revisedRules = catalogRules("Use light outlines.", oldRules, { kind: "manual", id: "guide-edit" },
    { "Use dark outlines.": "Use light outlines." });
  const revisedCatalog = freezeRuleCatalog({ module: "scenes", guide: { id: "guide-scene-2", text: "Use light outlines.", rules: revisedRules }, protected_rules: protectedRules });
  assert.deepEqual(revisedCatalog.lineage, [{ from_rule_id: oldRules[0].id, to_rule_id: revisedRules[0].id }]);
  assert.deepEqual(resolveRuleCitation(revisedCatalog, poolCitation), { ok: false, reason: "stale_identity" });
});

test("versioned preference review resolves the saved pool/grid citation to its editable origin", () => {
  const poolSentence = "Rivers, shorelines and pools occupy grid cells, with orthogonal runs, stepped banks and restrained irregularity within those cells.";
  const guideText = fs.readFileSync(path.resolve("resources", "ART_DIRECTION.md"), "utf8");
  const rules = catalogRules(guideText);
  const catalog = freezeRuleCatalog({ module: "scenes", guide: { id: "saved-guide", text: guideText, rules },
    protected_rules: protectedRuleContext("global") });
  const request = preferenceReviewRequestV2(catalog, "Keep rivers and pools grid-aligned.",
    { kind: "highlight", feedback: { comment: "Keep rivers and pools grid-aligned.", clarifications: [] } }, "annotation-1", "global");
  const editable = request.editable_rules.find((rule) => rule.text === poolSentence)!;
  assert.ok(editable);
  assert.ok(request.protected_rules.every((rule) => rule.origin === "protected_policy"));
  assert.ok(request.editable_rules.every((rule) => rule.origin === "editable_guide"));
  const ordinaryPrompt = preferenceReviewPromptV2(request);
  assert.doesNotMatch(ordinaryPrompt, /existing_rule_origin/);
  assert.doesNotMatch(ordinaryPrompt, /explicitly asked to remember this for all future scenes/);
  const ordinaryPromptBeforeExplicitOverride = `REVIEW REUSABLE GUIDE PREFERENCE — CONTRACT ${request.contract_version}
This text-only review concerns one proposed reusable rule. Compare meaning, including paraphrases, narrower restatements and examples. Use the complete editable_rules and protected_rules collections supplied below. These are separate collections: editable_rules may contain guide preferences; protected_rules are immutable application policy. Do not infer a rule's origin from its wording. Do not invent user scores or confirmation.
Return JSON with contract_version, catalog_id, module, decision (add, covered, local, replace, conflict, uncertain), reason, citation_id, applies_to, replacement_quote. For covered, conflict or replace, citation_id must be copied exactly from the one cited entry in the supplied collections. For add, local or uncertain, citation_id must be empty. Do not return quoted rule text or a claimed origin; the application resolves both from citation_id. Include catalog_id and module exactly as given.
Only add or a fully supported replace may change the guide. Replacement can cite only an active editable_rules entry whose eligible_for_replacement is true. A protected_rules entry cannot be replaced. A replacement requires explicit highlight/reference feedback that clearly changes the previous preference and replacement_quote must exactly match the user's words. Score-inferred proposals cannot replace a rule. When two adjustable style preferences conflict, do not choose one silently: use an explicitly supported replacement or return conflict/uncertain. Preserve material scope and qualifiers. A local edit alone does not establish a preference for future drawings. Reject overly broad asset bans or incidental scene content.
FROZEN REQUEST
${JSON.stringify(request)}`;
  assert.equal(ordinaryPrompt, ordinaryPromptBeforeExplicitOverride);
  const explicitFeedback = { comment: "Keep rivers and pools grid-aligned.", clarifications: [], explicit_user_request: true };
  const explicitRequest = preferenceReviewRequestV2(catalog, request.proposal,
    { kind: "highlight", feedback: explicitFeedback }, "annotation-1", "global");
  assert.deepEqual(explicitRequest.source_evidence, explicitFeedback);
  assert.match(preferenceReviewPromptV2(explicitRequest), /explicitly asked to remember this for all future scenes, so do not return local for scope alone/);
  const response = { contract_version: request.contract_version, catalog_id: request.catalog_id, module: request.module,
    decision: "covered", reason: "The existing rule already covers the pool and river grid treatment.",
    citation_id: editable.citation_id, applies_to: "Rivers, shorelines and pools", replacement_quote: "" };
  const parsed = parsePreferenceReviewV2(JSON.stringify(response), catalog, request.proposal,
    { kind: "highlight", feedback: { comment: "Keep rivers and pools grid-aligned.", clarifications: [] } });
  assert.equal(parsed.existing_rule, poolSentence);
  assert.equal(parsed.existing_rule_origin, "editable_guide");
  assert.equal(parsed.existing_rule_id, editable.citation_id);

  assert.throws(() => parsePreferenceReviewV2(JSON.stringify({ ...response, citation_id: "unknown-citation" }), catalog,
    request.proposal, { kind: "highlight", feedback: [] }), /invalid rule ID \(unknown_id\)/);
  assert.throws(() => parsePreferenceReviewV2(JSON.stringify({ ...response, catalog_id: "stale-catalog" }), catalog,
    request.proposal, { kind: "highlight", feedback: [] }), /mismatched contract or frozen catalog identity/);
  const policyCitation = request.protected_rules[0].citation_id;
  assert.throws(() => parsePreferenceReviewV2(JSON.stringify({ ...response, decision: "replace", citation_id: policyCitation,
    replacement_quote: "Replace this policy." }), catalog, request.proposal,
  { kind: "reference", feedback: { messages: ["Replace this policy."] } }), /invalid rule ID \(ineligible_replacement_target\)/);

  const replaceGuide = "Use dark internal outlines.";
  const replaceCatalog = freezeRuleCatalog({ module: "scenes", guide: { id: "replace-guide", text: replaceGuide,
    rules: catalogRules(replaceGuide) }, protected_rules: protectedRuleContext("global") });
  const replaceId = replaceCatalog.guide.rules[0].citation_id;
  const replacement = { contract_version: "preference-review/v2", catalog_id: replaceCatalog.catalog_id, module: "scenes",
    decision: "replace", reason: "The user clearly changed this style preference.", citation_id: replaceId,
    applies_to: "Internal outlines", replacement_quote: "Replace dark internal outlines with lighter ones." };
  const referenceSource = { kind: "reference" as const, feedback: { messages: [replacement.replacement_quote] } };
  assert.equal(parsePreferenceReviewV2(JSON.stringify(replacement), replaceCatalog, "Use light internal outlines.", referenceSource).decision, "replace");
  assert.equal(parsePreferenceReviewV2(JSON.stringify(replacement), replaceCatalog, "Use light internal outlines.",
    { kind: "score", feedback: [replacement.replacement_quote] }).decision, "conflict");
});

test("the approved wall convention stays editable as one rule and can be cited as a conflict", () => {
  const material = "Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear.";
  const footprint = "Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells.";
  const guide = `# Guide\n\n## Materials\n- ${material}\n- ${APPROVED_WALL_GUIDE_RULE}\n- ${footprint}`;
  const rules = catalogRules(guide);
  const approved = rules.find((rule) => rule.text === APPROVED_WALL_GUIDE_RULE);
  assert.ok(approved, "the multi-sentence convention stays a single catalog entry");
  assert.equal(protectedEditableRule(APPROVED_WALL_GUIDE_RULE, protectedRuleContext("global")), false);
  assert.equal(protectedEditableRule(footprint, protectedRuleContext("global")), true);

  const catalog = freezeRuleCatalog({ module: "scenes", guide: { id: "wall-guide", text: guide, rules },
    protected_rules: protectedRuleContext("global") });
  const proposal = "Show clear side faces from top to ground on vertical wall runs";
  const source = { kind: "highlight" as const, feedback: { comment: proposal } };
  const request = preferenceReviewRequestV2(catalog, proposal, source, "wall-note", "global");
  const activeWallRuleTexts = rules.filter((rule) => rule.status === "active" && /wall|masonry|cap|footprint/i.test(rule.text))
    .map((rule) => rule.text);
  const requestedWallRuleTexts = request.editable_rules.filter((rule) => /wall|masonry|cap|footprint/i.test(rule.text))
    .map((rule) => rule.text);
  assert.deepEqual(requestedWallRuleTexts, activeWallRuleTexts);

  const prompt = preferenceReviewPromptV2(request);
  const response = preferenceReviewResponse([{ role: "user", content: [{ text: prompt }] }], {
    decision: "conflict", reason: "The existing wall convention already sets the side-face construction.",
    citationText: APPROVED_WALL_GUIDE_RULE, citationOrigin: "editable_guide",
  });
  const parsed = parsePreferenceReviewV2(JSON.stringify(response), catalog, proposal, source);
  assert.equal(parsed.decision, "conflict");
  assert.equal(parsed.existing_rule, APPROVED_WALL_GUIDE_RULE);
  assert.throws(() => parsePreferenceReviewV2(JSON.stringify({ ...response, citation_id: "unknown-wall-rule" }),
    catalog, proposal, source), /invalid rule ID \(unknown_id\)/);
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
  fs.writeFileSync(source, JSON.stringify({
    guides: [{ id: "guide-1", created_at: "now", text, scope: "global", scene_id: "", status: "applied", parent_id: "" }],
    annotations: [
      { id: "annotation-covered", created_at: "2026-10-01T10:00:00Z", scene_id: "scene-a", revision_id: "revision-a",
        comment: "Keep stone facets quiet.", guide_rule_reviews: [{ id: "review-covered", status: "completed", created_at: "2026-10-01T10:01:00Z",
          decision: "covered", existing_rule: "Keep stone facets quiet.", proposal: "Keep stone facets quiet." }] },
      { id: "annotation-unchanged", created_at: "2026-10-02T10:00:00Z", scene_id: "scene-b", revision_id: "revision-b",
        comment: "No reusable rule was proposed.", global_guide_learning_status: "completed_no_change", global_rule_review_decision: "unchanged" },
    ],
  }));
  const before = fs.readFileSync(source);
  try {
    const result = writeRuleRenderReport(source, output);
    assert.equal(result.report.sourceManifestReadOnlyVerified, true);
    assert.deepEqual(fs.readFileSync(source), before);
    assert.equal(result.report.guides[0].lostSourceContributions, 0);
    assert.equal(result.report.guides[0].lostActiveRules.length, 0);
    assert.equal(result.report.rule_repeats.rules[0].distinct_scene_count, 1);
    assert.equal(result.report.rule_repeats.no_rule_proposed[0].annotation_id, "annotation-unchanged");
    const reportText = fs.readFileSync(result.reportPath, "utf8");
    assert.match(reportText, /Rules repeated after being saved/);
    assert.match(reportText, /No rule proposed/);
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
