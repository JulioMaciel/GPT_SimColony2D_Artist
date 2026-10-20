import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, hash, migrate, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { connectedPathPixels, pathTemplatePixels, PATH_INSTRUCTIONS } from "../src/main/paths";
import { PATH_LAYOUT, PATH_TILES, PATH_PREVIEW_MAP, pathMaskAt } from "../src/shared/paths";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import type { Provider, ProviderResult } from "../src/main/provider";

const image = (width = 1024, height = 1024) => {
  const bytes = Buffer.alloc(24); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.writeUInt32BE(width, 16); bytes.writeUInt32BE(height, 20); return bytes;
};
const points = [{ x: .2, y: .3 }, { x: .6, y: .3 }, { x: .6, y: .7 }, { x: .2, y: .7 }];
const result = (bytes = image()): ProviderResult => ({ responseId: "paths-test", text: "", image: bytes, usage: { input_tokens: 10 }, imageUsage: {}, revisedPrompt: "path sheet" });
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-paths-"));
  const codec: ImageCodec = { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }), crop: (bytes) => bytes,
    paths: () => image(256, 256), pathTemplate: () => image() };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  const source = store.createScene({ title: "Abbey", brief: "Cobblestone paths beside grass", tags: ["stone"], aspect: "1536x1024" });
  const original = store.importResult(store.prepare(source.id, "", DEFAULT_WEIGHTS, "", "source", []).id, image(1536, 1024));
  return { root, codec, store, source, original, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

test("all sixteen path pieces have transparent unused space and identical opposite peer ports", () => {
  const input = Buffer.alloc(256 * 256 * 4);
  for (let at = 0; at < input.length; at += 4) {
    input[at] = (at / 4 * 13) % 256; input[at + 1] = (at / 4 * 7) % 256;
    input[at + 2] = (at / 4 * 3) % 256; input[at + 3] = 255;
  }
  const original = Buffer.from(input), output = connectedPathPixels(input, 256, 256);
  assert.deepEqual(input, original);
  const pixel = (mask: number, x: number, y: number) => {
    const tile = PATH_TILES[mask], at = ((tile.y + y) * 256 + tile.x + x) * 4;
    return output.subarray(at, at + 4);
  };
  for (let mask = 0; mask < 16; mask++) {
    assert.equal(pixel(mask, 0, 0)[3], 0); assert.equal(pixel(mask, 63, 63)[3], 0);
    assert.equal(pixel(mask, 32, 32)[3], 255);
    for (let t = 0; t < 64; t++) {
      const port = t >= 16 && t < 48;
      assert.equal(pixel(mask, t, 0)[3], mask & 1 && port ? 255 : 0);
      assert.equal(pixel(mask, 63, t)[3], mask & 2 && port ? 255 : 0);
      assert.equal(pixel(mask, t, 63)[3], mask & 4 && port ? 255 : 0);
      assert.equal(pixel(mask, 0, t)[3], mask & 8 && port ? 255 : 0);
      if (mask & 1) assert.deepEqual(pixel(mask, t, 0), pixel(4, t, 63));
      if (mask & 4) assert.deepEqual(pixel(mask, t, 63), pixel(1, t, 0));
      if (mask & 2) assert.deepEqual(pixel(mask, 63, t), pixel(8, 0, t));
      if (mask & 8) assert.deepEqual(pixel(mask, 0, t), pixel(2, 63, t));
    }
  }
  const at = (32 * 256 + 32) * 4;
  assert.deepEqual(output.subarray(at, at + 4), input.subarray(at, at + 4));
  assert.throws(() => connectedPathPixels(input, 1024, 1024), /256/);
  assert.throws(() => connectedPathPixels(Buffer.alloc(input.length), 256, 256), /empty/);
});

test("path template handles premultiplied alpha and preview masks follow their neighbors", () => {
  const template = pathTemplatePixels(), output = connectedPathPixels(template, 256, 256);
  assert.equal(template.length, 256 * 256 * 4);
  for (let at = 0; at < output.length; at += 4) {
    assert.ok(output[at] <= output[at + 3]); assert.ok(output[at + 1] <= output[at + 3]); assert.ok(output[at + 2] <= output[at + 3]);
  }
  assert.equal(pathMaskAt([".#.", "###", ".#."], 1, 1), 15);
  assert.equal(pathMaskAt(["#"], 0, 0), 0); assert.equal(pathMaskAt(["."], 0, 0), -1);
  assert.equal(pathMaskAt(["###"], 1, 0), 10);
  for (let y = 0; y < PATH_PREVIEW_MAP.length; y++) for (let x = 0; x < PATH_PREVIEW_MAP[0].length; x++) {
    const mask = pathMaskAt(PATH_PREVIEW_MAP, x, y);
    if (mask & 2 && mask >= 0) assert.ok(pathMaskAt(PATH_PREVIEW_MAP, x + 1, y) & 8);
    if (mask & 4 && mask >= 0) assert.ok(pathMaskAt(PATH_PREVIEW_MAP, x, y + 1) & 1);
  }
});

test("path extraction validates source, polygon, locator, description and available processing before creating an asset", () => {
  const f = setup();
  try {
    assert.throws(() => f.store.derivePaths(f.original.id, points.slice(0, 2), image(1536, 1024), ""), /path region/);
    assert.throws(() => f.store.derivePaths(f.original.id, points, image(), ""), /locator/);
    assert.throws(() => f.store.derivePaths(f.original.id, points, image(1536, 1024), "x".repeat(4001)), /4000/);
    const creature = f.store.createCreature({ species: "human", kind: "pawn" });
    const version = f.store.importResult(f.store.prepare(creature.id, "", {}, "", "creature", []).id, image());
    assert.throws(() => f.store.derivePaths(version.id, points, image(), ""), /Scenes/);
    f.codec.pathTemplate = undefined;
    assert.throws(() => f.store.derivePaths(f.original.id, points, image(1536, 1024), ""), /unavailable/);
    f.codec.pathTemplate = () => image();
    fs.writeFileSync(f.original.image_path, image(1000, 1024));
    assert.throws(() => f.store.derivePaths(f.original.id, points, image(1536, 1024), ""), /changed/);
    assert.equal(f.store.data.scenes.filter((scene) => scene.paths).length, 0);
  } finally { f.close(); }
});

test("path generation, refinement, immutable export and restart retain source and exact tile coordinates", async () => {
  const f = setup(), calls: { input: unknown[]; options: any }[] = [];
  const provider: Provider = { async request(input, options) { calls.push({ input, options }); return result(); } };
  try {
    const paths = f.store.derivePaths(f.original.id, points, image(1536, 1024), "Worn cobblestones only");
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: paths.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId), revision = f.store.revision(job.result_revision_id);
    assert.equal(job.state, "imported"); assert.equal(revision.width, 256); assert.equal(revision.height, 256);
    assert.equal(job.prompt_structure?.version, 3);
    assert.equal((calls[0].input[0] as any).role, "developer");
    assert.equal((calls[0].input[0] as any).content[0].text, job.prompt_structure!.developer_policy);
    assert.equal((calls[0].input[1] as any).content[0].text, job.prompt_structure!.user_content);
    assert.equal(paths.paths!.layout, PATH_LAYOUT); assert.equal(paths.paths!.source_sha256, f.original.sha256);
    assert.equal(f.store.data.annotations.length, 0); assert.equal(job.generation_instructions, PATH_INSTRUCTIONS);
    assert.match(job.prompt, /Worn cobblestones only/); assert.match(job.prompt, /Cell 15/);
    assert.doesNotMatch(job.prompt, /SCENE BRIEF|Prop density:|Structural detail:/);
    assert.equal(calls[0].options.aspect, "1024x1024"); assert.equal(calls[0].options.transparent, true); assert.equal(calls[0].options.edit, false);
    assert.ok(job.references.some((r) => r.role.startsWith("Path connection layout")));
    assert.ok(job.references.every((r) => r.image_path.includes(job.id) && hash(f.store.image(r.image_path)) === r.sha256));
    const refinement = studio.generate({ sceneId: paths.id, parentId: revision.id, targets: { ...DEFAULT_WEIGHTS, texture: 23 }, note: "Finer paving", annotationIds: [] });
    await studio.pending;
    assert.equal(calls[1].options.edit, true); assert.equal(calls[1].options.transparent, true);
    assert.match(f.store.find("jobs", refinement).prompt, /Finer paving/);
    assert.match(f.store.find("jobs", refinement).prompt, /Surface texture: make a slight increase relative to the Parent/);
    assert.doesNotMatch(f.store.find("jobs", refinement).prompt, /Surface texture:.*\b23\b/);
    const file = f.store.exportRevision(revision.id, path.join(f.root, "cobblestones.png"));
    const metadata = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
    assert.equal(metadata.paths.source_revision_id, f.original.id); assert.equal(metadata.tilemap.transparent_background, true);
    assert.equal(metadata.tilemap.tile_width, 64); assert.equal(metadata.tilemap.tile_height, 64);
    assert.equal(metadata.tilemap.spacing, 0); assert.equal(metadata.tilemap.tiles.length, 16);
    assert.deepEqual(metadata.tilemap.tiles[15], { index: 15, mask: 15, name: "north-east-south-west", connections: ["north", "east", "south", "west"], x: 192, y: 192, width: 64, height: 64 });
    assert.deepEqual(fs.readFileSync(file), fs.readFileSync(revision.image_path));
    assert.throws(() => f.store.exportRevision(revision.id, file), /already exists/);
    assert.equal(f.store.data.revisions.filter((r) => r.scene_id === f.source.id).length, 1);
    assert.equal(hash(f.store.image(f.original.image_path)), f.original.sha256);
    const invalid = structuredClone(f.store.data); invalid.scenes.find((s) => s.id === paths.id)!.paths!.source_sha256 = "invalid";
    assert.throws(() => migrate(invalid), /path source/);
    f.store.close();
    const reopened = new LibraryStore(f.root, path.resolve("resources"), f.codec);
    try { assert.deepEqual(reopened.scene(paths.id).paths, paths.paths); assert.equal(reopened.revision(revision.id).sha256, revision.sha256); }
    finally { reopened.close(); }
  } finally { f.close(); }
});

test("wrong-sized and empty path responses are preserved and explicit retries request fresh images", async () => {
  const f = setup(); let count = 0;
  const provider: Provider = { async request() { return result(++count === 1 ? image(1536, 1024) : image()); } };
  try {
    const paths = f.store.derivePaths(f.original.id, points, image(1536, 1024), "");
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: paths.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.equal(job.state, "generation_failed"); assert.ok(fs.existsSync(String(job.rejected_path_image_path)));
    assert.throws(() => f.store.importResult(jobId, image(512, 512)), /path sheet/);
    f.codec.paths = () => { throw Error("Path tile 0 is empty."); };
    studio.runJob(jobId); await studio.pending;
    assert.equal(job.state, "generation_failed"); assert.match(job.generation_error!, /empty/);
    f.codec.paths = () => image(256, 256);
    studio.runJob(jobId); await studio.pending;
    assert.equal(count, 3); assert.equal(job.state, "imported");
    const imported = f.store.prepare(paths.id, "", DEFAULT_WEIGHTS, "", "import", []);
    assert.equal(f.store.importResult(imported.id, image(256, 256)).width, 256);
  } finally { f.close(); }
});
