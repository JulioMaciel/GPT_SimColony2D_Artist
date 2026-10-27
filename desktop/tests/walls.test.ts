import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, hash, migrate, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { connectedWallPixels, wallTemplatePixels, WALL_INSTRUCTIONS } from "../src/main/walls";
import { WALL_LAYOUT, WALL_TILES } from "../src/shared/walls";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import type { Provider, ProviderResult } from "../src/main/provider";
import { WALL_CONVENTION_ID, WALL_CONVENTION_EXCEPTION, WALL_MODES, wallConventionText, visualTargetRequirements } from "../src/shared/wall-target";
import { TWO_FACE_WALL_CONTROL_SEMANTICS } from "../src/shared/control-semantics";
import { compose, correctionReviewPrompt } from "../src/main/prompts";
import type { AnnotationSnapshot, Scene } from "../src/shared/types";

const image = (width = 1024, height = 1024) => {
  const bytes = Buffer.alloc(24); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.writeUInt32BE(width, 16); bytes.writeUInt32BE(height, 20); return bytes;
};
const points = [{ x: .2, y: .3 }, { x: .6, y: .3 }, { x: .6, y: .7 }, { x: .2, y: .7 }];
const result = (bytes = image()): ProviderResult => ({ responseId: "walls-test", text: "", image: bytes, usage: { input_tokens: 10 }, imageUsage: {}, revisedPrompt: "wall sheet" });
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-walls-"));
  const codec: ImageCodec = { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }), crop: (bytes) => bytes,
    walls: () => image(256, 256), wallTemplate: () => image() };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  const source = store.createScene({ title: "Abbey", brief: "Weathered stone walls around a garden", tags: ["stone"], aspect: "1536x1024" });
  const original = store.importResult(store.prepare(source.id, "", DEFAULT_WEIGHTS, "", "source", []).id, image(1536, 1024));
  return { root, codec, store, source, original, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}
const pixel = (pixels: Buffer, mask: number, x: number, y: number) => {
  const tile = WALL_TILES[mask], at = ((tile.y + y) * 256 + tile.x + x) * 4;
  return pixels.subarray(at, at + 4);
};

test("ordinary scene and correction prompts retain their pre-convention bytes", () => {
  const scene = { id: "plain", title: "Garden", brief: "Quiet grass with a tree", aspect: "1536x1024" } as Scene;
  const mark: AnnotationSnapshot = { id: "plant", revision_id: "parent", comment: "Remove the small bush", instruction: "Remove the small bush", turns: [], status: "ready" };
  assert.equal(hash(compose(scene, undefined, DEFAULT_WEIGHTS, "", [], [])), "9df8b41a76b1a132798dff5d3b8c0014458cf05cf11c7b1e2cd4759cf78e4dbb");
  assert.equal(hash(correctionReviewPrompt([mark], "")), "b7de8f87be4ea4585d0285ff4c1ab7c8abfa39f48de7be9e215500e222f36de0");
  assert.equal(hash(WALL_INSTRUCTIONS), "4494af077b34e90eb07ac8a26d9d821fbd9c81776fb1af26614655120df175ed");
});

