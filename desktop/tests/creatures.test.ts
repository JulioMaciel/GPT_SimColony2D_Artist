import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CREATURE_CONTROLS, CREATURE_WEIGHTS, EQUIPMENT_SHEET_FORMAT, EQUIPMENT_SLOTS, MONSTERS, MONSTER_CONCEPT_SAMPLES, PAWN_RACES, WILD_CREATURES, creatureBrief, creatureSheetLayout, resolveCreature } from "../src/shared/creatures";
import { LibraryStore, pngHeader, hash, migrate } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { OpenAIProvider, type Provider, type ProviderResult } from "../src/main/provider";
import { preferenceReviewResponse } from "./preference-review-fixture";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-creatures-"));
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  return { root, codec, store, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}
const response = (text = "", image?: Buffer): ProviderResult => ({ responseId: "test", text, image, usage: {}, imageUsage: {}, revisedPrompt: "" });

test("all 70 creature choices resolve as adults and reject incompatible family/profession combinations", () => {
  assert.equal(PAWN_RACES.length, 10); assert.equal(WILD_CREATURES.length, 40);
  assert.equal(MONSTERS.length, 20);
  assert.equal(new Set([...PAWN_RACES, ...WILD_CREATURES, ...MONSTERS].map(([key]) => key)).size, 70);
  for (const [kind, roster] of [["pawn", PAWN_RACES], ["wild", WILD_CREATURES], ["monster", MONSTERS]] as const)
    for (const [species] of roster) for (const gender of ["male", "female"] as const) {
      const design = resolveCreature({ kind, species, gender }, () => 0);
      assert.equal(design.age, "adult"); assert.equal(design.gender, gender);
      assert.equal(design.profession, kind === "pawn" ? "guard" : "");
      if (kind === "monster") {
        assert.match(creatureBrief(design), /Monster archetype/);
        assert.doesNotMatch(creatureBrief(design), /Unclothed wild creature|Profession:/);
      }
    }
  assert.throws(() => resolveCreature({ kind: "pawn", species: "wolf" }));
  assert.throws(() => resolveCreature({ kind: "wild", profession: "farmer" }));
  assert.throws(() => resolveCreature({ kind: "pawn", profession: "invalid" }));
  assert.throws(() => resolveCreature({ kind: "monster", species: "human" }));
  assert.throws(() => resolveCreature({ kind: "wild", species: "lich" }));
  assert.throws(() => resolveCreature({ kind: "monster", profession: "knight" }));
  assert.equal(resolveCreature({}, () => 0).kind, "pawn");
  assert.equal(resolveCreature({}, () => 0.5).kind, "wild");
  assert.equal(resolveCreature({}, () => 0.999).kind, "monster");
  for (const sample of MONSTER_CONCEPT_SAMPLES) {
    assert.ok(fs.existsSync(path.join("resources/references/monsters", sample.file)));
    assert.ok(sample.species.every((species) => MONSTERS.some(([key]) => key === species)));
  }
});

