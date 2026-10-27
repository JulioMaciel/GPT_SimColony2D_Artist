import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, hash, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { mentionedStyleAnchorTopics, selectStyleAnchors, styleAnchorBounds } from "../src/shared/style-anchors";
import type { Reference, Scene, StyleAnchorTopic } from "../src/shared/types";
import type { ProviderResult } from "../src/main/provider";

const resources = path.resolve("resources");
const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
function pngWithDimensions(width: number, height: number) {
  const bytes = Buffer.from(onePixelPng);
  bytes.writeUInt32BE(width, 16); bytes.writeUInt32BE(height, 20);
  return bytes;
}
const codec: ImageCodec = {
  inspect(bytes) { return { ...pngHeader(bytes), thumbnail: bytes }; },
  crop(_bytes, rect) { return pngWithDimensions(rect.width, rect.height); },
};
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-style-anchor-"));
  const store = new LibraryStore(root, resources, codec);
  return { root, store, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}
function scene(store: LibraryStore, title: string, brief: string) {
  return store.createScene({ title, brief, tags: [], aspect: "1536x1024" });
}
function generatedRevision(store: LibraryStore, sceneId: string) {
  const job = store.prepare(sceneId, "", DEFAULT_WEIGHTS, "", "frozen source", []);
  return store.importResult(job.id, pngWithDimensions(1536, 1024), true);
}
function addAnchor(store: LibraryStore, revisionId: string, topic: StyleAnchorTopic, name = `${topic} example`) {
  return store.saveStyleAnchor(revisionId, { x: .1, y: .12, width: .24, height: .3 }, topic, name,
    topic === "wall" ? "Right face only: draw the left face as its mirror. Cap about 3× one face." : "");
}
function response(overrides: Partial<ProviderResult> = {}): ProviderResult {
  return { responseId: "fake-image", text: "", usage: {}, imageUsage: {}, revisedPrompt: "", ...overrides };
}

test("style anchors save clean generated-image crops with provenance and no provider call", () => {
  const f = setup();
  try {
    const sourceScene = scene(f.store, "Catacombs · 11", "A stone passage with walls."),
      source = generatedRevision(f.store, sourceScene.id);
    let providerCalls = 0;
    new Studio(f.store, { async request() { providerCalls++; throw Error("No provider request expected"); } }, () => {}, () => {});
    const note = "Right face only: draw the left face as its mirror. Cap about 3× one face.",
      anchor = f.store.saveStyleAnchor(source.id, { x: .1, y: .12, width: .24, height: .3 }, "wall", "Catacombs wall", note),
      bytes = fs.readFileSync(anchor.image_path);
    assert.equal(providerCalls, 0);
    assert.equal(anchor.scene_id, "");
    assert.equal(anchor.role, "Style anchor");
    assert.equal(anchor.anchor_topic, "wall");
    assert.equal(anchor.anchor_note, note);
    assert.equal(anchor.source_scene_id, sourceScene.id);
    assert.equal(anchor.source_revision_id, source.id);
    assert.equal(anchor.source_sha256, source.sha256);
    assert.deepEqual(anchor.bounds, { x: 153 / 1536, y: 122 / 1024, width: 370 / 1536, height: 309 / 1024 });
    assert.equal(anchor.sha256, hash(bytes));
    assert.deepEqual(pngHeader(bytes), { width: 370, height: 309 });
    assert.equal(anchor.width, 370); assert.equal(anchor.height, 309);

    const unverified = f.store.prepare(sourceScene.id, source.id, DEFAULT_WEIGHTS, "", "import", []),
      imported = f.store.importResult(unverified.id, pngWithDimensions(1536, 1024), false);
    assert.throws(() => f.store.saveStyleAnchor(imported.id, { x: .1, y: .1, width: .2, height: .2 }, "prop", "Unverified"), /Only images generated in this app/);
  } finally { f.close(); }
});

