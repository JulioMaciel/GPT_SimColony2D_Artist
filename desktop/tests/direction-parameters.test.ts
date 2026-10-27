import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CONTROLS, DEFAULT_WEIGHTS, normalizeWeights } from "../src/shared/art";
import { CREATURE_CONTROLS, CREATURE_WEIGHTS, creatureBrief, normalizeCreatureWeights, resolveCreature } from "../src/shared/creatures";
import { CONTROL_SEMANTICS, CONTROL_STRENGTH_THRESHOLDS, controlDescription, controlStrength, controlStrengthOffset } from "../src/shared/control-semantics";
import { SCENE_DIRECTION_PARAMETERS, SHARED_DIRECTION_PARAMETERS } from "../src/shared/direction-parameters";
import { controlInstructions, controlSuggestionGuidance, directionParameterInstructions } from "../src/main/direction-parameters";
import { annotationPrompt, compose } from "../src/main/prompts";
import { composeCreature, creatureAnnotationPrompt } from "../src/main/creature-prompts";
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

test("optional scene controls and per-art creature controls restore legacy settings", () => {
  assert.equal(CONTROLS.length, 38);
  assert.equal(CREATURE_CONTROLS.length, 31);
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
  // Intentional snapshot change: numeric control lists were replaced by semantic directions.
  assert.equal(hash(compose(s, undefined, DEFAULT_WEIGHTS, "", [], [])), "913bb020409fdceb38165554d0a943bc26b87c31f1c9ec58fc160d9af7f7cf12");
  assert.equal(hash(compose(s, { targets: DEFAULT_WEIGHTS } as Revision, DEFAULT_WEIGHTS, "", [], [])), "c7e5d281c6a569341b6186ce326d048742798ea0a6d9f6bc55198a52b94cdd2a");
  // Creature defaults intentionally add absent-feature instructions on every request.
  for (const parent of [undefined, { targets: CREATURE_WEIGHTS } as Revision]) {
    const prompt = composeCreature(c, parent, CREATURE_WEIGHTS, "", [], [], []);
    assert.match(prompt, /PER-ART CREATURE FEATURES/);
    assert.match(prompt, /Nose = 0 \(none\): omit/);
    assert.match(prompt, /Waist position = 0 \(none\)/);
    assert.match(prompt, /Bottom roundness = 0 \(Current \/ inherit\)/);
    assert.doesNotMatch(prompt, /ART-DIRECTION CONTROL INTENT/);
  }
});

test("each signed parameter has independent direction, scope, inherited reset and parent change instructions", () => {
  for (const parameter of SCENE_DIRECTION_PARAMETERS) {
    const more = { ...DEFAULT_WEIGHTS, [parameter.key]: 12.5 };
    const positive = directionParameterInstructions("scenes", more, DEFAULT_WEIGHTS);
    assert.ok(positive.includes(parameter.more)); assert.ok(positive.includes(parameter.scope));
    assert.match(positive, /overrides conflicting guide wording only for its named property/);
    assert.match(positive, /Never override camera/);
    assert.match(positive, /increase relative to the Parent/);
    assert.doesNotMatch(positive, /12\.5|signed offset|weight units/);
    const negative = directionParameterInstructions("scenes", { ...DEFAULT_WEIGHTS, [parameter.key]: -14 }, more);
    assert.ok(negative.includes(parameter.less));
    assert.match(negative, /decrease relative to the Parent/);
    assert.doesNotMatch(negative, /-14|-26\.5|weight units/);
    assert.equal(directionParameterInstructions("scenes", more, more), "");
    const reset = directionParameterInstructions("scenes", DEFAULT_WEIGHTS, more);
    assert.match(reset, /withdraw this explicit adjustment and use Current \/ inherit/);
    assert.match(reset, /zero does not mean to undo or reverse an earlier image change/);
    for (const other of SCENE_DIRECTION_PARAMETERS.filter((p) => p.key !== parameter.key))
      assert.ok(!positive.includes(`- ${other.label}:`));
  }
});