test("monsters share creature guides and controls, freeze concept samples and retain their identity through variants and restart", async () => {
  const f = setup();
  const requests: { input: unknown[]; options: any }[] = [];
  const provider: Provider = { async request(input, settings) { requests.push({ input, options: settings }); return response("", png); } };
  try {
    const monster = f.store.createCreature({ kind: "monster", species: "lich", gender: "female", notes: "One bronze skull clasp, no crown." });
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: monster.id, parentId: "", targets: { ...CREATURE_WEIGHTS, layering: 44, density: 99 }, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId), original = f.store.revision(job.result_revision_id);
    assert.equal(job.state, "imported");
    assert.equal(job.prompt_structure?.version, 3);
    assert.equal((requests[0].input[0] as any).role, "developer");
    assert.equal((requests[0].input[0] as any).content[0].text, job.prompt_structure!.developer_policy);
    assert.equal((requests[0].input[1] as any).content[0].text, job.prompt_structure!.user_content);
    assert.equal(monster.module, "creatures"); assert.ok(monster.tags.includes("monster"));
    assert.equal(monster.creature?.profession, "");
    assert.deepEqual(job.guide_ids, [f.store.guide("creature")!.id]);
    assert.equal(job.targets.layering, 44); assert.equal(job.targets.density, undefined);
    assert.equal(original.creature?.kind, "monster");
    assert.equal(requests[0].options.transparent, true);
    assert.match(job.prompt, /MONSTER ART DIRECTION/);
    assert.match(job.prompt, /not a target style or required ornament density/);
    assert.match(job.prompt, /One bronze skull clasp, no crown/);
    assert.match(job.prompt, /NORTH back \| EAST right-facing \| SOUTH front/);
    assert.doesNotMatch(job.prompt, /OUTFITTED CREATURE:|Unclothed wild creature|Environment only: no characters/);
    const concept = job.references.filter((ref) => ref.role.startsWith("Monster concept sample"));
    assert.equal(concept.length, 1);
    assert.equal(concept[0].source_image_path, path.resolve("resources/references/monsters/monster-lich-demons.png"));
    assert.notEqual(concept[0].image_path, concept[0].source_image_path);
    assert.equal(hash(f.store.image(concept[0].image_path)), concept[0].sha256);
    f.store.decide(original.id, "accepted");
    const refinement = studio.prepare({ sceneId: monster.id, parentId: original.id, targets: CREATURE_WEIGHTS, note: "Plainer collar", annotationIds: [] });
    assert.ok(refinement.references.some((r) => r.role === "Parent image"));
    assert.ok(!refinement.references.some((r) => r.role.startsWith("Monster concept sample")));
    const variants = [f.store.deriveCreature(original.id, "body"), f.store.deriveCreature(original.id, "equipment"), f.store.deriveCreature(original.id, "opposite")];
    for (const variant of variants) {
      const request = studio.prepare({ sceneId: variant.id, parentId: "", targets: CREATURE_WEIGHTS, note: "", annotationIds: [] });
      assert.equal(variant.creature?.kind, "monster");
      assert.equal(variant.creature?.species, "lich");
      assert.equal(variant.creature?.source_revision_id, original.id);
      assert.ok(request.references[0].role.startsWith("Source creature"));
      assert.ok(!request.references.some((r) => r.role.startsWith("Monster concept sample")));
      assert.match(request.prompt, /structured asset request overrides the archetype's original clothing/);
    }
    assert.equal(variants[0].creature?.asset, "body");
    assert.equal(variants[1].creature?.equipment, "all");
    assert.equal(variants[2].creature?.gender, "male");
    assert.equal(monster.creature?.gender, "female"); assert.equal(monster.accepted_revision_id, original.id);
    const file = f.store.exportRevision(original.id, path.join(f.root, "lich.png"));
    const metadata = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
    assert.equal(metadata.creature.kind, "monster");
    assert.deepEqual(metadata.sheet_layout.directions, ["north", "east", "south"]);
    const natural = f.store.createCreature({ kind: "monster", species: "troll" });
    const naturalJob = studio.prepare({ sceneId: natural.id, parentId: "", targets: CREATURE_WEIGHTS, note: "", annotationIds: [] });
    assert.match(naturalJob.prompt, /never turn a naturally unclothed monster into a dressed humanoid/);
    const oldPawn = f.store.createCreature({ kind: "pawn", species: "human" });
    assert.equal(f.store.monsterConceptReferences(oldPawn.id).length, 0);
    const damaged = structuredClone(f.store.data);
    damaged.scenes.find((s) => s.id === monster.id)!.creature!.profession = "knight";
    assert.throws(() => migrate(damaged));
    f.store.close();
    const reopened = new LibraryStore(f.root, path.resolve("resources"), f.codec);
    try {
      assert.equal(reopened.scene(monster.id).creature?.kind, "monster");
      assert.equal(reopened.scene(monster.id).accepted_revision_id, original.id);
      assert.equal(reopened.scene(oldPawn.id).creature?.kind, "pawn");
      for (const variant of variants) assert.equal(reopened.scene(variant.id).creature?.source_revision_id, original.id);
    } finally { reopened.close(); }
  } finally { f.close(); }
});