test("scene requests include mentioned anchors after Parent, exclude the creature master and freeze provenance", async () => {
  const f = setup();
  try {
    const s = scene(f.store, "Abbey", "An old abbey with constructed walls."),
      parent = generatedRevision(f.store, s.id),
      wall = addAnchor(f.store, parent.id, "wall", "Catacombs wall run"),
      plant = addAnchor(f.store, parent.id, "plant"),
      terrain = addAnchor(f.store, parent.id, "terrain");
    assert.deepEqual(mentionedStyleAnchorTopics("Walls beside trees, grass and a wooden chest."), ["wall", "plant", "terrain", "prop"]);
    assert.deepEqual(selectStyleAnchors([wall, plant, terrain], "Walls and trees" ).map((anchor) => anchor.id), [wall.id, plant.id]);
    const requestCalls: unknown[] = [];
    const studio = new Studio(f.store, { async request(input, options) {
      requestCalls.push({ input, options });
      if (requestCalls.length === 1) throw Error("Mock first-attempt failure");
      return response({ image: pngWithDimensions(1536, 1024) });
    } }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
      note: "Keep the trees natural.", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId), refs = job.references,
      anchorRefs = refs.filter((reference) => reference.role === "Style anchor");
    assert.equal(job.state, "generation_failed");
    assert.equal(requestCalls.length, 1);
    assert.deepEqual(anchorRefs.map((reference) => reference.id), [wall.id, plant.id]);
    assert.equal(anchorRefs.some((reference) => reference.id === terrain.id), false);
    assert.equal(refs[0].role, "Parent image");
    const masterIndex = refs.findIndex((reference) => /master/i.test(reference.role));
    assert.equal(masterIndex, -1);
    assert.ok(anchorRefs.every((reference) => refs.indexOf(reference) > 0));
    assert.deepEqual(job.style_anchor_snapshot?.map((anchor) => anchor.id), [wall.id, plant.id]);
    assert.deepEqual(job.style_anchor_snapshot?.map((anchor) => anchor.sha256), anchorRefs.map((reference) => reference.sha256));
    assert.equal(job.style_anchor_snapshot?.[0].source_revision_id, parent.id);
    assert.deepEqual(job.style_anchor_snapshot?.[0].bounds, wall.bounds);
    assert.equal(anchorRefs.every((reference) => reference.detail === "high"), true);
    const sent = JSON.stringify(requestCalls[0]);
    const parentAt = sent.indexOf("Parent image —"), masterAt = sent.indexOf("Master style —"),
      wallAt = sent.indexOf("STYLE ANCHOR — wall:"), plantAt = sent.indexOf("STYLE ANCHOR — plant:");
    assert.equal(masterAt, -1);
    assert.ok(parentAt >= 0 && wallAt > parentAt && plantAt > wallAt);
    assert.match(sent, /Right face only: draw the left face as its mirror\. Cap about 3× one face\./);

    f.store.removeStyleAnchor(wall.id);
    f.store.removeStyleAnchor(plant.id);
    studio.runJob(jobId);
    await studio.pending;
    assert.equal(requestCalls.length, 2);
    assert.equal(JSON.stringify(requestCalls[1]), sent);
    assert.equal(f.store.find("jobs", jobId).state, "imported");

    const noWall = scene(f.store, "Meadow", "A quiet moonlit valley."),
      noWallJob = studio.prepare({ sceneId: noWall.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "A blue sky.", annotationIds: [] });
    assert.equal(noWallJob.references.some((reference) => reference.role === "Style anchor"), false);
    assert.equal(noWallJob.style_anchor_snapshot, undefined);
  } finally { f.close(); }
});

