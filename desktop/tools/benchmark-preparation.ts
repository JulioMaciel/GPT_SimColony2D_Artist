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
  if (condition.prompt_experiment === undefined) return {};
  assert.equal(condition.prompt_experiment, "stable-prefix/v1", "Choose a supported prompt experiment");
  return { promptExperiment: "stable-prefix/v1" as const };
}
export function validateArtConfiguration(config: any) {
  assert.equal(config.conditions?.length, 2, "Use exactly two conditions");
  for (const condition of config.conditions) conditionPromptOptions(condition);
  const correctionFidelity = config.comparison_type === "correction_fidelity";
  assert.ok(Number.isInteger(config.repetitions) && config.repetitions >= (correctionFidelity ? 1 : 2));
  assert.equal(config.maximum_paid_images, config.cases.length * 2 * config.repetitions);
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
