import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, hash, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { seamlessTerrainPixels, terrainRect, TERRAIN_INSTRUCTIONS } from "../src/main/terrain";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import type { Provider, ProviderResult } from "../src/main/provider";

// Header-only test images exercise storage/workflow; real PNG decoding is covered by terrain-smoke.
const image = (width = 1024, height = 1024) => {
  const bytes = Buffer.alloc(24); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.writeUInt32BE(width, 16); bytes.writeUInt32BE(height, 20); return bytes;
};
const points = [{ x: .2, y: .3 }, { x: .6, y: .3 }, { x: .6, y: .7 }, { x: .2, y: .7 }];
const result = (bytes = image()): ProviderResult => ({ responseId: "terrain-test", text: "", image: bytes, usage: { input_tokens: 10 }, imageUsage: {}, revisedPrompt: "ground" });
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-terrain-"));
  const codec: ImageCodec = { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }), crop: (bytes) => bytes, terrain: (bytes) => bytes };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  const source = store.createScene({ title: "Meadow", brief: "Grass by an abbey", tags: ["grass"], aspect: "1536x1024" });
  const original = store.importResult(store.prepare(source.id, "", DEFAULT_WEIGHTS, "", "source", []).id, image(1536, 1024));
  return { root, codec, store, source, original, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

test("terrain edge processing matches all opposing pixels and corners, preserves the center and produces opaque output", () => {
  const pixels = Buffer.alloc(1024 * 1024 * 4);
  for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
    const offset = (y * 1024 + x) * 4; pixels[offset] = (x * 13 + y * 7) % 256;
    pixels[offset + 1] = x % 256; pixels[offset + 2] = y % 256; pixels[offset + 3] = 255;
  }
  const original = Buffer.from(pixels), processed = seamlessTerrainPixels(pixels, 1024, 1024);
  assert.deepEqual(pixels, original);
  for (let at = 0; at < 1024; at++) {
    assert.deepEqual(processed.subarray(at * 4096, at * 4096 + 4), processed.subarray(at * 4096 + 4092, at * 4096 + 4096));
    assert.deepEqual(processed.subarray(at * 4, at * 4 + 4), processed.subarray(1023 * 4096 + at * 4, 1023 * 4096 + at * 4 + 4));
  }
  for (let y = 32; y < 992; y++) assert.deepEqual(processed.subarray(y * 4096 + 128, y * 4096 + 3968), pixels.subarray(y * 4096 + 128, y * 4096 + 3968));
  assert.equal(processed.every((value, index) => index % 4 !== 3 || value === 255), true);
  assert.throws(() => seamlessTerrainPixels(pixels, 512, 1024), /1024/);
});

test("terrain selection validates polygons, bounds, source hash, module and locator size before creating an asset", () => {
  const f = setup();
  try {
    assert.deepEqual(terrainRect(points, 100, 100), { x: 20, y: 30, width: 40, height: 40 });
    assert.throws(() => terrainRect([{ x: NaN, y: 0 }, ...points], 100, 100));
    assert.throws(() => terrainRect([{ x: -1, y: 0 }, ...points], 100, 100));
    assert.throws(() => terrainRect(points.slice(0, 2), 100, 100));
    assert.throws(() => terrainRect([{ x: .1, y: .1 }, { x: .2, y: .2 }, { x: .3, y: .3 }], 100, 100));
    assert.throws(() => f.store.deriveTerrain(f.original.id, points, image(1024, 1024), ""), /locator/);
    const creature = f.store.createCreature({ species: "human", kind: "pawn" });
    const version = f.store.importResult(f.store.prepare(creature.id, "", {}, "", "creature", []).id, image());
    assert.throws(() => f.store.deriveTerrain(version.id, points, image(), ""), /Scenes/);
    fs.writeFileSync(f.original.image_path, image(1000, 1024));
    assert.throws(() => f.store.deriveTerrain(f.original.id, points, image(1536, 1024), ""), /changed/);
    assert.equal(f.store.data.scenes.filter((scene) => scene.terrain).length, 0);
  } finally { f.close(); }
});