test("absolute controls distinguish base style, parent change and the final baseline position", () => {
  const newScene = controlInstructions("scenes", { ...DEFAULT_WEIGHTS, shading: 15 });
  assert.match(newScene, /Shading depth: use a pronounced adjustment toward flatter color planes with shallower form shadows compared with the documented base style/);
  assert.doesNotMatch(newScene, /Shading depth:.*\b15\b|Target weight|weight units/);

  const defaultParent = { ...DEFAULT_WEIGHTS, shading: 40 };
  const flatter = controlInstructions("scenes", { ...DEFAULT_WEIGHTS, shading: 15 }, defaultParent);
  assert.match(flatter, /Shading depth: make a pronounced decrease relative to the Parent/);
  assert.match(flatter, /finish below the documented base-style level/);

  const lowParent = { ...DEFAULT_WEIGHTS, shading: 10 };
  const slightlyDeeper = controlInstructions("scenes", { ...DEFAULT_WEIGHTS, shading: 15 }, lowParent);
  assert.match(slightlyDeeper, /Shading depth: make a slight increase relative to the Parent/);
  assert.match(slightlyDeeper, /finish below the documented base-style level/);

  assert.equal(controlInstructions("scenes", lowParent, lowParent), "");
  const restored = controlInstructions("scenes", defaultParent, lowParent);
  assert.match(restored, /return to the documented base-style level/);
  assert.match(restored, /increase relative to the Parent/);
});