test("creature requests freeze their own rules and weights without environment guides or unrelated references", async () => {
  const f = setup();
  const calls: { input: unknown[]; options: any }[] = [];
  const provider: Provider = { async request(input, options) { calls.push({ input, options }); return response("", png); } };
  try {
    const c = f.store.createCreature({ kind: "pawn", species: "dwarf", gender: "female", profession: "blacksmith", notes: "Copper-red hair" });
    assert.equal(c.aspect, "768x512"); assert.equal(c.biome, undefined);
    const unrelated = path.join(f.root, "layout.png"); fs.writeFileSync(unrelated, png);
    f.store.addReference("", unrelated, "Environment layout");
    f.store.saveGuide("ENVIRONMENT ONLY TEST RULE", "environment");
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: c.id, parentId: "", targets: { ...CREATURE_WEIGHTS, face: 38, outline_hierarchy: 30 }, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId), rev = f.store.revision(job.result_revision_id);
    assert.match(job.prompt, /NO arms, hands, fingers, legs, feet or paws/);
    assert.match(job.prompt, /NORTH \(back, facing away\), EAST \(right-facing profile\), SOUTH/);
    assert.match(job.prompt, /Copper-red hair/);
    assert.doesNotMatch(job.prompt, /Environment only: no characters|ENVIRONMENT ONLY TEST RULE|Prop density|Tile patterns|OUTLINE HIERARCHY|Outline hierarchy/);
    assert.deepEqual(job.guide_ids, [f.store.guide("creature")!.id]);
    assert.equal(job.targets.face, 38); assert.equal(job.targets.density, undefined);
    assert.equal(job.targets.outline_hierarchy, undefined);
    assert.match(job.prompt, /Face detail: use a slight adjustment toward clearer brows, muzzle and readable expression details/);
    assert.doesNotMatch(job.prompt, /Face detail:.*\b38\b/);
    assert.ok(job.references.some((r) => /Master/.test(r.role)));
    assert.ok(!job.references.some((r) => r.role === "Environment layout"));
    assert.equal(calls[0].options.transparent, true);
    assert.equal(rev.creature?.species, "dwarf");
    f.store.saveDraft(c.id, rev.id, { ...CREATURE_WEIGHTS, face: 39 }, "A plainer apron", []);
    assert.equal(f.store.data.refinement_drafts[0].targets.face, 39);
    const refinement = studio.prepare({ sceneId: c.id, parentId: rev.id, targets: { ...CREATURE_WEIGHTS, face: 39 }, note: "", annotationIds: [] });
    assert.match(refinement.prompt, /Face detail: make a slight increase relative to the Parent/);
    assert.doesNotMatch(refinement.prompt, /Face detail:.*\b39\b|parent weight 38/);
    assert.equal(migrate(f.store.data).scenes.find((s) => s.id === c.id)?.creature?.age, "adult");
  } finally { f.close(); }
});

