import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateArtConfiguration, conditionTargets, conditionPromptOptions, directionConditions, auditPreparedPrompt, measureWallPromptShare } from "../tools/benchmark-preparation";
import { loadHistoricalComposer } from "../tools/historical-composer";
import { LibraryStore, pngHeader } from "../src/main/library";
import { DEFAULT_WEIGHTS } from "../src/shared/art";

const configuration = (name: string) => JSON.parse(fs.readFileSync(path.resolve(`tools/art-benchmark-${name}.config.json`), "utf8"));

const correctionFidelityConfiguration = () => ({
  comparison_type: "correction_fidelity",
  repetitions: 1,
  maximum_paid_images: 4,
  maximum_paid_image_calls: 4,
  maximum_paid_text_calls: 12,
  automatic_corrections: 0,
  paid_call_schedule: {
    image_calls: 4,
    correction_check_text_calls: 8,
    paired_review_text_calls: 2,
    text_calls_planned: 10,
    text_call_cap: 12,
    automatic_image_follow_ups: 0,
    additional_localization_calls: 0,
  },
  conditions: [
    { id: "existing-path", guide_source: "active" },
    { id: "clean-crop-bounds", guide_source: "active", image_treatment_experiment: "clean-crop-bounds/v1" },
  ],
  cases: [
    { id: "wall", scene_id: "wall-scene", parent_id: "wall-parent", focus_annotation_id: "wall-correction" },
    { id: "rock", scene_id: "rock-scene", parent_id: "rock-parent", focus_annotation_id: "rock-correction" },
  ],
});

test("correction-fidelity mode freezes the four-image pair and bounded text schedule", () => {
  const config = correctionFidelityConfiguration();
  assert.doesNotThrow(() => validateArtConfiguration(config));

  const followUps = structuredClone(config);
  followUps.automatic_corrections = 1;
  assert.throws(() => validateArtConfiguration(followUps), /automatic image follow-ups/);

  const extraLocalization = structuredClone(config);
  extraLocalization.paid_call_schedule.additional_localization_calls = 1;
  assert.throws(() => validateArtConfiguration(extraLocalization), /without an extra provider localization call/);

  const changedTreatment = structuredClone(config);
  changedTreatment.conditions[1].image_treatment_experiment = "other-treatment/v1";
  assert.throws(() => validateArtConfiguration(changedTreatment), /one IMG-02 clean-crop\/bounds treatment/);
});

test("wall-learning configurations freeze three user briefs, historical guide, active anchor and six image calls", () => {
  const config = {
    comparison_type: "wall_learning", repetitions: 1, maximum_paid_images: 6, maximum_paid_image_calls: 6,
    maximum_paid_text_calls: 0, automatic_corrections: 0,
    conditions: [
      { id: "before", guide_id: "537628a3733649fca54cd8feb9945437", style_anchor_mode: "none" },
      { id: "after", guide_source: "active", style_anchor_mode: "active" },
    ],
    cases: ["a", "b", "c"].map((id) => ({ id, title: id, aspect: "1536x1024", brief: `Distinct wall scene ${id}` })),
  };
  assert.doesNotThrow(() => validateArtConfiguration(config));
  const tooManyCalls = structuredClone(config); tooManyCalls.maximum_paid_text_calls = 1;
  assert.throws(() => validateArtConfiguration(tooManyCalls), /does not allocate correction or review calls/);
  const missingAnchor = structuredClone(config); missingAnchor.conditions[1].style_anchor_mode = "none";
  assert.throws(() => validateArtConfiguration(missingAnchor), /active post-rule guide and selected wall anchor/);
  const duplicateBrief = structuredClone(config); duplicateBrief.cases[2].brief = duplicateBrief.cases[1].brief;
  assert.throws(() => validateArtConfiguration(duplicateBrief), /must be distinct/);
});

