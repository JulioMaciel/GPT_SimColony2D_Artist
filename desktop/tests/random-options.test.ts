import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defaultRandomOptions, loadRandomOptions, pickOption, pickSceneOption, resolveRandomCreature, validateRandomOptions, type RandomOption } from "../src/shared/random-options";
import { creatureBrief, creatureName } from "../src/shared/creatures";
import { LibraryStore, pngHeader } from "../src/main/library";
import type { Library } from "../src/shared/types";

const row = (id: string, weight = 1): RandomOption => ({ id, name: id, description: `${id} description`, enabled: true, weight });
const empty = { scenes: [], revisions: [] } as Pick<Library, "scenes" | "revisions">;
test("randomizer defaults preserve the catalog and produce independent editable copies", () => {
  const a = defaultRandomOptions(), b = loadRandomOptions(undefined);
  assert.equal(a.scenes.options.length, 40);
  assert.equal(a.creatures.pawn.length + a.creatures.wild.length + a.creatures.monster.length, 70);
  assert.deepEqual(validateRandomOptions(a), a);
  a.creatures.pawn[0].name = "Edited";
  assert.equal(b.creatures.pawn[0].name, "Human");
});
test("weighted selection excludes disabled choices and honors exact relative frequencies", () => {
  const rows = [row("a"), row("b", 3), { ...row("excluded", 100), enabled: false }];
  const counts = { a: 0, b: 0 };
  for (let i = 0; i < 4000; i++) counts[pickOption(rows, () => (i + 0.5) / 4000).id as keyof typeof counts]++;
  assert.deepEqual(counts, { a: 1000, b: 3000 });
  assert.equal(pickOption(rows, () => 0).id, "a");
  assert.equal(pickOption(rows, () => 1).id, "b");
  assert.throws(() => pickOption(rows.map((item) => ({ ...item, enabled: false }))), /Enable/);
});
test("scene balance combines frequency with saved drawing history and survives renaming", () => {
  const settings = { ...defaultRandomOptions().scenes, options: [row("a", 2), row("b")] };
  const history = { scenes: [{ id: "drawn", biome: "old name", random_setting_id: "a" }], revisions: [{ scene_id: "drawn" }] } as Pick<Library, "scenes" | "revisions">;
  assert.equal(pickSceneOption(history, settings, () => .49).id, "a");
  assert.equal(pickSceneOption(history, settings, () => .51).id, "b");
  assert.equal(pickSceneOption(history, { ...settings, selection: "weighted" }, () => .51).id, "a");
  assert.equal(pickSceneOption(empty, settings, () => .51).id, "a");
});
test("invalid and empty pools fail validation before settings are saved", () => {
  for (const weight of [0, -1, 1.5, 101, NaN]) {
    const options = defaultRandomOptions(); options.scenes.options[0].weight = weight;
    assert.throws(() => validateRandomOptions(options), /frequency/);
  }
  const options = defaultRandomOptions();
  options.scenes.options[0].name = " "; assert.throws(() => validateRandomOptions(options), /name/);
  options.scenes.options[0].name = options.scenes.options[1].name; assert.throws(() => validateRandomOptions(options), /unique/);
  options.scenes.options = [row("one")]; options.scenes.options[0].enabled = false; assert.throws(() => validateRandomOptions(options), /Enable/);
  options.scenes.options[0].enabled = true;
  options.creatures.pawn.forEach((item) => item.enabled = false); assert.throws(() => validateRandomOptions(options), /Humanoid pawn/);
  options.creatures.families[0].enabled = false; assert.doesNotThrow(() => validateRandomOptions(options));
  options.creatures.genders = [row("unknown")]; assert.throws(() => validateRandomOptions(options), /unsupported/);
});
test("custom creature identities and descriptions resolve while explicit choices stay fixed", () => {
  const settings = defaultRandomOptions().creatures;
  settings.pawn = [row("custom-race")]; settings.professions = [row("custom-job")];
  settings.families.forEach((item) => item.enabled = item.id === "pawn");
  settings.genders[0].enabled = false;
  const design = resolveRandomCreature({}, settings, () => 0);
  assert.equal(design.species, "custom-race"); assert.equal(design.gender, "female"); assert.equal(design.profession, "custom-job");
  assert.equal(creatureName(design), "custom-race");
  assert.match(creatureBrief(design), /custom-race description/); assert.match(creatureBrief(design), /custom-job description/);
  const fixed = resolveRandomCreature({ kind: "wild", species: "wolf", gender: "male" }, settings, () => 1);
  assert.equal(fixed.kind, "wild"); assert.equal(fixed.species, "wolf"); assert.equal(fixed.gender, "male"); assert.equal(fixed.profession, "");
  assert.throws(() => resolveRandomCreature({ kind: "monster", profession: "custom-job" }, settings), /Only humanoid/);
});
test("custom scenes and creatures retain frozen identity through pool removal and library restart", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-random-options-"));
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  let store = new LibraryStore(root, path.resolve("resources"), codec);
  try {
    const options = defaultRandomOptions();
    options.scenes.options = [{ ...row("custom-scene"), name: "Copper Orchard", description: "An orchard of copper-leaved trees and slate paths.", inspiration: "My world" }];
    const scene = store.createScene({ random: true, settingId: "custom-scene", title: "", brief: "A dry fountain.", tags: [], aspect: "1024x1024" }, options);
    assert.equal(scene.biome, "Copper Orchard"); assert.equal(scene.random_setting_id, "custom-scene");
    assert.match(scene.brief, /copper-leaved trees/); assert.match(scene.brief, /A dry fountain/);
    assert.ok(scene.tags.includes("inspired-by-my-world"));
    assert.throws(() => store.createScene({ random: true, settingId: "removed", title: "", brief: "", tags: [], aspect: "1536x1024" }, options), /unavailable/);
    options.creatures.pawn = [{ ...row("mothfolk"), name: "Mothfolk", description: "Soft antennae and a rounded moth head." }];
    options.creatures.professions = [{ ...row("weaver"), name: "Weaver", description: "A broad linen collar." }];
    const creature = store.createCreature({ kind: "pawn", species: "mothfolk", profession: "weaver", gender: "female", notes: "Ochre cloth." }, options);
    assert.match(creature.title, /Mothfolk weaver/); assert.match(creature.brief, /Soft antennae/); assert.match(creature.brief, /broad linen collar/);
    options.creatures.pawn = [];
    store.close(); store = new LibraryStore(root, path.resolve("resources"), codec);
    const restored = store.scene(creature.id);
    assert.equal(creatureName(restored.creature!), "Mothfolk");
    assert.equal(restored.brief, creature.brief); assert.equal(creatureBrief(restored.creature!), creatureBrief(creature.creature!));
    assert.equal(store.scene(scene.id).brief, scene.brief);
  } finally { store.close(); fs.rmSync(root, { recursive: true, force: true }); }
});