test("wall modes freeze matching diagrams, proportions and the same convention in generation and both checks", () => {
  const f = setup();
  try {
    const studio = new Studio(f.store, { async request() { throw Error("Offline prepare only"); } }, () => {}, () => {});
    const input = { sceneId: f.source.id, parentId: f.original.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] };
    const legacy = studio.prepare(input);
    const plain = studio.prepare({ ...input, wallMode: "thin-faces" });
    assert.deepEqual(plain.prompt_structure, legacy.prompt_structure, "a mode with no wall target has no effect");
    assert.equal(plain.wall_convention, undefined);
    f.store.createAnnotation(f.source.id, f.original.id, points, "Show both wall faces in all orientations and corners.", image(1536, 1024), DEFAULT_WEIGHTS);
    const old = studio.prepare(input), oldPrompt = old.prompt, oldChecks = structuredClone(old.prompt_structure!.checks);
    const hashes = new Set<string>();
    for (const mode of WALL_MODES) {
      const job = studio.prepare({ ...input, wallMode: mode.id });
      assert.deepEqual(job.wall_convention, { id: WALL_CONVENTION_ID, mode: mode.id });
      const text = wallConventionText(job.wall_convention!);
      for (const prompt of [job.prompt_structure!.developer_policy, job.prompt_structure!.user_content,
        job.prompt_structure!.checks!.overview_content, job.prompt_structure!.checks!.detail_content]) {
        assert.ok(prompt.includes(text)); assert.ok(prompt.includes(WALL_CONVENTION_EXCEPTION));
      }
      const ref = job.references.find((ref) => ref.role === "Wall construction target")!;
      assert.ok(ref.title.includes(text)); assert.deepEqual(ref.wall_convention, job.wall_convention);
      assert.equal(visualTargetRequirements(job.references)[0].required_features.length, 8);
      assert.ok(visualTargetRequirements(job.references)[0].instruction!.includes(text));
      hashes.add(ref.sha256!);
      const saved = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8"));
      assert.deepEqual(saved.wall_convention, job.wall_convention);
      assert.doesNotMatch(job.prompt_structure!.user_content, /flanking a narrower central top cap/);
    }
    assert.equal(hashes.size, WALL_MODES.length, "each proportion sends its own image");
    assert.equal(old.prompt, oldPrompt); assert.deepEqual(old.prompt_structure!.checks, oldChecks);
    const before = f.store.data.jobs.length;
    assert.throws(() => studio.prepare({ ...input, wallMode: "invalid" as any }), /supported wall mode/);
    assert.equal(f.store.data.jobs.length, before);
  } finally { f.close(); }
});

test("lower height and clearer faces compose within the selected wall mode", () => {
  const f = setup();
  try {
    const studio = new Studio(f.store, { async request() { throw Error("Offline prepare only"); } }, () => {}, () => {});
    const job = studio.prepare({ sceneId: f.source.id, parentId: f.original.id,
      targets: { ...DEFAULT_WEIGHTS, wall_height: -8, wall_faces: 20 }, note: "", annotationIds: [], wallMode: "balanced" });
    assert.equal(job.wall_convention?.mode, "balanced");
    for (const key of ["wall_height", "wall_faces"]) {
      const control = job.control_requests!.find((control) => control.control_key === key)!;
      assert.ok(control.instruction.includes(TWO_FACE_WALL_CONTROL_SEMANTICS[key].scope));
      assert.ok(job.prompt_structure!.user_content.includes(TWO_FACE_WALL_CONTROL_SEMANTICS[key].scope));
    }
    assert.doesNotMatch(job.prompt_structure!.user_content, /Lower wall faces|Taller wall faces|Narrower top cap with wider/);
  } finally { f.close(); }
});

test("automatic wall follow-ups retain the selected proportion mode", async () => {
  const f = setup(); let images = 0;
  try {
    const mark = f.store.createAnnotation(f.source.id, f.original.id, points,
      "Show both side faces on vertical walls.", image(1536, 1024), DEFAULT_WEIGHTS);
    const studio = new Studio(f.store, { async request(_input, options) {
      if (options.image) { images++; return result(Buffer.concat([image(1536, 1024), Buffer.from(`v${images}`)])); }
      const satisfied = images > 1;
      return { ...result(), image: undefined, text: JSON.stringify({ corrections: [{ annotation_id: mark.id,
        status: satisfied ? "satisfied" : "unmet", visible_change: satisfied ? "changed" : "unchanged",
        evidence: "The right masonry plane is visible only in the second result.", repair_instruction: satisfied ? "" : "Show both faces.",
        progress: { version: 1, outcome: "improved", evidence: "The requested wall side faces are clearer in the Generated result." },
        remaining_regions: satisfied ? [] : [{ x: .2, y: .3, width: .2, height: .3 }],
        features: ["left_lateral_face", "right_lateral_face", "narrow_top_cap"].map((name) => ({ name,
          status: satisfied ? "satisfied" : "unmet", evidence: "Visible structural planes compared in the result." })) }] }) };
    } }, () => {}, () => {});
    const rootId = studio.generate({ sceneId: f.source.id, parentId: f.original.id, targets: DEFAULT_WEIGHTS,
      note: "", annotationIds: [], wallMode: "broad-faces" });
    await studio.pending;
    const root = f.store.find("jobs", rootId), child = f.store.find("jobs", root.automatic_correction!.next_job_id!);
    assert.equal(images, 2); assert.deepEqual(child.wall_convention, root.wall_convention);
    assert.equal(child.automatic_correction?.stop_reason, "passed");
    assert.ok(child.prompt.includes(wallConventionText(child.wall_convention!)));
  } finally { f.close(); }
});

