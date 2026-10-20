import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CONTROLS, DEFAULT_WEIGHTS, normalizeWeights } from "../src/shared/art";
import { CREATURE_CONTROLS, CREATURE_WEIGHTS, creatureBrief, normalizeCreatureWeights, resolveCreature } from "../src/shared/creatures";
import { SCENE_DIRECTION_PARAMETERS, SHARED_DIRECTION_PARAMETERS } from "../src/shared/direction-parameters";
import { directionParameterInstructions } from "../src/main/direction-parameters";
import { compose } from "../src/main/prompts";
import { composeCreature } from "../src/main/creature-prompts";
import { LibraryStore, hash, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import type { Provider } from "../src/main/provider";
import type { Revision, Scene } from "../src/shared/types";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-parameters-"));
  const store = new LibraryStore(root, path.resolve("resources"), { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }) });
  return { root, store, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

test("all optional scene controls and two creature controls restore at inherit for legacy settings", () => {
  assert.equal(CONTROLS.length, 38);
  assert.equal(CREATURE_CONTROLS.length, 10);
  assert.equal(new Set(CONTROLS.map(([key]) => key)).size, 38);
  const old = normalizeWeights({ texture: -125, structure: 730 });
  for (const { key } of SCENE_DIRECTION_PARAMETERS) {
    assert.equal(old[key], 0);
    assert.equal(normalizeWeights({ [key]: Infinity })[key], 0);
    assert.equal(normalizeWeights({ [key]: -1001.25 })[key], -1001.25);
  }
  assert.equal(old.texture, -125); assert.equal(old.structure, 730);
  const creature = normalizeCreatureWeights(Object.fromEntries(SCENE_DIRECTION_PARAMETERS.map(({ key }) => [key, 7])));
  for (const { key } of SHARED_DIRECTION_PARAMETERS) assert.equal(creature[key], 7);
  for (const { key } of SCENE_DIRECTION_PARAMETERS.filter((p) => !SHARED_DIRECTION_PARAMETERS.some((s) => s.key === p.key)))
    assert.equal(creature[key], undefined);
});

test("inherit keeps new and refinement prompts stable for the version 3 composers", () => {
  const s = { title: "Old abbey", brief: "A stone abbey", aspect: "1536x1024" } as Scene;
  const design = resolveCreature({ kind: "pawn", species: "human", gender: "female", profession: "farmer" });
  const c = { creature: design, brief: creatureBrief(design), aspect: "768x512" } as Scene;
  // These snapshots intentionally changed when stable policy moved to the developer block.
  assert.equal(hash(compose(s, undefined, DEFAULT_WEIGHTS, "", [], [])), "26246dbfc5ce2e70d13a22f52e4f56084ced3863f18e249c8a58771425dda1f1");
  assert.equal(hash(compose(s, { targets: DEFAULT_WEIGHTS } as Revision, DEFAULT_WEIGHTS, "", [], [])), "28f88ede30392d2152538a6589204449eef4a493c88a7b1ca84b984d0d4ef8c9");
  // The shared clothing control now includes existing monster outfits.
  assert.equal(hash(composeCreature(c, undefined, CREATURE_WEIGHTS, "", [], [], [])), "27e5fe746c34aeba92318c121f28e965f3dced2ea60aedf28f0a4fba49058d13");
  assert.equal(hash(composeCreature(c, { targets: CREATURE_WEIGHTS } as Revision, CREATURE_WEIGHTS, "", [], [], [])), "8313141dd8f0fcff1ade54017a34dfbbb4e8cd5d3a9625b4e357d408296eb725");
});

test("each signed parameter has independent direction, scope, inherited reset and parent change instructions", () => {
  for (const parameter of SCENE_DIRECTION_PARAMETERS) {
    const more = { ...DEFAULT_WEIGHTS, [parameter.key]: 12.5 };
    const positive = directionParameterInstructions("scenes", more, DEFAULT_WEIGHTS);
    assert.ok(positive.includes(parameter.more)); assert.ok(positive.includes(parameter.scope));
    assert.match(positive, /take precedence over conflicting fixed style/);
    assert.match(positive, /Never override camera/);
    assert.match(positive, /Parent offset 0; change: \+12.5 weight units/);
    const negative = directionParameterInstructions("scenes", { ...DEFAULT_WEIGHTS, [parameter.key]: -14 }, more);
    assert.ok(negative.includes(parameter.less));
    assert.match(negative, /change: -26.5 weight units/);
    assert.match(directionParameterInstructions("scenes", more, more), /change: unchanged/);
    assert.equal(directionParameterInstructions("scenes", DEFAULT_WEIGHTS, more), "");
    for (const other of SCENE_DIRECTION_PARAMETERS.filter((p) => p.key !== parameter.key))
      assert.ok(!positive.includes(`- ${other.label}: signed offset`));
  }
  for (const key of ["svg_style", "variation", "texture", "shading", "gradient_colors", "outlines"]) {
    const text = directionParameterInstructions("scenes", { ...DEFAULT_WEIGHTS, [key]: DEFAULT_WEIGHTS[key] + 1 });
    assert.match(text, /EXPLICIT ART-DIRECTION PARAMETER SCOPE/);
  }
});

test("every optional control persists in drafts and freezes authority without modifying saved guides", () => {
  const f = setup();
  try {
    const s = f.store.createScene({ title: "Parameter test", brief: "Existing rocks, a pond and trees.", tags: [], aspect: "1536x1024" });
    const before = structuredClone(f.store.data.guides);
    const provider: Provider = { async request() { throw Error("No provider request expected"); } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const initial = studio.prepare({ sceneId: s.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.equal(initial.generation_instructions, undefined);
    const parent = f.store.importResult(initial.id, png);
    const targets = { ...DEFAULT_WEIGHTS, ...Object.fromEntries(SCENE_DIRECTION_PARAMETERS.map(({ key }, i) => [key, i % 2 ? -3.25 : 4.5])) };
    f.store.saveDraft(s.id, parent.id, targets, "", []);
    const job = studio.prepare({ sceneId: s.id, parentId: parent.id, targets, note: "", annotationIds: [] });
    const frozen = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8"));
    for (const { key, label } of SCENE_DIRECTION_PARAMETERS) {
      assert.equal(f.store.data.refinement_drafts.at(-1)!.targets[key], targets[key]);
      assert.equal(frozen.targets[key], targets[key]);
      assert.ok(job.prompt.includes(`${label}: signed offset ${targets[key]}`));
      assert.ok(frozen.prompt_structure.user_content.includes(`${label}: signed offset ${targets[key]}`));
      assert.doesNotMatch(frozen.prompt_structure.developer_policy, /EXPLICIT ART-DIRECTION PARAMETER SCOPE/);
    }
    assert.deepEqual(f.store.data.guides, before);
    assert.equal(frozen.generation_instructions, job.generation_instructions);
  } finally { f.close(); }
});

test("provider receives frozen parameter authority on retry and creature requests exclude scene-only controls", async () => {
  const f = setup();
  try {
    let calls = 0; const requestInputs: unknown[][] = [];
    const provider: Provider = { async request(input) {
      requestInputs.push(input);
      if (++calls === 1) throw Error("Temporary mocked failure");
      return { image: png, responseId: "test", text: "", usage: {}, imageUsage: {}, revisedPrompt: "" };
    } };
    const c = f.store.createCreature({ kind: "pawn", species: "human", gender: "female", profession: "farmer" });
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: c.id, parentId: "", targets: { ...CREATURE_WEIGHTS, interior_lines: -2, accent_colors: 5, contact_shadows: 9 }, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.equal(job.targets.contact_shadows, undefined);
    assert.match(job.prompt, /Interior-line emphasis: signed offset -2/);
    assert.match(job.prompt, /Accent-color amount: signed offset 5/);
    assert.doesNotMatch(job.prompt, /Contact-shadow strength:|Ground tonal variation:|Water surface detail:/);
    const frozenInstructions = job.prompt_structure;
    f.store.saveGuide("A later creature guide must not change this request.", "creature");
    studio.runJob(jobId); await studio.pending;
    assert.equal(job.state, "imported");
    assert.deepEqual(requestInputs[0], requestInputs[1]);
    assert.ok(JSON.stringify(requestInputs[1][0]).includes("PROMPT AUTHORITY — VERSION 3"));
    assert.ok(JSON.stringify(requestInputs[1][1]).includes("EXPLICIT ART-DIRECTION PARAMETER SCOPE"));
    assert.ok(!JSON.stringify(requestInputs[1][0]).includes("EXPLICIT ART-DIRECTION PARAMETER SCOPE"));
    assert.deepEqual(job.prompt_structure, frozenInstructions);
  } finally { f.close(); }
});