test("SVG coordinates three environment properties without rewriting sibling values", () => {
  const parent = { ...DEFAULT_WEIGHTS, texture: 48, gradient_colors: 32 };
  const selected = { ...parent, svg_style: 65 };
  const saved = structuredClone(selected);
  const svg = controlInstructions("scenes", selected, parent);
  assert.match(svg, /cleaner controlled contours, quieter fine surface marks and broader flatter matte color areas/);
  assert.match(svg, /No specific fine adjustment was submitted/);
  assert.match(svg, /Preserve unchanged properties except the contour treatment, surface marks and matte color-area simplification/);
  assert.doesNotMatch(svg, /preserve every unchanged control's visible treatment|Specifically submitted fine adjustments/);
  assert.deepEqual(selected, saved);
  const fresh = controlInstructions("scenes", { ...DEFAULT_WEIGHTS, svg_style: 65 });
  assert.match(fresh, /compared with the documented base style \(clean, crisp SVG-like contours/);
  const decrease = controlInstructions("scenes", { ...selected, svg_style: 20 }, selected);
  assert.match(decrease, /decrease relative to the Parent, toward more organic controlled contours, more selective material marks and smaller matte color areas/);
  assert.equal(controlInstructions("scenes", parent, parent), "");
  const fine = controlInstructions("scenes", { ...selected, texture: 55, ground_detail: 3 }, parent);
  assert.match(fine, /Specifically submitted fine adjustments \(Surface texture, Ground detail density\)/);
  assert.match(fine, /Ground-specific marks take precedence over general Surface texture on natural ground/);
  const inherit = controlInstructions("scenes", { ...selected, ground_detail: 0 }, { ...parent, ground_detail: 3 });
  assert.match(inherit, /Current \/ inherit withdraws this fine override/);
  assert.match(inherit, /No specific fine adjustment was submitted/);
  const scoped = controlInstructions("scenes", { ...selected, ground_detail: 3 }, parent, { keys: ["svg_style", "texture"] });
  assert.doesNotMatch(scoped, /Ground detail density:/);
  assert.match(scoped, /No specific fine adjustment was submitted/);
  assert.doesNotMatch(controlInstructions("creatures", { ...CREATURE_WEIGHTS, svg_style: 80, shading: 20 }), /environment materials|pronounced shared direction/);
});


test("creature SVG treatment coordinates drawing while submitted fine controls retain their scopes", () => {
  const parent = { ...CREATURE_WEIGHTS, texture: 48, line_cleanliness: 4 };
  const targets = { ...parent, svg_style: 65 };
  const original = structuredClone(targets);
  const svg = controlInstructions("creatures", targets, parent);
  assert.match(svg, /SVG drawing style: make a pronounced increase/);
  assert.match(svg, /creature materials/);
  assert.match(svg, /No specific fine adjustment was submitted/);
  assert.match(svg, /When increasing SVG drawing style, redraw existing shell scutes/);
  assert.match(svg, /Reduce mottling, fine grain, scratchy marks and painterly color variation/);
  assert.match(svg, /independent feature targets explicitly require a change/);
  assert.match(svg, /Preserve unchanged properties except the contour treatment/);
  assert.doesNotMatch(svg, /environment materials|Ground-specific/);
  assert.deepEqual(targets, original);
  const paired = controlInstructions("creatures", { ...targets, texture: 55, line_cleanliness: 8, matte_transitions: 3 }, parent);
  assert.match(paired, /Specifically submitted fine adjustments \(Surface texture, Line cleanliness, Matte color transitions\)/);
  const reset = controlInstructions("creatures", { ...targets, line_cleanliness: 0 }, parent);
  assert.match(reset, /Current \/ inherit withdraws this fine override/);
  assert.match(reset, /No specific fine adjustment was submitted/);
  assert.match(controlInstructions("creatures", { ...targets, svg_style: 20 }, targets), /decrease relative to the Parent/);
  const legacy: Record<string, number> = { ...parent }; delete legacy.svg_style;
  assert.equal(normalizeCreatureWeights(legacy).svg_style, CREATURE_WEIGHTS.svg_style);
  assert.equal(controlInstructions("creatures", CREATURE_WEIGHTS, legacy), controlInstructions("creatures", CREATURE_WEIGHTS, normalizeCreatureWeights(legacy)));
  assert.match(controlDescription("svg_style", "", "creatures"), /transparent PNG/);
});

test("creature SVG submission, deferral and carried controls compile into frozen requests", () => {
  const f = setup();
  try {
    const scene = f.store.createCreature({ kind: "pawn", species: "human" });
    const root = f.store.prepare(scene.id, "", { ...CREATURE_WEIGHTS, texture: 48 }, "", "legacy frozen request", []);
    const parent = f.store.importResult(root.id, png);
    delete parent.targets.svg_style;
    const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const input = { sceneId: scene.id, parentId: parent.id, targets: { ...normalizeCreatureWeights(parent.targets), svg_style: 65, texture: 55 }, note: "", annotationIds: [] };
    const both = studio.prepare({ ...input, controlChoices: { svg_style: "submit", texture: "submit" } });
    assert.match(both.prompt, /Specifically submitted fine adjustments \(Surface texture\)/);
    assert.match(both.prompt, /creature materials/);
    assert.match(both.prompt, /When increasing SVG drawing style, redraw existing shell scutes/);
    const deferred = studio.prepare({ ...input, controlChoices: { svg_style: "submit", texture: "defer" } });
    assert.equal(deferred.targets.texture, 48);
    assert.match(deferred.prompt, /No specific fine adjustment was submitted/);
    const svgDeferred = studio.prepare({ ...input, controlChoices: { svg_style: "defer", texture: "submit" } });
    assert.doesNotMatch(svgDeferred.prompt, /SVG treatment precedence|SVG drawing style: make/);
    const result = f.store.importResult(both.id, png);
    // Simulate a request saved before the improved shell instructions existed.
    const originalSvg = both.control_requests!.find((item) => item.control_key === "svg_style")!;
    originalSvg.instruction = originalSvg.comment = "- SVG drawing style: increase clean contours, quiet marks and flat fills.";
    const carried = studio.prepare({ ...input, parentId: result.id });
    assert.match(carried.prompt, /Specifically submitted fine adjustments \(Surface texture\)/);
    assert.match(carried.prompt, /Creature SVG material guidance for the carried direction:.*redraw existing shell scutes/);
    const frozen = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", both.id, "request.json"), "utf8"));
    assert.match(frozen.prompt_structure.user_content, /Specifically submitted fine adjustments \(Surface texture\)/);
  } finally { f.close(); }
});

test("submitted and deferred SVG fine-tuning freezes correctly against a legacy parent", () => {
  const f = setup();
  try {
    const scene = f.store.createScene({ title: "Workshop", brief: "A tree, rock and wooden chest.", tags: [], aspect: "1536x1024" });
    const root = f.store.prepare(scene.id, "", { ...DEFAULT_WEIGHTS, texture: 48 }, "", "legacy frozen request", []);
    const parent = f.store.importResult(root.id, png);
    delete parent.targets.svg_style;
    const original = fs.readFileSync(path.join(f.root, "jobs", root.id, "request.json"), "utf8");
    const guides = structuredClone(f.store.data.guides);
    const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const input = { sceneId: scene.id, parentId: parent.id, targets: { ...normalizeWeights(parent.targets), svg_style: 65, texture: 55 }, note: "", annotationIds: [] };
    const both = studio.prepare({ ...input, controlChoices: { svg_style: "submit", texture: "submit" } });
    assert.match(both.prompt, /Specifically submitted fine adjustments \(Surface texture\)/);
    assert.doesNotMatch(both.prompt, /No specific fine adjustment was submitted|preserve every unchanged control's visible treatment/);
    assert.equal(both.targets.texture, 55);
    const deferred = studio.prepare({ ...input, controlChoices: { svg_style: "submit", texture: "defer" } });
    assert.equal(deferred.targets.texture, 48);
    assert.match(deferred.prompt, /No specific fine adjustment was submitted/);
    assert.doesNotMatch(deferred.prompt, /Specifically submitted fine adjustments|Surface texture: make/);
    const svgDeferred = studio.prepare({ ...input, controlChoices: { svg_style: "defer", texture: "submit" } });
    assert.doesNotMatch(svgDeferred.prompt, /SVG treatment precedence|SVG drawing style: make/);
    const result = f.store.importResult(both.id, png);
    const carried = studio.prepare({ ...input, parentId: result.id });
    assert.match(carried.prompt, /CONTROL OUTCOMES STILL TO VERIFY/);
    assert.match(carried.prompt, /Specifically submitted fine adjustments \(Surface texture\)/);
    assert.doesNotMatch(carried.prompt, /No specific fine adjustment was submitted|preserve every unchanged control's visible treatment/);
    assert.deepEqual(f.store.data.guides, guides);
    assert.equal(fs.readFileSync(path.join(f.root, "jobs", root.id, "request.json"), "utf8"), original);
    const frozen = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", both.id, "request.json"), "utf8"));
    assert.match(frozen.prompt_structure.user_content, /Specifically submitted fine adjustments \(Surface texture\)/);
    assert.equal(frozen.control_intent.controls.find((control: any) => control.control_key === "texture").disposition, "submitted");
  } finally { f.close(); }
});

test("environment outline and shading defaults remain distinct from creature and lighting choices", () => {
  assert.match(controlDescription("outlines"), /standalone natural and built objects/);
  assert.match(controlDescription("outline_hierarchy"), /Trees, rocks and other standalone natural assets belong with built gameplay objects/);
  assert.match(controlDescription("shading"), /subtle matte stepped form shading under even ambient illumination/);
  assert.doesNotMatch(controlDescription("shading", "", "creatures"), /pronounced shared direction|top\/side planes/);
  const increased = { ...DEFAULT_WEIGHTS, lighting_directionality: 5 };
  assert.doesNotMatch(controlInstructions("scenes", increased), /Shared form-shading direction:|from Current/);
  const chosen = { ...increased, lighting_direction: 4 };
  assert.match(controlInstructions("scenes", chosen, increased), /Shared form-shading direction: from South-east/);
  assert.doesNotMatch(controlInstructions("scenes", chosen, DEFAULT_WEIGHTS, { keys: ["texture"] }), /Shared form-shading direction/);
});

test("workshop environment defaults and scoped refinements preserve parent content and frozen history", () => {
  const f = setup();
  try {
    const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const scene = f.store.createScene({ title: "Workshop banks and props", brief: "A riverbank, a natural rock wall, loose boulders, a door and a chest.", tags: [], aspect: "1536x1024" });
    const fresh = studio.prepare({ sceneId: scene.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.match(fresh.prompt, /banks restrained natural bends and irregular contours within the assigned occupied cells/);
    assert.match(fresh.prompt, /default to a continuous geological mass/);
    assert.match(fresh.prompt, /loose individual rocks distinct silhouettes/);
    assert.match(fresh.prompt, /default doors, chests, furniture and their frames to plain functional construction/i);
    assert.doesNotMatch(fresh.prompt, /with orthogonal runs, stepped banks|favor a formation of individual rocks over/);
    assert.equal(fresh.targets.ornament, 25);
    assert.equal(fresh.targets.natural_boundaries, 0);
    const frozenPath = path.join(f.root, "jobs", fresh.id, "request.json");
    const original = fs.readFileSync(frozenPath, "utf8");
    const parent = f.store.importResult(fresh.id, png);
    const guides = structuredClone(f.store.data.guides);
    const input = { sceneId: scene.id, parentId: parent.id, note: "", annotationIds: [] };
    for (const natural_boundaries of [-6, 6]) {
      const changed = studio.prepare({ ...input, targets: { ...DEFAULT_WEIGHTS, natural_boundaries }, controlChoices: { natural_boundaries: "submit" } });
      assert.match(changed.prompt, natural_boundaries > 0 ? /toward More clearly stepped cell boundaries/ : /toward More natural contours within occupied cells/);
      assert.match(changed.prompt, /changing squareness alone must not fuse separate rocks or split a continuous formation/);
      assert.match(changed.prompt, /takes precedence over generic contour-preservation wording/);
    }
    const ornateTargets = { ...DEFAULT_WEIGHTS, ornament: 35 };
    const ornate = studio.prepare({ ...input, targets: ornateTargets, controlChoices: { ornament: "submit" } });
    assert.match(ornate.prompt, /Decorative trim: make a clear increase relative to the Parent/);
    assert.match(ornate.prompt, /may override the plain default within this scope/);
    assert.match(ornate.prompt, /Preserve functional hinges, bolts, fasteners, plank divisions, joints/);
    assert.equal(ornate.targets.hardware, DEFAULT_WEIGHTS.hardware);
    assert.equal(ornate.targets.structure, DEFAULT_WEIGHTS.structure);
    assert.equal(ornate.targets.texture, DEFAULT_WEIGHTS.texture);
    const ornamentParent = { ...ornateTargets, natural_boundaries: 6 };
    const unrelated = controlInstructions("scenes", { ...ornamentParent, shading: 30 }, ornamentParent);
    assert.doesNotMatch(unrelated, /Decorative trim:|Natural-boundary squareness:/);
    assert.match(unrelated, /preserve every unchanged control's visible treatment/);
    assert.equal(controlInstructions("scenes", ornamentParent, ornamentParent), "");
    const inherit = directionParameterInstructions("scenes", ornateTargets, ornamentParent);
    assert.match(inherit, /withdraw this explicit adjustment and use Current \/ inherit/);
    assert.match(inherit, /zero does not mean to undo or reverse an earlier image change/);
    const trimLess = controlInstructions("scenes", DEFAULT_WEIGHTS, ornateTargets);
    assert.match(trimLess, /Decorative trim: make a clear decrease relative to the Parent/);
    assert.match(trimLess, /return to the documented base-style level \(plain functional doors/);
    const conversion = studio.prepare({ ...input, targets: DEFAULT_WEIGHTS, note: "Convert only the natural rock wall into one continuous formation within its footprint; preserve the loose rocks." });
    assert.match(conversion.prompt, /unless an explicit request targets their conversion/);
    assert.match(conversion.prompt, /Convert only the natural rock wall into one continuous formation/);
    assert.equal(fs.readFileSync(frozenPath, "utf8"), original);
    assert.deepEqual(f.store.data.guides, guides);
  } finally { f.close(); }
});

test("environment decoration and rock controls remain independent from creature semantics", () => {
  assert.match(controlDescription("ornament"), /Base: plain functional doors, chests, furniture/);
  assert.match(controlDescription("ornament", "", "creatures"), /Base: mostly plain materials with rare, restrained decoration/);
  assert.doesNotMatch(controlInstructions("creatures", { ...CREATURE_WEIGHTS, ornament: 35 }, CREATURE_WEIGHTS), /doors, chests|plain default|geological/);
  const facets = directionParameterInstructions("scenes", { ...DEFAULT_WEIGHTS, rock_facets: 5 });
  assert.match(facets, /subdivisions are facets, not extra rock objects/);
  assert.match(facets, /Keep silhouettes, snapped footprints and camera fixed/);
});

test("control semantics cover large legacy values, material precedence, and module scope", () => {
  for (const [key, , , fallback] of CONTROLS) {
    assert.ok(CONTROL_SEMANTICS[key] || fallback.includes("Current / inherit"), `${key} needs a semantic contract`);
    assert.match(controlDescription(key, fallback), /Base:|Current \/ inherit/);
    assert.match(controlDescription(key, fallback), /Less:|less:/i);
    assert.match(controlDescription(key, fallback), /More:|more:/i);
    assert.match(controlDescription(key, fallback), /Scope:|scope:/i);
  }
  const legacy = controlInstructions("scenes", { ...DEFAULT_WEIGHTS, texture: -125, structure: 730 });
  assert.match(legacy, /Surface texture: use a pronounced adjustment toward fewer, quieter surface marks/);
  assert.match(legacy, /Structural detail: use a pronounced adjustment toward more readable construction details/);
  assert.doesNotMatch(legacy, /-125|\b730\b|Target weight|signed offset/);

  const material = controlInstructions("scenes", { ...DEFAULT_WEIGHTS, texture: 24, ground_detail: 3 }, DEFAULT_WEIGHTS,
    { keys: ["texture", "ground_detail"] });
  assert.match(material, /Ground-specific detail takes precedence over general Surface texture on natural ground/);

  const creature = controlInstructions("creatures", { ...CREATURE_WEIGHTS, face: 38, contact_shadows: 9 });
  assert.match(creature, /Face detail:/);
  assert.doesNotMatch(creature, /Contact-shadow strength|Ground detail density/);
  assert.match(controlStrength("shading", 5), /slight/);
  assert.match(controlStrength("wear", 4), /clear/);
});

test("coarse shortcuts land on each control's provisional instruction-strength band", () => {
  for (const [key, thresholds] of Object.entries(CONTROL_STRENGTH_THRESHOLDS)) {
    const slight = controlStrengthOffset(key, "slight")!;
    const clear = controlStrengthOffset(key, "clear")!;
    const pronounced = controlStrengthOffset(key, "pronounced")!;
    assert.equal(slight, thresholds.slight);
    assert.equal(clear, thresholds.clear);
    assert.equal(controlStrength(key, slight), "slight", `${key} slight shortcut`);
    assert.equal(controlStrength(key, clear), "clear", `${key} clear shortcut`);
    assert.equal(controlStrength(key, pronounced), "pronounced", `${key} pronounced shortcut`);
  }
  assert.equal(controlStrengthOffset("eye_treatment", "slight"), undefined);
  assert.equal(controlStrengthOffset("nose", "slight"), undefined);
});

test("highlight prompts share semantic controls while returning saved numeric targets", () => {
  const annotation: any = { base_targets: { ...DEFAULT_WEIGHTS }, points: [], comment: "Make all buildings flatter", turns: [] };
  const scene = annotationPrompt(annotation, "Guide");
  assert.match(scene, /finite integer saved targets/);
  assert.match(scene, /absolute targets around their documented base-style treatment/);
  assert.match(scene, /signed offsets, and zero means Current \/ inherit/);
  assert.match(scene, /shading \(Shading depth\): absolute saved target/);
  assert.match(scene, /ground_detail \(Ground detail density\): signed offset/);
  assert.match(scene, /current saved targets/i);

  const creature = creatureAnnotationPrompt({ ...annotation, base_targets: { ...CREATURE_WEIGHTS } }, "Creature guide");
  assert.match(creature, /face \(Face detail\): absolute saved target/);
  assert.match(creature, /interior_lines \(Interior-line emphasis\): signed offset/);
  assert.doesNotMatch(creature, /ground_detail|contact_shadows/);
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
    for (const parameter of SCENE_DIRECTION_PARAMETERS) {
      const { key, label } = parameter;
      assert.equal(f.store.data.refinement_drafts.at(-1)!.targets[key], targets[key]);
      assert.equal(frozen.targets[key], targets[key]);
      const direction = targets[key] > 0 ? parameter.more : parameter.less;
      assert.ok(job.prompt.includes(`${label}:`));
      assert.ok(job.prompt.includes(direction));
      assert.ok(frozen.prompt_structure.user_content.includes(direction));
      assert.doesNotMatch(job.prompt, new RegExp(`${key}[^\\n]*(?:${targets[key]}|weight units)`));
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
    assert.match(job.prompt, /Interior-line emphasis: make a slight decrease relative to the Current \/ inherit treatment/);
    assert.match(job.prompt, /Accent-color amount: make a clear increase relative to the Current \/ inherit treatment/);
    assert.doesNotMatch(job.prompt, /Interior-line emphasis:.*-2|Accent-color amount:.*5/);
    assert.doesNotMatch(job.prompt, /Contact-shadow strength:|Ground tonal variation:|Water surface detail:/);
    const frozenInstructions = job.prompt_structure;
    f.store.saveGuide("A later creature guide must not change this request.", "creature");
    studio.runJob(jobId); await studio.pending;
    assert.equal(job.state, "imported");
    assert.deepEqual(requestInputs[0], requestInputs[1]);
    assert.ok(JSON.stringify(requestInputs[1][0]).includes("PROMPT AUTHORITY — VERSION 3"));
    assert.ok(JSON.stringify(requestInputs[1][1]).includes("ART-DIRECTION CONTROL INTENT"));
    assert.ok(!JSON.stringify(requestInputs[1][0]).includes("ART-DIRECTION CONTROL INTENT"));
    assert.deepEqual(job.prompt_structure, frozenInstructions);
  } finally { f.close(); }
});