test("legacy and opted-in wall jobs replay identical frozen payloads after restart", async () => {
  for (const mode of [undefined, "thin-faces"] as const) {
    const f = setup(); let reopened: LibraryStore | undefined; const inputs: string[] = [];
    try {
      const mark = f.store.createAnnotation(f.source.id, f.original.id, points,
        "Show both side faces on vertical walls.", image(1536, 1024), DEFAULT_WEIGHTS);
      const provider: Provider = { async request(input, options) {
        if (options.image) {
          inputs.push(JSON.stringify(input));
          if (inputs.length === 1) throw Error("Offline simulated failure");
          return result(image(1536, 1024));
        }
        return { ...result(), image: undefined, text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: "uncertain",
          evidence: "Insufficient test evidence.", repair_instruction: "", features: ["left_lateral_face", "right_lateral_face", "narrow_top_cap"].map((name) =>
            ({ name, status: "uncertain", evidence: "Insufficient test evidence." })) }] }) };
      } };
      const studio = new Studio(f.store, provider, () => {}, () => {});
      const id = studio.generate({ sceneId: f.source.id, parentId: f.original.id, targets: DEFAULT_WEIGHTS,
        note: "", annotationIds: [], ...(mode ? { wallMode: mode } : {}) });
      await studio.pending; f.store.close();
      reopened = new LibraryStore(f.root, path.resolve("resources"), f.codec);
      const restored = new Studio(reopened, provider, () => {}, () => {});
      restored.runJob(id); await restored.pending;
      assert.equal(inputs.length, 2); assert.equal(inputs[1], inputs[0]);
      assert.equal(inputs[0].includes(WALL_CONVENTION_ID), !!mode);
    } finally { reopened?.close(); f.close(); }
  }
});

test("all sixteen wall pieces clear unused space, keep square caps and match every opposite peer port", () => {
  const input = Buffer.alloc(256 * 256 * 4);
  for (let at = 0; at < input.length; at += 4) {
    input[at] = (at / 4 * 13) % 256; input[at + 1] = (at / 4 * 7) % 256;
    input[at + 2] = (at / 4 * 3) % 256; input[at + 3] = 255;
  }
  const original = Buffer.from(input), output = connectedWallPixels(input, 256, 256);
  assert.deepEqual(input, original);
  for (let mask = 0; mask < 16; mask++) {
    assert.equal(pixel(output, mask, 0, 0)[3], 0); assert.equal(pixel(output, mask, 63, 63)[3], 0);
    // Wall pillars and exposed ends retain their square corners.
    assert.equal(pixel(output, mask, 16, 16)[3], 255); assert.equal(pixel(output, mask, 47, 47)[3], 255);
    assert.deepEqual(pixel(output, mask, 32, 32), pixel(input, mask, 32, 32));
    for (let t = 0; t < 64; t++) {
      const port = t >= 16 && t < 48;
      assert.equal(pixel(output, mask, t, 0)[3], mask & 1 && port ? 255 : 0);
      assert.equal(pixel(output, mask, 63, t)[3], mask & 2 && port ? 255 : 0);
      assert.equal(pixel(output, mask, t, 63)[3], mask & 4 && port ? 255 : 0);
      assert.equal(pixel(output, mask, 0, t)[3], mask & 8 && port ? 255 : 0);
      if (mask & 1) assert.deepEqual(pixel(output, mask, t, 0), pixel(output, 4, t, 63));
      if (mask & 4) assert.deepEqual(pixel(output, mask, t, 63), pixel(output, 1, t, 0));
      if (mask & 2) assert.deepEqual(pixel(output, mask, 63, t), pixel(output, 8, 0, t));
      if (mask & 8) assert.deepEqual(pixel(output, mask, 0, t), pixel(output, 2, 63, t));
    }
  }
  assert.throws(() => connectedWallPixels(input, 1024, 1024), /Wall tilemaps/);
  assert.throws(() => connectedWallPixels(Buffer.alloc(input.length), 256, 256), /Wall tile 0 is empty/);
});