test("body, complete clothing sheet and gender variants preserve their source version and independent histories", async () => {
  const f = setup();
  const provider: Provider = { async request() { return response("", png); } };
  try {
    const source = f.store.createCreature({ kind: "pawn", species: "human", profession: "ranger", gender: "male" });
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const first = studio.generate({ sceneId: source.id, parentId: "", targets: CREATURE_WEIGHTS, note: "", annotationIds: [] }); await studio.pending;
    const original = f.store.revision(f.store.find("jobs", first).result_revision_id);
    f.store.decide(original.id, "accepted");
    const body = f.store.deriveCreature(original.id, "body");
    const female = f.store.deriveCreature(original.id, "opposite");
    const clothing = f.store.deriveCreature(original.id, "equipment");
    assert.equal(body.creature?.asset, "body"); assert.equal(female.creature?.gender, "female");
    assert.equal(source.creature?.gender, "male"); assert.equal(source.accepted_revision_id, original.id);
    assert.equal(clothing.creature?.equipment, "all");
    assert.equal(clothing.aspect, EQUIPMENT_SHEET_FORMAT);
    assert.match(clothing.title, /All clothing/);
    for (const variant of [body, female, clothing]) {
      const job = studio.prepare({ sceneId: variant.id, parentId: "", targets: CREATURE_WEIGHTS, note: "", annotationIds: [] });
      assert.equal(variant.creature?.source_revision_id, original.id);
      assert.equal(job.parent_id, ""); assert.notEqual(variant.id, source.id);
      const ref = job.references.find((r) => r.role.startsWith("Source creature"))!;
      assert.equal(job.references[0].id, ref.id);
      assert.match(job.prompt, /SOURCE EDIT STARTING CANVAS/);
      assert.equal(hash(f.store.image(ref.image_path)), original.sha256);
      if (variant === body) assert.match(job.prompt, /smooth sexless mannequin/);
      if (variant === clothing) {
        assert.match(job.prompt, /exactly ONE PNG containing ALL five clothing categories/);
        assert.match(job.prompt, /three columns and five rows \(15 equal cells\) in one image/);
        assert.match(job.prompt, /do not invent garments or collapse empty rows/);
        assert.match(job.prompt_structure!.developer_policy, /COMPLETE CLOTHING SHEET EXCEPTION/);
        for (const [, name] of EQUIPMENT_SLOTS) assert.ok(job.prompt.includes(name));
        assert.doesNotMatch(job.prompt, /Each item is its own sheet|only this single existing garment/);
      }
    }
    const equipmentJob = f.store.data.jobs.find((j) => j.scene_id === clothing.id)!;
    const item = f.store.importResult(equipmentJob.id, png);
    assert.throws(() => f.store.deriveCreature(item.id, "body"));
    const wild = f.store.createCreature({ kind: "wild", species: "wolf" });
    const wildImage = f.store.importResult(studio.prepare({ sceneId: wild.id, parentId: "", targets: CREATURE_WEIGHTS, note: "", annotationIds: [] }).id, png);
    assert.throws(() => f.store.deriveCreature(wildImage.id, "body"));
    const exported = f.store.exportRevision(item.id, path.join(f.root, "clothing.png"));
    const metadata = JSON.parse(fs.readFileSync(exported + ".json", "utf8"));
    assert.equal(metadata.creature.asset, "equipment");
    assert.equal(metadata.creature.equipment, "all");
    assert.deepEqual(metadata.sheet_layout.directions, ["north", "east", "south"]);
    assert.equal(metadata.sheet_layout.cells.length, 15);
    assert.deepEqual(metadata.sheet_layout.equipment_rows, EQUIPMENT_SLOTS.map(([key]) => key));
    const reopenedData = migrate(f.store.data);
    assert.equal(reopenedData.scenes.find((s) => s.id === body.id)?.creature?.source_revision_id, original.id);
    assert.equal(reopenedData.scenes.find((s) => s.id === clothing.id)?.creature?.equipment, "all");
    // Existing individual clothing assets keep their original layout and identity.
    const legacyData = structuredClone(f.store.data);
    legacyData.scenes.find((s) => s.id === clothing.id)!.creature!.equipment = "cloak";
    const legacy = migrate(legacyData).scenes.find((s) => s.id === clothing.id)!;
    assert.equal(legacy.creature!.equipment, "cloak");
    assert.equal(creatureSheetLayout(legacy.creature!, 768, 512).cells.length, 3);
    assert.deepEqual(creatureSheetLayout(clothing.creature!, 960, 1440).cells.at(-1), {
      direction: "south", equipment: "belt", x: 640, y: 1152, width: 320, height: 288,
    });
  } finally { f.close(); }
});

