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
export function validateArtConfiguration(config: any) {
  assert.equal(config.conditions?.length, 2, "Use exactly two conditions");
  assert.ok(Number.isInteger(config.repetitions) && config.repetitions >= 2);
  assert.equal(config.maximum_paid_images, config.cases.length * 2 * config.repetitions);
  assert.ok(config.maximum_paid_images <= 12, "Each comparison is capped at 12 initial image jobs");
  for (const rows of [config.conditions, config.cases]) {
    assert.equal(new Set(rows.map((r: any) => r.id)).size, rows.length, "Condition and case IDs must be unique");
    assert.ok(rows.every((r: any) => /^[a-z][a-z0-9-]{0,63}$/.test(r.id)), "Use simple condition/case IDs without paths");
  }
  const setupCount = config.cases.filter((c: any) => c.setup_parent).length;
  assert.ok((config.maximum_paid_image_calls ?? config.maximum_paid_images) >= config.maximum_paid_images + setupCount, "Budget setup parents as image calls");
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