test("wall layout reference distinguishes a narrow cap and two side faces on both orientations", () => {
  const template = wallTemplatePixels(), output = connectedWallPixels(template, 256, 256);
  for (const [mask, a, cap, b] of [
    [5, [20, 32], [32, 32], [44, 32]], [10, [32, 20], [32, 32], [32, 44]],
  ] as const) {
    const left = pixel(output, mask, a[0], a[1]), top = pixel(output, mask, cap[0], cap[1]), right = pixel(output, mask, b[0], b[1]);
    assert.equal(left[3], 255); assert.equal(top[3], 255); assert.equal(right[3], 255);
    assert.notDeepEqual(left, right); assert.ok(top[0] > left[0] && top[0] > right[0]);
  }
  assert.equal(WALL_TILES[0].name, "isolated-pillar");
  assert.equal(pixel(template, 0, 15, 32)[3], 0); assert.equal(pixel(template, 0, 16, 16)[3], 255);
  for (let at = 0; at < output.length; at += 4) for (let c = 0; c < 3; c++) assert.ok(output[at + c] <= output[at + 3]);
});

test("wall extraction rejects invalid selection, locator, module, source, or missing image processing without creating an asset", () => {
  const f = setup();
  try {
    assert.throws(() => f.store.deriveWalls(f.original.id, points.slice(0, 2), image(1536, 1024), ""), /wall region/);
    assert.throws(() => f.store.deriveWalls(f.original.id, points, image(), ""), /locator/);
    assert.throws(() => f.store.deriveWalls(f.original.id, points, image(1536, 1024), "x".repeat(4001)), /4000/);
    const creature = f.store.createCreature({ species: "human", kind: "pawn" });
    const version = f.store.importResult(f.store.prepare(creature.id, "", {}, "", "creature", []).id, image());
    assert.throws(() => f.store.deriveWalls(version.id, points, image(), ""), /Scenes/);
    f.codec.wallTemplate = undefined;
    assert.throws(() => f.store.deriveWalls(f.original.id, points, image(1536, 1024), ""), /unavailable/);
    f.codec.wallTemplate = () => image();
    fs.writeFileSync(f.original.image_path, image(1000, 1024));
    assert.throws(() => f.store.deriveWalls(f.original.id, points, image(1536, 1024), ""), /changed/);
    assert.equal(f.store.data.scenes.filter((s) => s.walls).length, 0);
  } finally { f.close(); }
});