test("creature reference discussions and saved preferences never alter the scene guide", async () => {
  const f = setup();
  const calls: string[] = [];
  const provider: Provider = { async request(input) {
    const prompt = JSON.stringify(input); calls.push(prompt);
    return response(JSON.stringify(prompt.includes("REVIEW REUSABLE GUIDE PREFERENCE")
      ? preferenceReviewResponse(input, { decision: "add", reason: "Explicit creature reference preference." })
      : { message: "A clear fur silhouette.", instruction_proposals: "- Use broad fur masses on furry creatures.", quick_replies: [] }));
  } };
  try {
    const original = f.store.guide()!.id;
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const session = studio.createLearning(png, "Creature example", "creatures");
    studio.discussReference(session, "Use broad fur masses on furry creatures."); await studio.pending;
    assert.match(calls[0], /CREATURE MODULE/);
    assert.doesNotMatch(calls[0], /Environment only: no characters/);
    studio.applyLearning(session); await studio.pending;
    assert.match(f.store.guide("creature")!.text, /broad fur masses/);
    assert.equal(f.store.guide()!.id, original);
    f.store.close();
    const reopened = new LibraryStore(f.root, path.resolve("resources"), f.codec);
    try { assert.equal(reopened.find("learn_sessions", session).module, "creatures"); assert.match(reopened.guide("creature")!.text, /broad fur masses/); }
    finally { reopened.close(); }
  } finally { f.close(); }
});

test("creature highlight review and automatic refinement retain creature rules, controls and guide scope", async () => {
  const f = setup();
  let images = 0;
  const prompts: string[] = [];
  const provider: Provider = { async request(input, options) {
    const text = JSON.stringify(input); prompts.push(text);
    if (options.image) { images++; return response("", png); }
    if (text.includes("Interpret the user's image edit")) return response(JSON.stringify({ status: "ready", instruction: "Simplify all three muzzles.", global_rule: "", slider_targets: { face: 28 } }));
    const annotation = f.store.data.annotations[0];
    return response(JSON.stringify({ corrections: [{ annotation_id: annotation.id, status: images < 3 ? "unmet" : "satisfied", evidence: "Compared muzzles across three views.", repair_instruction: images < 3 ? "Simplify all muzzles." : "", visible_change: "changed",
      progress: { version: 1, outcome: images < 3 ? "improved" : "unchanged", evidence: images < 3 ? "Muzzle forms moved toward the requested simplification across the views." : "The requested muzzle simplification is complete." },
      features: [], remaining_regions: images < 3 ? [{ x: .1, y: .1, width: .2, height: .2 }] : [] }] }));
  } };
  try {
    const c = f.store.createCreature({ kind: "wild", species: "bear", gender: "female" });
    const studio = new Studio(f.store, provider, () => {}, () => {});
    studio.generate({ sceneId: c.id, parentId: "", targets: CREATURE_WEIGHTS, note: "", annotationIds: [] }); await studio.pending;
    const original = f.store.data.revisions.at(-1)!;
    const a = f.store.createAnnotation(c.id, original.id, [{ x: .1, y: .1 }, { x: .3, y: .3 }, { x: .1, y: .3 }], "Simplify all three muzzles", png, CREATURE_WEIGHTS);
    studio.analyzeAnnotation(a.id); await studio.pending;
    assert.equal(a.slider_targets.face, 28);
    studio.generate({ sceneId: c.id, parentId: original.id, targets: CREATURE_WEIGHTS, note: "Simpler muzzles", annotationIds: [] }); await studio.pending;
    assert.equal(images, 3);
    const jobs = f.store.data.jobs;
    assert.equal(jobs.at(-1)!.generation_strategy, "redraw");
    assert.equal(jobs.at(-1)!.correction_review?.status, "passed");
    assert.ok(prompts.every((p) => !p.includes("Environment only: no characters")));
    assert.ok(prompts.some((p) => p.includes("CHECK HIGHLIGHTED CORRECTIONS — CREATURE SHEET")));
  } finally { f.close(); }
});

test("transparent creature output is requested explicitly while ordinary scene requests keep their existing options", async (context) => {
  let payload: any;
  context.mock.method(globalThis, "fetch", async (_url: unknown, options: any) => {
    payload = JSON.parse(options.body);
    return new Response(JSON.stringify({ id: "mock", output: [{ type: "image_generation_call", result: png.toString("base64") }] }), { status: 200 });
  });
  const provider = new OpenAIProvider(() => "test");
  await provider.request([], { image: true, transparent: true, aspect: "768x512", signal: new AbortController().signal });
  assert.equal(payload.tools[0].background, "transparent");
  assert.equal(payload.tools[0].size, "1536x1024");
  await provider.request([], { image: true, signal: new AbortController().signal });
  assert.equal(payload.tools[0].background, undefined);
});
