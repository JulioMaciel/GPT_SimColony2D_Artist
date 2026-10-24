import assert from "node:assert/strict";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { GENERATION_INSTRUCTIONS } from "../src/main/prompts";
import { hash } from "../src/main/library";

export function auditPreparedPrompt(job: any) {
  const developer = job.prompt_structure?.developer_policy || job.generation_instructions || GENERATION_INSTRUCTIONS;
  const user = job.prompt_structure?.user_content || `${job.prompt}\nGenerate exactly one PNG now.`;
  const occurrences = (text: string) => text ? Math.max(user.split(text).length - 1,
    user.split(JSON.stringify(text).slice(1, -1)).length - 1) : 0;
  return { developer_characters: developer.length, user_characters: user.length, total_text_characters: developer.length + user.length,
    text_sha256: hash(JSON.stringify([developer, user])), structure_version: job.prompt_structure?.version || null,
    cache: job.prompt_structure?.cache || null,
    correction_instruction_occurrences: (job.annotation_snapshots || []).map((a: any) => ({ id: a.id, occurrences: occurrences(a.instruction) })),
    reference_roles: job.references.map((r: any) => ({ role: r.role, sha256: r.sha256 })) };
}

export function conditionTargets(testCase: any, condition: any, parent?: { targets: Record<string, number> }) {
  return { ...(parent?.targets || DEFAULT_WEIGHTS), ...(condition.targets || {}), ...(testCase.condition_targets?.[condition.id] || {}) };
}
export function directionConditions(config: any, testCase: any) {
  return { lower: testCase.direction?.lower_condition || config.control_metric?.lower_condition,
    higher: testCase.direction?.higher_condition || config.control_metric?.higher_condition };
}
export function conditionPromptOptions(condition: any) {
  const options: any = {};
  if (condition.prompt_experiment !== undefined) {
    assert.equal(condition.prompt_experiment, "stable-prefix/v1", "Choose a supported prompt experiment");
    options.promptExperiment = "stable-prefix/v1" as const;
  }
  if (condition.correction_check_policy !== undefined) {
    assert.ok(["dual", "conditional", "parallel"].includes(condition.correction_check_policy), "Choose a supported correction-check policy");
    options.correctionCheckPolicy = condition.correction_check_policy;
  }
  return options;
}
export function measureWallPromptShare(prompt: string) {
  const sentences = prompt.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim()).filter(Boolean);
  const wallSentences = sentences.filter((sentence) => /\bwall(?:s|ed|ing)?\b|\bmasonry\b|\bcapstones?\b|\blateral faces?\b/i.test(sentence));
  const totalCharacters = sentences.reduce((sum, sentence) => sum + sentence.length, 0);
  const wallCharacters = wallSentences.reduce((sum, sentence) => sum + sentence.length, 0);
  return { total_sentences: sentences.length, wall_sentences: wallSentences.length, total_characters: totalCharacters,
    wall_characters: wallCharacters, share: totalCharacters ? wallCharacters / totalCharacters : null };
}
export function validateArtConfiguration(config: any) {
  const wallLearning = config.comparison_type === "wall_learning";
  const wallRefinement = config.comparison_type === "wall_learning_refinement";
  const correctionFidelity = config.comparison_type === "correction_fidelity";
  const expectedConditions = wallRefinement ? 1 : 2;
  assert.equal(config.conditions?.length, expectedConditions, `Use exactly ${expectedConditions} conditions`);
  for (const condition of config.conditions) conditionPromptOptions(condition);
  const oneDraw = correctionFidelity || wallLearning || wallRefinement;
  assert.ok(Number.isInteger(config.repetitions) && config.repetitions >= (oneDraw ? 1 : 2));
  assert.equal(config.maximum_paid_images, config.cases.length * expectedConditions * config.repetitions);
  assert.ok(config.maximum_paid_images <= 12, "Each comparison is capped at 12 initial image jobs");
  for (const rows of [config.conditions, config.cases]) {
    assert.equal(new Set(rows.map((r: any) => r.id)).size, rows.length, "Condition and case IDs must be unique");
    assert.ok(rows.every((r: any) => /^[a-z][a-z0-9-]{0,63}$/.test(r.id)), "Use simple condition/case IDs without paths");
  }
  if (config.comparison_type === "stable_prefix_reuse") {
    assert.equal(config.repetitions, 2, "Stable-prefix reuse uses two repetitions");
    assert.equal(config.cases.length, 2, "Stable-prefix reuse needs two distinct briefs");
    assert.equal(config.maximum_paid_images, 8, "Stable-prefix reuse is capped at eight image jobs");
    assert.equal(config.maximum_paid_image_calls ?? config.maximum_paid_images, 8, "Stable-prefix reuse is capped at eight image calls");
    assert.equal(config.maximum_paid_text_calls, 16, "Stable-prefix reuse keeps the assignment text-call cap");
    assert.equal(config.automatic_corrections, 0, "Stable-prefix reuse disables automatic image follow-ups");
    assert.equal(config.conditions.filter((condition: any) => condition.prompt_experiment === undefined).length, 1,
      "Use one default version-3 baseline");
    assert.equal(config.conditions.filter((condition: any) => condition.prompt_experiment === "stable-prefix/v1").length, 1,
      "Use one stable-prefix/v1 experimental arm");
    assert.ok(config.conditions.every((condition: any) => condition.guide_source === "active" && !condition.guide_file &&
      !condition.composer_ref && !condition.image_treatment_experiment && !condition.targets),
      "Both arms must share the active guide, current composer and image settings");
    assert.ok(config.cases.every((testCase: any) => typeof testCase.brief === "string" && testCase.brief.trim() &&
      !testCase.scene_id && !testCase.parent_id && !testCase.setup_parent && !testCase.focus_annotation_id),
      "Use two distinct parentless briefs without setup images or corrections");
    assert.equal(new Set(config.cases.map((testCase: any) => testCase.brief.trim())).size, 2,
      "The stable-prefix requests must use distinct briefs");
    assert.equal(config.cases[0].aspect, config.cases[1].aspect, "Both briefs must use the same image dimensions");
    const schedule = config.paid_call_schedule;
    assert.equal(schedule?.image_calls, 8, "Freeze eight planned image requests");
    assert.equal(schedule?.text_calls_planned, 0, "Cache measurement does not allocate text checks or reviews");
    assert.equal(schedule?.text_call_cap, 16, "The frozen schedule must match the assignment text-call cap");
    assert.equal(schedule?.automatic_image_follow_ups, 0, "Do not allocate automatic image follow-ups");
    assert.equal(schedule?.additional_localization_calls, 0, "Do not allocate provider localization calls");
  }
  const setupCount = config.cases.filter((c: any) => c.setup_parent).length;
  assert.ok((config.maximum_paid_image_calls ?? config.maximum_paid_images) >= config.maximum_paid_images + setupCount, "Budget setup parents as image calls");
  if (correctionFidelity) {
    assert.equal(config.repetitions, 1, "Correction-fidelity proofs use one paired draw per fixed case");
    assert.deepEqual([...config.cases.map((c: any) => c.id)].sort(), ["rock", "wall"], "Use the fixed wall and rock cases only");
    assert.equal(config.maximum_paid_images, 4, "Correction-fidelity proof is capped at four image jobs");
    assert.equal(config.maximum_paid_image_calls ?? config.maximum_paid_images, 4, "Correction-fidelity proof is capped at four image calls");
    assert.equal(config.automatic_corrections, 0, "Correction-fidelity proof does not generate automatic image follow-ups");
    assert.ok(config.maximum_paid_text_calls <= 12, "Correction-fidelity proof is capped at twelve text calls");
    assert.ok(config.cases.every((c: any) => c.scene_id && c.parent_id && c.focus_annotation_id), "Each fixed case needs a saved parent and one focused correction");
    assert.ok(config.conditions.every((c: any) => c.guide_source === "active" && !c.guide_file && !c.composer_ref),
      "Both arms must keep the same active guide and current composer");
    assert.equal(config.conditions.filter((c: any) => !c.image_treatment_experiment).length, 1, "Use one existing-path baseline");
    assert.equal(config.conditions.filter((c: any) => c.image_treatment_experiment === "clean-crop-bounds/v1").length, 1,
      "Use one IMG-02 clean-crop/bounds treatment");
    assert.ok(config.conditions.every((c: any) => !c.image_treatment_experiment || c.image_treatment_experiment === "clean-crop-bounds/v1"),
      "Unknown image treatments are not allowed");
    const schedule = config.paid_call_schedule;
    assert.equal(schedule?.image_calls, 4, "Freeze four planned image calls");
    assert.equal(schedule?.correction_check_text_calls, 8, "Budget two correction-check passes per image");
    assert.equal(schedule?.paired_review_text_calls, 2, "Budget one blind comparison per fixed case");
    assert.equal(schedule?.text_calls_planned, 10, "Freeze the ten-call planned text allocation");
    assert.equal(schedule?.text_call_cap, config.maximum_paid_text_calls, "The frozen schedule must match the runner text cap");
    assert.equal(schedule?.automatic_image_follow_ups, 0, "Do not allocate automatic image follow-ups");
    assert.equal(schedule?.additional_localization_calls, 0, "Use the saved crop and bounds without an extra provider localization call");
  }
  if (wallLearning) {
    assert.equal(config.repetitions, 1, "Wall learning uses one draw per fixed scene");
    assert.equal(config.cases.length, 3, "Wall learning needs exactly three user-selected briefs");
    assert.equal(config.maximum_paid_images, 6, "Wall learning is capped at six image jobs");
    assert.equal(config.maximum_paid_image_calls ?? config.maximum_paid_images, 6, "Wall learning is capped at six image calls");
    assert.equal(config.maximum_paid_text_calls, 0, "The wall benchmark does not allocate correction or review calls");
    assert.equal(config.automatic_corrections, 0, "Wall benchmark disables image follow-ups");
    const before = config.conditions.filter((condition: any) => condition.guide_id && condition.style_anchor_mode === "none");
    const after = config.conditions.filter((condition: any) => condition.guide_source === "active" && condition.style_anchor_mode === "active");
    assert.equal(before.length, 1, "Use one exact pre-rule guide and no style anchor");
    assert.match(before[0].guide_id, /^[a-f0-9]{32}$/i, "Identify the frozen pre-rule guide by id");
    assert.equal(after.length, 1, "Use the active post-rule guide and selected wall anchor");
    assert.ok(config.conditions.every((condition: any) => !condition.composer_ref && !condition.targets &&
      !condition.image_treatment_experiment && !condition.prompt_experiment && !condition.correction_check_policy),
    "Keep the same production composer, controls and image treatment in both guide conditions");
    assert.ok(config.cases.every((testCase: any) => typeof testCase.brief === "string" && testCase.brief.trim() &&
      !testCase.scene_id && !testCase.parent_id && !testCase.setup_parent && !testCase.annotation_ids?.length),
    "Use three new, parentless user-selected scene briefs");
    assert.equal(new Set(config.cases.map((testCase: any) => testCase.brief.trim())).size, 3,
      "The three fixed wall briefs must be distinct");
    assert.ok(config.cases.every((testCase: any) => testCase.aspect === "1536x1024"), "Keep the production image dimensions fixed");
  }
  if (wallRefinement) {
    assert.equal(config.repetitions, 1, "The refinement check uses one image");
    assert.equal(config.cases.length, 1, "The refinement check uses one saved V1 parent");
    assert.equal(config.maximum_paid_images, 1, "The refinement check is capped at one image job");
    assert.equal(config.maximum_paid_image_calls ?? config.maximum_paid_images, 1, "The refinement check is capped at one image call");
    assert.equal(config.maximum_paid_text_calls, 2, "Parallel checks are capped at two text calls");
    assert.equal(config.automatic_corrections, 0, "The refinement check disables image follow-ups");
    const condition = config.conditions[0];
    assert.equal(condition.guide_source, "active", "Use the current approved guide");
    assert.equal(condition.style_anchor_mode, "active", "Use the user's active style anchor");
    assert.equal(condition.correction_check_policy, "parallel", "The refinement check uses parallel review passes");
    assert.equal(condition.image_treatment_experiment, "clean-crop-bounds/v2", "Use the selected V2 clean-crop treatment");
    const testCase = config.cases[0];
    assert.ok(testCase.scene_id && testCase.parent_id, "Use the recorded V1 scene and parent");
    assert.equal(testCase.annotation_ids?.length, 3, "Include the same three V2 notes");
    assert.equal(new Set(testCase.annotation_ids).size, 3, "The three notes must be unique");
    assert.ok(testCase.targets && ["wall_height", "wall_faces"].every((key) => Number.isFinite(testCase.targets[key])),
      "Use the recorded V2 wall slider state");
    assert.ok(config.paid_call_schedule && config.paid_call_schedule.image_calls === 1 &&
      config.paid_call_schedule.correction_check_text_calls === 2 && config.paid_call_schedule.text_calls_planned === 2 &&
      config.paid_call_schedule.text_call_cap === 2 && config.paid_call_schedule.automatic_image_follow_ups === 0 &&
      config.paid_call_schedule.additional_localization_calls === 0,
    "Freeze the one-image, two-check refinement budget");
  }
  if (setupCount) {
    assert.equal(config.automatic_corrections, 0, "Parent-control pilots use a single image per child");
    assert.ok(config.conditions.every((c: any) => c.guide_source === "active" && !c.composer_ref), "Setup parents and children use one approved guide and the current composer");
  }
  for (const c of config.cases) {
    const parent = c.setup_parent ? { targets: { ...DEFAULT_WEIGHTS, ...c.setup_parent.targets } } : undefined;
    for (const condition of config.conditions) {
      for (const [key, value] of Object.entries({ ...(condition.targets || {}), ...(c.condition_targets?.[condition.id] || {}), ...(c.setup_parent?.targets || {}) }))
        assert.ok(key in DEFAULT_WEIGHTS && Number.isFinite(value), `Invalid control target ${key}`);
      if (config.control_metric) assert.ok(Number.isFinite(conditionTargets(c, condition, parent)[config.control_metric.key]), "Every direction condition needs a target");
    }
    if (config.control_metric) {
      const expected = directionConditions(config, c);
      assert.notEqual(expected.lower, expected.higher);
      assert.ok([expected.lower, expected.higher].every((id) => config.conditions.some((condition: any) => condition.id === id)));
      assert.ok(config.conditions.every((condition: any) => !condition.composer_ref), "Vary control targets separately from the composer");
    }
  }
}