test("wall generation, refinement, export and restart preserve wall rules, exact layout and original scene history", async () => {
  const f = setup(), calls: { input: unknown[]; options: any }[] = [];
  const provider: Provider = { async request(input, options) { calls.push({ input, options }); return result(); } };
  try {
    const walls = f.store.deriveWalls(f.original.id, points, image(1536, 1024), "Weathered masonry only");
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: walls.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId), revision = f.store.revision(job.result_revision_id);
    assert.equal(job.state, "imported"); assert.equal(revision.width, 256); assert.equal(revision.height, 256);
    assert.equal(job.prompt_structure?.version, 3);
    assert.equal((calls[0].input[0] as any).role, "developer");
    assert.equal((calls[0].input[0] as any).content[0].text, job.prompt_structure!.developer_policy);
    assert.equal((calls[0].input[1] as any).content[0].text, job.prompt_structure!.user_content);
    assert.equal(walls.walls!.layout, WALL_LAYOUT); assert.equal(walls.walls!.source_sha256, f.original.sha256);
    assert.equal(f.store.data.annotations.length, 0); assert.equal(job.generation_instructions, WALL_INSTRUCTIONS);
    assert.match(job.prompt, /Weathered masonry only/); assert.match(job.prompt, /BOTH north-south and east-west/);
    assert.match(job.prompt, /Cell 15/); assert.doesNotMatch(job.prompt, /Wear & damage:/);
    assert.doesNotMatch(job.prompt, /SCENE BRIEF|Prop density:|Ground detail density:|Water surface detail:/);
    assert.equal(calls[0].options.aspect, "1024x1024"); assert.equal(calls[0].options.transparent, true); assert.equal(calls[0].options.edit, false);
    assert.ok(job.references.some((r) => r.role.startsWith("Wall connection layout")));
    assert.ok(job.references.every((r) => r.image_path.includes(job.id) && hash(f.store.image(r.image_path)) === r.sha256));
    const refinement = studio.generate({ sceneId: walls.id, parentId: revision.id, targets: { ...DEFAULT_WEIGHTS, wear: 30 }, note: "Finer wall cracks", annotationIds: [] });
    await studio.pending;
    assert.equal(calls[1].options.edit, true); assert.equal(calls[1].options.transparent, true);
    assert.match(f.store.find("jobs", refinement).prompt, /Finer wall cracks/);
    assert.match(f.store.find("jobs", refinement).prompt, /Wear & damage: make a pronounced increase relative to the Parent/);
    assert.doesNotMatch(f.store.find("jobs", refinement).prompt, /Wear & damage:.*\b30\b/);
    const file = f.store.exportRevision(revision.id, path.join(f.root, "masonry.png"));
    const metadata = JSON.parse(fs.readFileSync(file + ".json", "utf8"));
    assert.equal(metadata.walls.source_revision_id, f.original.id); assert.equal(metadata.tilemap.layout, WALL_LAYOUT);
    assert.equal(metadata.tilemap.tile_width, 64); assert.equal(metadata.tilemap.tile_height, 64); assert.equal(metadata.tilemap.top_cap_width, 8);
    assert.equal(metadata.tilemap.wall_width, 32); assert.equal(metadata.tilemap.end_style, "square"); assert.equal(metadata.tilemap.tiles.length, 16);
    assert.equal(metadata.tilemap.tiles[0].name, "isolated-pillar");
    assert.deepEqual(metadata.tilemap.tiles[15], { index: 15, mask: 15, name: "north-east-south-west", connections: ["north", "east", "south", "west"], x: 192, y: 192, width: 64, height: 64 });
    assert.deepEqual(fs.readFileSync(file), fs.readFileSync(revision.image_path));
    assert.throws(() => f.store.exportRevision(revision.id, file), /already exists/);
    assert.equal(f.store.data.revisions.filter((r) => r.scene_id === f.source.id).length, 1);
    assert.equal(hash(f.store.image(f.original.image_path)), f.original.sha256);
    const invalid = structuredClone(f.store.data); invalid.scenes.find((s) => s.id === walls.id)!.walls!.source_sha256 = "invalid";
    assert.throws(() => migrate(invalid), /wall source/);
    const mixed = structuredClone(f.store.data); mixed.scenes.find((s) => s.id === walls.id)!.terrain = { ...walls.walls! };
    assert.throws(() => migrate(mixed), /wall source/);
    f.store.close();
    const reopened = new LibraryStore(f.root, path.resolve("resources"), f.codec);
    try { assert.deepEqual(reopened.scene(walls.id).walls, walls.walls); assert.equal(reopened.revision(revision.id).sha256, revision.sha256); }
    finally { reopened.close(); }
  } finally { f.close(); }
});

test("invalid wall responses remain saved and explicit retries request fresh sheets; imports support source and game dimensions", async () => {
  const f = setup(); let count = 0;
  const provider: Provider = { async request() { return result(++count === 1 ? image(1536, 1024) : image()); } };
  try {
    const walls = f.store.deriveWalls(f.original.id, points, image(1536, 1024), "");
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: walls.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.equal(job.state, "generation_failed"); assert.ok(fs.existsSync(String(job.rejected_wall_image_path)));
    assert.throws(() => f.store.importResult(jobId, image(512, 512)), /wall sheet/);
    f.codec.walls = () => { throw Error("Wall tile 0 is empty."); };
    studio.runJob(jobId); await studio.pending;
    assert.equal(job.state, "generation_failed"); assert.match(job.generation_error!, /empty/);
    f.codec.walls = () => image(256, 256);
    studio.runJob(jobId); await studio.pending;
    assert.equal(count, 3); assert.equal(job.state, "imported");
    const imported = f.store.prepare(walls.id, "", DEFAULT_WEIGHTS, "", "import", []);
    assert.equal(f.store.importResult(imported.id, image(256, 256)).width, 256);
  } finally { f.close(); }
});