test("wall tile jobs receive their matching style anchor and anchor management enforces active limits", () => {
  const f = setup();
  try {
    const sourceScene = scene(f.store, "Catacombs · 11", "A stone wall run."),
      source = generatedRevision(f.store, sourceScene.id),
      wall = addAnchor(f.store, source.id, "wall");
    assert.throws(() => addAnchor(f.store, source.id, "wall", "Duplicate wall"), /active wall style anchor already exists/);
    const plant = addAnchor(f.store, source.id, "plant"), terrain = addAnchor(f.store, source.id, "terrain");
    assert.throws(() => addAnchor(f.store, source.id, "prop"), /up to 3 active style anchors/);
    const tileScene = f.store.createScene({ title: "Tiled walls", brief: "A transparent 4 by 4 connected wall tile sheet.", tags: [], aspect: "1024x1024" });
    f.store.commit(() => Object.assign(tileScene, { walls: {
      source_scene_id: sourceScene.id, source_revision_id: source.id, source_sha256: source.sha256,
      points: [{ x: .2, y: .2 }, { x: .4, y: .2 }, { x: .4, y: .4 }],
      crop: { x: 100, y: 100, width: 300, height: 300 }, description: "weathered limestone", layout: "wall-cardinal-16-v1",
    } }));
    const studio = new Studio(f.store, { async request() { throw Error("prepare must not call the provider"); } }, () => {}, () => {}),
      job = studio.prepare({ sceneId: tileScene.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.ok(job.references.some((reference) => reference.id === wall.id && reference.role === "Style anchor"));
    assert.deepEqual(job.style_anchor_snapshot?.map((anchor) => anchor.id), [wall.id]);
    assert.match(job.prompt, /WALL STYLE ANCHOR/);
    assert.match(job.prompt, /STYLE ANCHOR — wall:/);

    f.store.updateStyleAnchor(wall.id, "Renamed wall run");
    assert.equal(f.store.find("references", wall.id).title, "Renamed wall run");
    f.store.updateStyleAnchor(wall.id, undefined, false);
    const replacement = addAnchor(f.store, source.id, "wall", "Replacement wall run");
    assert.equal(replacement.active, true);
    assert.throws(() => f.store.updateStyleAnchor(wall.id, undefined, true), /active wall style anchor already exists/);
    const removedFile = replacement.image_path;
    f.store.removeStyleAnchor(replacement.id);
    assert.equal(f.store.data.references.some((reference) => reference.id === replacement.id), false);
    assert.equal(fs.existsSync(removedFile), false);
    assert.equal(f.store.find("references", wall.id).active, false);
    assert.equal(f.store.data.references.filter((reference) => reference.role === "Style anchor" && reference.active !== false).length, 2);
    assert.ok(plant && terrain);
  } finally { f.close(); }
});

test("style anchor bounds come from the clean selected region", () => {
  assert.deepEqual(styleAnchorBounds([{ x: .42, y: .3 }, { x: .7, y: .3 }, { x: .65, y: .62 }, { x: .5, y: .6 }]),
    { x: .42, y: .3, width: .27999999999999997, height: .32 });
  assert.equal(styleAnchorBounds([{ x: .1, y: .2 }, { x: .3, y: .2 }]), undefined);
});

test("learning references save clean anchors without discussion, generation, or guide changes", () => {
  const f = setup();
  try {
    let providerCalls = 0;
    const studio = new Studio(f.store, { async request() { providerCalls++; throw Error("No provider request expected"); } }, () => {}, () => {}),
      bytes = pngWithDimensions(1536, 1024),
      sessionId = studio.createLearning(bytes, "Clipboard reference"),
      session = f.store.find("learn_sessions", sessionId),
      before = JSON.parse(JSON.stringify({ sessions: f.store.data.learn_sessions, guides: f.store.data.guides, jobs: f.store.data.jobs })),
      anchor = f.store.saveLearningStyleAnchor(sessionId, { x: .1, y: .12, width: .24, height: .3 }, "wall", "Reference wall", "Match the block courses.");
    assert.equal(providerCalls, 0);
    assert.equal(session.reference_sha256, hash(bytes));
    assert.equal(anchor.role, "Style anchor");
    assert.equal(anchor.scene_id, "");
    assert.equal(anchor.source_learning_session_id, sessionId);
    assert.equal(anchor.source_sha256, hash(bytes));
    assert.equal(anchor.source_scene_id, undefined);
    assert.equal(anchor.source_revision_id, undefined);
    assert.equal(anchor.anchor_note, "Match the block courses.");
    assert.deepEqual(anchor.bounds, { x: 153 / 1536, y: 122 / 1024, width: 370 / 1536, height: 309 / 1024 });
    assert.deepEqual(pngHeader(fs.readFileSync(anchor.image_path)), { width: 370, height: 309 });
    assert.equal(anchor.sha256, hash(fs.readFileSync(anchor.image_path)));
    // Lazy payload storage can reorder keys when a longer guide is externalized.
    assert.deepEqual(JSON.parse(JSON.stringify({ sessions: f.store.data.learn_sessions, guides: f.store.data.guides, jobs: f.store.data.jobs })), before);
    assert.throws(() => f.store.saveLearningStyleAnchor(sessionId, anchor.bounds!, "wall", "Duplicate wall"), /active wall style anchor already exists/);
    f.store.updateStyleAnchor(anchor.id, "Renamed reference wall", false);
    assert.equal(anchor.title, "Renamed reference wall");
    assert.equal(anchor.active, false);
    const referenceCount = f.store.data.references.length;
    for (const bounds of [{ x: -.1, y: 0, width: .2, height: .2 }, { x: 0, y: 0, width: 1, height: 1 },
      { x: 0, y: 0, width: .001, height: .001 }]) {
      assert.throws(() => f.store.saveLearningStyleAnchor(sessionId, bounds, "wall", "Invalid crop"), /valid crop|smaller crop|larger crop/);
    }
    assert.equal(f.store.data.references.length, referenceCount);
    fs.writeFileSync(session.reference_path, pngWithDimensions(1024, 1024));
    assert.throws(() => f.store.saveLearningStyleAnchor(sessionId, anchor.bounds!, "wall", "Changed source"), /saved reference image changed/);
    assert.equal(providerCalls, 0);
  } finally { f.close(); }
});

test("learning anchors from legacy sessions freeze their source and retry after the reference and anchor are removed", async () => {
  const f = setup();
  try {
    const calls: string[] = [], studio = new Studio(f.store, { async request(input, options) {
      calls.push(JSON.stringify({ input, options }));
      if (calls.length === 1) throw Error("Mock first-attempt failure");
      return response({ image: pngWithDimensions(1536, 1024) });
    } }, () => {}, () => {}),
      sessionId = studio.createLearning(pngWithDimensions(1024, 1024), "Attached wall.png"),
      session = f.store.find("learn_sessions", sessionId);
    f.store.commit(() => { delete session.reference_sha256; });
    const anchor = f.store.saveLearningStyleAnchor(sessionId, { x: .1, y: .1, width: .3, height: .3 }, "wall", "Attached wall", "Mirror the right face."),
      s = scene(f.store, "Reference abbey", "Stone walls beside a chapel."), parent = generatedRevision(f.store, s.id),
      jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", jobId), snapshot = job.style_anchor_snapshot![0];
    assert.equal(snapshot.source_learning_session_id, sessionId);
    assert.equal(snapshot.source_scene_id, "");
    assert.equal(snapshot.source_revision_id, "");
    assert.equal(snapshot.source_sha256, anchor.source_sha256);
    assert.deepEqual(snapshot.bounds, anchor.bounds);
    assert.equal(snapshot.anchor_note, "Mirror the right face.");
    assert.equal(job.references[0].role, "Parent image");
    assert.ok(job.references.findIndex((reference) => reference.id === anchor.id) > job.references.findIndex((reference) => /master/i.test(reference.role)));
    assert.match(calls[0], /STYLE ANCHOR — wall:/);
    assert.match(calls[0], /Mirror the right face\./);
    const tileScene = f.store.createScene({ title: "Reference wall tiles", brief: "A connected wall tile sheet.", tags: [], aspect: "1024x1024" });
    f.store.commit(() => Object.assign(tileScene, { walls: {
      source_scene_id: s.id, source_revision_id: parent.id, source_sha256: parent.sha256,
      points: [{ x: .2, y: .2 }, { x: .4, y: .2 }, { x: .4, y: .4 }],
      crop: { x: 100, y: 100, width: 300, height: 300 }, description: "limestone", layout: "wall-cardinal-16-v1",
    } }));
    const tileJob = studio.prepare({ sceneId: tileScene.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.equal(tileJob.style_anchor_snapshot?.[0].source_learning_session_id, sessionId);
    assert.match(tileJob.prompt, /WALL STYLE ANCHOR/);
    assert.match(tileJob.prompt, /Mirror the right face\./);
    f.store.removeStyleAnchor(anchor.id);
    fs.unlinkSync(session.reference_path);
    studio.runJob(jobId);
    await studio.pending;
    assert.equal(calls.length, 2);
    assert.equal(calls[1], calls[0]);
    assert.equal(job.state, "imported");
  } finally { f.close(); }
});