test("terrain generation, refinement, immutable export and restart retain the selected source without changing scene history", async () => {
  const f = setup(), calls: { input: unknown[]; options: any }[] = [];
  const provider: Provider = { async request(input, options) { calls.push({ input, options }); return result(); } };
  try {
    const terrain = f.store.deriveTerrain(f.original.id, points, image(1536, 1024), "Dark grass only");
    assert.equal(terrain.aspect, "1024x1024"); assert.equal(terrain.module, "scenes");
    assert.equal(terrain.terrain!.source_revision_id, f.original.id);
    assert.equal(terrain.terrain!.source_sha256, f.original.sha256);
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: terrain.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId), revision = f.store.revision(job.result_revision_id);
    assert.equal(job.state, "imported"); assert.equal(revision.width, 1024); assert.equal(revision.height, 1024);
    assert.equal(job.annotation_snapshots?.length, 0); assert.equal(f.store.data.annotations.length, 0);
    assert.equal(job.prompt_structure?.version, 3);
    assert.equal((calls[0].input[0] as any).role, "developer");
    assert.equal((calls[0].input[0] as any).content[0].text, job.prompt_structure!.developer_policy);
    assert.equal((calls[0].input[1] as any).content[0].text, job.prompt_structure!.user_content);
    assert.equal(job.generation_instructions, TERRAIN_INSTRUCTIONS);
    assert.match(job.prompt, /Dark grass only/); assert.match(job.prompt, /BOTH axes/);
    assert.doesNotMatch(job.prompt, /SCENE BRIEF|Prop density:|Structural detail:/);
    assert.equal(calls[0].options.aspect, "1024x1024"); assert.equal(calls[0].options.edit, false); assert.equal(calls[0].options.transparent, false);
    assert.ok(job.references.some((ref) => ref.role.includes("clean close-up")));
    assert.ok(job.references.every((ref) => ref.image_path.includes(job.id)));
    assert.ok(job.references.every((ref) => hash(f.store.image(ref.image_path)) === ref.sha256));
    assert.equal(f.store.data.revisions.filter((r) => r.scene_id === f.source.id).length, 1);
    assert.equal(hash(f.store.image(f.original.image_path)), f.original.sha256);
    const refinement = studio.generate({ sceneId: terrain.id, parentId: revision.id, targets: { ...DEFAULT_WEIGHTS, texture: 23 }, note: "Finer grass", annotationIds: [] });
    await studio.pending;
    assert.equal(calls[1].options.edit, true);
    assert.match(f.store.find("jobs", refinement).prompt, /Finer grass/);
    assert.match(f.store.find("jobs", refinement).prompt, /Surface texture: make a slight increase relative to the Parent/);
    assert.doesNotMatch(f.store.find("jobs", refinement).prompt, /Surface texture:.*\b23\b/);
    assert.equal(f.store.revision(f.store.find("jobs", refinement).result_revision_id).width, 1024);
    const file = f.store.exportRevision(revision.id, path.join(f.root, "grass.png"));
    const metadata = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
    assert.equal(metadata.terrain.source_revision_id, f.original.id); assert.equal(metadata.texture.repeat_y, true);
    assert.equal(metadata.texture.edge_processing, "opposite-edge-feather-v1");
    assert.throws(() => f.store.exportRevision(revision.id, file), /already exists/);
    f.store.close();
    const reopened = new LibraryStore(f.root, path.resolve("resources"), f.codec);
    try { assert.deepEqual(reopened.scene(terrain.id).terrain, terrain.terrain); assert.equal(reopened.revision(revision.id).sha256, revision.sha256); }
    finally { reopened.close(); }
  } finally { f.close(); }
});

test("wrong-size terrain results remain saved and an explicit retry requests a fresh square image", async () => {
  const f = setup(); let count = 0;
  const provider: Provider = { async request() { return result(++count === 1 ? image(1536, 1024) : image()); } };
  try {
    const terrain = f.store.deriveTerrain(f.original.id, points, image(1536, 1024), "");
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: terrain.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.equal(job.state, "generation_failed"); assert.match(job.generation_error!, /1024/);
    assert.ok(fs.existsSync(String(job.rejected_terrain_image_path)));
    assert.equal(job.result_revision_id, "");
    assert.throws(() => f.store.importResult(jobId, image(1536, 1024)), /1024/);
    studio.runJob(jobId); await studio.pending;
    assert.equal(count, 2); assert.equal(job.state, "imported");
  } finally { f.close(); }
});