test("wall refinement freezes one V1-parent image, three notes, V2 wall controls and two parallel checks", () => {
  const config = {
    comparison_type: "wall_learning_refinement", repetitions: 1, maximum_paid_images: 1, maximum_paid_image_calls: 1,
    maximum_paid_text_calls: 2, automatic_corrections: 0,
    paid_call_schedule: { image_calls: 1, correction_check_text_calls: 2, text_calls_planned: 2, text_call_cap: 2,
      automatic_image_follow_ups: 0, additional_localization_calls: 0 },
    conditions: [{ id: "v2-parallel", guide_source: "active", style_anchor_mode: "active", correction_check_policy: "parallel",
      image_treatment_experiment: "clean-crop-bounds/v2" }],
    cases: [{ id: "v1-refinement", scene_id: "scene", parent_id: "parent", annotation_ids: ["one", "two", "three"],
      targets: { ...DEFAULT_WEIGHTS, wall_height: 60, wall_faces: 70 } }],
  };
  assert.deepEqual(conditionPromptOptions(config.conditions[0]), { correctionCheckPolicy: "parallel" });
  assert.doesNotThrow(() => validateArtConfiguration(config));
  const textBudget = structuredClone(config); textBudget.maximum_paid_text_calls = 3;
  assert.throws(() => validateArtConfiguration(textBudget), /capped at two text calls/);
  const notes = structuredClone(config); notes.cases[0].annotation_ids.pop();
  assert.throws(() => validateArtConfiguration(notes), /same three V2 notes/);
});

test("saved V1-parent refinement config uses the recorded Cathedral 30 ids and V2 slider state", () => {
  const config = JSON.parse(fs.readFileSync(path.resolve("tools/art-benchmark-wall-learning-refinement.config.json"), "utf8"));
  validateArtConfiguration(config);
  assert.equal(config.cases[0].scene_id, "ded1ec6f455f469ebcc653a3c52e33cf");
  assert.equal(config.cases[0].parent_id, "0e05f1bb1ee24f6fa7bb08ba637114fb");
  assert.equal(config.cases[0].targets.wall_height, -8);
  assert.equal(config.cases[0].targets.wall_faces, 20);
  assert.deepEqual(config.cases[0].annotation_ids, [
    "30af0c3da8444be18547094a9dc8c654", "6e1d16fd42fc4cf4ba22f08aa262d8bf", "e3e51dea410249a981272efe8500f0e0",
  ]);
});

test("wall-prompt share counts characters in wall-related sentences only", () => {
  assert.deepEqual(measureWallPromptShare("Walls show masonry courses. Keep the grass restrained. A narrow capstone tops the run."), {
    total_sentences: 3, wall_sentences: 2, total_characters: 84, wall_characters: 58, share: 58 / 84,
  });
});

test("parent pilots budget genuine setup images and express both directions relative to the saved parent", () => {
  const config = configuration("parent-controls");
  validateArtConfiguration(config);
  assert.equal(config.maximum_paid_image_calls, 10);
  for (const c of config.cases) {
    const parent = { targets: { ...DEFAULT_WEIGHTS, ...c.setup_parent.targets } };
    const unchanged = conditionTargets(c, config.conditions[0], parent);
    const adjusted = conditionTargets(c, config.conditions[1], parent);
    assert.equal(unchanged.shading, parent.targets.shading);
    assert.equal(adjusted.shading, 15);
    const expected = directionConditions(config, c);
    const values = { unchanged: unchanged.shading, adjusted: adjusted.shading };
    assert.ok(values[expected.lower as keyof typeof values] < values[expected.higher as keyof typeof values]);
  }
  assert.throws(() => validateArtConfiguration({ ...config, maximum_paid_image_calls: 8 }), /Budget setup parents/);
  const mixed = structuredClone(config); mixed.conditions[0].composer_ref = "eed2927";
  assert.throws(() => validateArtConfiguration(mixed), /current composer/);
  const bad = structuredClone(config); bad.cases[0].id = "../escape";
  assert.throws(() => validateArtConfiguration(bad), /without paths/);
});

