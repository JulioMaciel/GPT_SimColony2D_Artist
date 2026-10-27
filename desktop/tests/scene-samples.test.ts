import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, hash, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { SCENE_SAMPLES, SCENE_SAMPLE_ROLE, sceneSampleCost, validateSceneSampleIds } from "../src/shared/scene-samples";
import { ENVIRONMENT_REFERENCE_DIRECTION, LEGACY_CHARACTER_DIRECTION, isMasterReference, referencesForScene, sentDrawingReferences } from "../src/shared/reference-policy";

const resources = path.resolve("resources");
const codec = { inspect(bytes: Buffer) { return { ...pngHeader(bytes), thumbnail: bytes }; } };
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "scene-samples-test-"));
  const store = new LibraryStore(root, resources, codec);
  const studio = new Studio(store, { async request() { throw Error("Offline test"); } }, () => {}, () => {});
  const scene = store.createScene({ title: "Abbey", brief: "Medieval stone rooms and rocks", tags: [], aspect: "1536x1024" });
  const input = { sceneId: scene.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] };
  return { root, store, studio, scene, input, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}
test("all seven optimized assets match their catalog and selection rejects unknown or duplicate IDs", () => {
  assert.equal(SCENE_SAMPLES.length, 7);
  for (const sample of SCENE_SAMPLES) {
    const bytes = fs.readFileSync(path.join(resources, "references", "scene_samples", sample.file));
    assert.deepEqual(pngHeader(bytes), { width: sample.width, height: sample.height });
    assert.equal(bytes.length, sample.bytes);
  }
  assert.deepEqual(validateSceneSampleIds(["scene-sample-7", "scene-sample-4"]), ["scene-sample-4", "scene-sample-7"]);
  for (const invalid of [null, "scene-sample-1", ["../file"], ["scene-sample-1", "scene-sample-1"], [4]])
    assert.throws(() => validateSceneSampleIds(invalid), /seven available/);
  assert.deepEqual(sceneSampleCost([]), { low: 0, high: 0 });
  const a = sceneSampleCost(["scene-sample-4"]), b = sceneSampleCost(["scene-sample-7"]), both = sceneSampleCost(["scene-sample-4", "scene-sample-7"]);
  assert.ok(Math.abs(both.low - a.low - b.low) < 1e-12);
  assert.ok(Math.abs(both.high - a.high - b.high) < 1e-12);
});
test("selected samples are scoped, frozen into the job, and excluded from baseline and creature requests", () => {
  const f = setup();
  try {
    const job = f.studio.prepare({ ...f.input, sceneSampleIds: ["scene-sample-4", "scene-sample-7"], promptExperiment: "stable-prefix/v1" });
    const refs = job.references.filter((ref) => ref.role === SCENE_SAMPLE_ROLE);
    assert.equal(job.references.some(isMasterReference), false);
    assert.doesNotMatch(job.prompt, /Match the master character sheet|Translate its layered garments/);
    assert.deepEqual(refs.map((ref) => ref.sample_id), ["scene-sample-4", "scene-sample-7"]);
    assert.deepEqual(job.scene_snapshot.scene_sample_ids, ["scene-sample-4", "scene-sample-7"]);
    assert.deepEqual(f.scene.scene_sample_ids, job.scene_snapshot.scene_sample_ids);
    for (const ref of refs) {
      assert.ok(ref.image_path.startsWith(path.join(f.root, "jobs", job.id, "references")));
      assert.equal(hash(fs.readFileSync(ref.image_path)), ref.sha256);
      assert.ok(ref.sample_note);
    }
    assert.match(job.prompt, /SELECTED SCENE STYLE SAMPLES/);
    assert.match(job.prompt, /Do not copy the layout, characters, roofed buildings/);
    assert.match(job.prompt, /connected geological masses/);
    assert.equal(f.store.data.references.some((ref) => ref.role === SCENE_SAMPLE_ROLE), false);
    const baseline = f.studio.prepare({ ...f.input, sceneSampleIds: [] });
    assert.equal(baseline.references.some((ref) => ref.role === SCENE_SAMPLE_ROLE), false);
    assert.doesNotMatch(baseline.prompt, /SELECTED SCENE STYLE SAMPLES/);
    const creature = f.store.createCreature({ kind: "pawn", species: "human", gender: "male", profession: "blacksmith" });
    assert.throws(() => f.studio.prepare({ ...f.input, sceneId: creature.id, sceneSampleIds: ["scene-sample-4"] }), /fresh environment/);
    const creatureJob = f.studio.prepare({ ...f.input, sceneId: creature.id, promptExperiment: "stable-prefix/v1" });
    assert.equal(creatureJob.references.filter(isMasterReference).length, 1);
    assert.equal(creatureJob.references.some((ref) => ref.role === SCENE_SAMPLE_ROLE), false);
    assert.ok(creatureJob.prompt_structure?.version === 4);
    if (creatureJob.prompt_structure?.version === 4)
      assert.equal(creatureJob.prompt_structure.payload_identity.stable.references.length, 1);
  } finally { f.close(); }
});
test("legacy guide migration creates one new version without rewriting saved requests or creature guidance", () => {
  const f = setup();
  let reopened: LibraryStore | undefined;
  try {
    const legacyText = `Scene guide\n${LEGACY_CHARACTER_DIRECTION}\nKeep my custom moss palette.`;
    const old = f.store.guide()!;
    f.store.commit(() => { old.text = legacyText; }); // Simulate an existing installation.
    const original = f.store.prepare(f.scene.id, "", DEFAULT_WEIGHTS, "", "Historical master-based prompt", f.store.data.references);
    const historical = JSON.stringify(original);
    const creature = f.store.createCreature({ kind: "pawn", species: "human", gender: "male", profession: "blacksmith" });
    const creatureGuide = f.store.guide("creature")!.text;
    f.store.close();
    reopened = new LibraryStore(f.root, resources, codec);
    const current = reopened.guide()!;
    assert.notEqual(current.id, old.id);
    assert.equal(current.parent_id, old.id);
    assert.equal(current.text, `Scene guide\n${ENVIRONMENT_REFERENCE_DIRECTION}\nKeep my custom moss palette.`);
    assert.equal(reopened.data.guides.find((g) => g.id === old.id)!.text, legacyText);
    assert.equal(JSON.stringify(reopened.find("jobs", original.id)), historical);
    assert.equal(reopened.guide("creature")!.text, creatureGuide);
    for (const variant of [f.scene, { ...f.scene, terrain: {} }, { ...f.scene, paths: {} }, { ...f.scene, walls: {} }])
      assert.equal(referencesForScene(reopened.data.references, variant as typeof f.scene).some(isMasterReference), false);
    assert.equal(referencesForScene(reopened.data.references, creature).some(isMasterReference), true);
    assert.equal(sentDrawingReferences(reopened.find("jobs", original.id)).some(isMasterReference), true);
    const count = reopened.data.guides.length;
    reopened.close();
    reopened = new LibraryStore(f.root, resources, codec);
    assert.equal(reopened.data.guides.length, count);
  } finally { reopened?.close(); f.close(); }
});
test("refinements inherit frozen parent samples after a new baseline changes the scene selection", () => {
  const f = setup();
  try {
    const first = f.studio.prepare({ ...f.input, sceneSampleIds: ["scene-sample-4"] });
    const parent = f.store.importResult(first.id, fs.readFileSync(path.resolve("tests/fixtures/stronghold-ruins.png")), true);
    f.studio.prepare({ ...f.input, sceneSampleIds: [] });
    assert.deepEqual(f.scene.scene_sample_ids, []);
    const branch = f.studio.prepare({ ...f.input, parentId: parent.id, note: "Keep the rooms." });
    const inherited = branch.references.filter((ref) => ref.role === SCENE_SAMPLE_ROLE);
    assert.equal(inherited.length, 1);
    assert.equal(inherited[0].sha256, first.references.find((ref) => ref.role === SCENE_SAMPLE_ROLE)!.sha256);
    assert.deepEqual(branch.scene_snapshot.scene_sample_ids, ["scene-sample-4"]);
    assert.throws(() => f.studio.prepare({ ...f.input, parentId: parent.id, sceneSampleIds: [] }), /parent's samples/);
  } finally { f.close(); }
});
test("failed requests retry exactly the frozen sample payload after selection changes and library reopen", async () => {
  const f = setup();
  const sent: string[] = [];
  const provider = { async request(input: unknown[]) { sent.push(JSON.stringify(input)); throw Error("Simulated failure"); } };
  let reopened: LibraryStore | undefined;
  try {
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ ...f.input, sceneSampleIds: ["scene-sample-2", "scene-sample-7"] });
    await studio.pending;
    assert.equal(sent.length, 1);
    assert.match(sent[0], /SCENE STYLE SAMPLE — 2\. Clean interiors/);
    assert.match(sent[0], /SCENE STYLE SAMPLE — 7\. Rock formation/);
    f.store.commit(() => { f.scene.scene_sample_ids = []; });
    f.store.close();
    reopened = new LibraryStore(f.root, resources, codec);
    const retry = new Studio(reopened, provider, () => {}, () => {});
    retry.runJob(jobId);
    await retry.pending;
    assert.equal(sent.length, 2);
    assert.equal(sent[1], sent[0]);
  } finally { reopened?.close(); f.close(); }
});
