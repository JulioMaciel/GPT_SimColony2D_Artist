import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, pngHeader } from "../src/main/library";
import { catalogRules } from "../src/main/rules";
import { mergeSelectedGuideRules } from "../src/shared/learned-rules";
import { planWallRuleChange, WALL_RULE_TEXT } from "../tools/apply-wall-rule";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
const oldWallOne = "In top-down scenes, keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground.";
const oldWallTwo = "For walls, retain a narrow cap and show two readable masonry faces, including at gameplay size.";
const oldWallThree = "Keep wall tops thin and show clear side faces from top to ground on vertical wall runs.";
const material = "Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear.";
const sideFaces = "Show restrained left and right lateral faces on north–south wall runs.";
const footprint = "Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells.";
const outputCheck = "Environment only: no characters, creatures, interface, text, labels or selection markers. Before finishing the single requested PNG, check the camera, cardinal prop orientation, shared grid anchors including perimeter objects, wall faces, quiet natural terrain, crisp texture simplification and readability at reduced gameplay scale. Check each explicit requested correction against the visible result. This check does not request another generation.";
const sourceText = `# Guide\n\n## Materials and gameplay readability\n- ${material} ${sideFaces} ${footprint}\n\n## Output check\n${outputCheck}\n\n<!-- BEGIN HIGHLIGHT LEARNING wall-1 -->\n## Highlight\n- ${oldWallOne}\n<!-- END HIGHLIGHT LEARNING wall-1 -->\n\n<!-- BEGIN HIGHLIGHT LEARNING wall-2 -->\n## Highlight\n- ${oldWallTwo}\n<!-- END HIGHLIGHT LEARNING wall-2 -->\n\n<!-- BEGIN HIGHLIGHT LEARNING wall-3 -->\n## Highlight\n- ${oldWallThree}\n<!-- END HIGHLIGHT LEARNING wall-3 -->`;

function makeStore() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-wall-rule-"));
  const store = new LibraryStore(root, path.resolve("resources"), { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }) });
  return { root, store, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

test("wall-rule migration retains material and footprint rules, replaces wall text and preserves other collections", () => {
  const fixture = makeStore();
  try {
    const guide = fixture.store.saveGuide(sourceText, "global");
    const plan = planWallRuleChange(guide);
    assert.deepEqual(Object.keys(plan.superseded_rules), [oldWallOne, oldWallTwo, oldWallThree]);
    assert.deepEqual(Object.values(plan.superseded_rules), [WALL_RULE_TEXT, WALL_RULE_TEXT, WALL_RULE_TEXT]);
    assert.equal((plan.text.match(new RegExp(WALL_RULE_TEXT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length, 1);
    assert.ok(plan.text.includes(material));
    assert.ok(plan.text.includes(footprint));
    assert.ok(!plan.text.includes(sideFaces));
    assert.ok(!plan.text.includes("wall faces, "));
    assert.ok(plan.text.includes(outputCheck.replace("wall faces, ", "")));

    const before = structuredClone(fixture.store.data);
    const saved = fixture.store.saveGuide(plan.text, "global", "", {
      summary: "Wall rule test",
      superseded_rules: plan.superseded_rules,
      rule_scopes: { [WALL_RULE_TEXT]: "Masonry walls" },
    });
    for (const [key, value] of Object.entries(before))
      if (key !== "guides" && Array.isArray(value)) assert.deepEqual(fixture.store.data[key], value);
    assert.deepEqual(fixture.store.data.guides.slice(0, -1), before.guides);
    assert.equal(fixture.store.data.guides.length, before.guides.length + 1);
    for (const old of [oldWallOne, oldWallTwo, oldWallThree]) {
      const retired = saved.rules?.find((rule) => rule.text === old);
      assert.equal(retired?.status, "superseded");
      assert.equal(retired?.superseded_by, WALL_RULE_TEXT);
    }
    assert.equal(saved.rules?.filter((rule) => rule.status === "active" && rule.text === WALL_RULE_TEXT).length, 1);
  } finally { fixture.close(); }
});

test("wall-rule migration rejects unrecognized changes and accepts only the observed prefix variant", () => {
  const rules = catalogRules(sourceText);
  assert.doesNotThrow(() => planWallRuleChange({ id: "current", text: sourceText, rules }));
  const changed = sourceText.replace(oldWallOne, oldWallOne.replace("In top-down scenes, ", "Across all camera views, "));
  assert.throws(() => planWallRuleChange({ id: "changed", text: changed, rules: catalogRules(changed) }), /missing it or contains a changed version/);
});

test("user-approved guide rule merges supersede only the selected rules", () => {
  const base = "# Guide\n\n## Materials\n- Keep masonry blocks clearly separated.\n- Keep wall caps narrow and continuous.\n- Keep wood frames dark.";
  const previousRules = catalogRules(base);
  const selected = previousRules.filter((rule) => rule.text.includes("masonry blocks") || rule.text.includes("wall caps"));
  const merged = "Keep masonry blocks clearly separated under narrow, continuous caps.";
  const result = mergeSelectedGuideRules(base, selected, merged, previousRules);
  const next = catalogRules(result.text, previousRules, { kind: "manual", id: "" }, result.superseded_rules, result.rule_scopes);
  for (const old of selected) {
    const superseded = next.find((rule) => rule.id === old.id);
    assert.equal(superseded?.status, "superseded");
    assert.equal(superseded?.superseded_by, merged);
    assert.ok(!result.text.includes(old.text));
  }
  assert.equal(next.find((rule) => rule.text === merged)?.status, "active");
  assert.equal(next.find((rule) => rule.text === "Keep wood frames dark.")?.status, "active");
});