test("stable-prefix reuse freezes distinct briefs, two arms, and the assignment call caps", () => {
  const config = {
    comparison_type: "stable_prefix_reuse",
    repetitions: 2,
    maximum_paid_images: 8,
    maximum_paid_image_calls: 8,
    maximum_paid_text_calls: 16,
    automatic_corrections: 0,
    paid_call_schedule: {
      image_calls: 8,
      text_calls_planned: 0,
      text_call_cap: 16,
      automatic_image_follow_ups: 0,
      additional_localization_calls: 0,
    },
    conditions: [
      { id: "baseline", guide_source: "active" },
      { id: "stable-prefix", guide_source: "active", prompt_experiment: "stable-prefix/v1" },
    ],
    cases: [
      { id: "marsh", brief: "A roofless stone tollhouse beside a timber crossing over a contained marsh channel, with reeds and two short boundary walls.", aspect: "1536x1024" },
      { id: "tundra", brief: "Two roofless stone-and-timber storehouses around a paved tundra courtyard, with a low wall, snow patches and natural rocks.", aspect: "1536x1024" },
    ],
  };
  assert.deepEqual(conditionPromptOptions(config.conditions[0]), {});
  assert.deepEqual(conditionPromptOptions(config.conditions[1]), { promptExperiment: "stable-prefix/v1" });
  assert.doesNotThrow(() => validateArtConfiguration(config));

  const unsupported = structuredClone(config);
  unsupported.conditions[1].prompt_experiment = "unknown/v1";
  assert.throws(() => validateArtConfiguration(unsupported), /supported prompt experiment/);

  const duplicateBrief = structuredClone(config);
  duplicateBrief.cases[1].brief = duplicateBrief.cases[0].brief;
  assert.throws(() => validateArtConfiguration(duplicateBrief), /distinct briefs/);
});

test("historical Phase 3 preparers retain matched references and controls while freezing different request structures", (context) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-composer-test-"));
  context.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const versions = ["eed2927", "4a869a1"].map((ref) => loadHistoricalComposer(ref, path.join(folder, "sources")));
  assert.equal(versions[0].provenance.control_contract_sha256, versions[1].provenance.control_contract_sha256);
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(path.join(folder, "library"), path.resolve("resources"), codec);
  context.after(() => store.close());
  store.saveGuide("Preserve cardinal stone walls and clean material shapes.", "global", "");
  const scene = store.createScene({ title: "Matched", brief: "A roofless stone courtyard beside a marsh", tags: [], aspect: "1536x1024" });
  const offline = { async request() { throw Error("Historical preparation must not call a provider"); } };
  const jobs = versions.map((version) => new version.Studio(store, offline, () => {}, () => {}).prepare({
    sceneId: scene.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "Preserve the crossing", annotationIds: [],
  }));
  assert.deepEqual(jobs[0].targets, jobs[1].targets);
  assert.deepEqual(jobs[0].references.map((r: any) => [r.role, r.sha256]), jobs[1].references.map((r: any) => [r.role, r.sha256]));
  assert.equal(jobs[0].prompt_structure, undefined);
  assert.equal(jobs[1].prompt_structure.version, 3);
  assert.match(jobs[1].prompt_structure.user_content, /Preserve the crossing/);
  assert.ok(versions[0].generationInstructions.length > 0);
  assert.equal(auditPreparedPrompt(jobs[0]).structure_version, null);
  assert.equal(auditPreparedPrompt(jobs[1]).structure_version, 3);
  assert.deepEqual(auditPreparedPrompt(jobs[0]).reference_roles, auditPreparedPrompt(jobs[1]).reference_roles);
  assert.throws(() => loadHistoricalComposer("main", folder), /explicit historical commit/);
  const frozenFile = path.join(folder, "sources", versions[0].provenance.commit, "desktop/src/main/studio.ts");
  fs.appendFileSync(frozenFile, "\n// changed\n");
  assert.throws(() => loadHistoricalComposer("eed2927", path.join(folder, "sources")), /source changed/);
});
