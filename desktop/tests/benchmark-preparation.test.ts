import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateArtConfiguration, conditionTargets, directionConditions, auditPreparedPrompt } from "../tools/benchmark-preparation";
import { loadHistoricalComposer } from "../tools/historical-composer";
import { LibraryStore, pngHeader } from "../src/main/library";
import { DEFAULT_WEIGHTS } from "../src/shared/art";

const configuration = (name: string) => JSON.parse(fs.readFileSync(path.resolve(`tools/art-benchmark-${name}.config.json`), "utf8"));

test("parent pilots budget genuine setup images and express both directions relative to the saved parent", () => {
  const config = configuration("parent-controls");
  validateArtConfiguration(config);
  assert.equal(config.maximum_paid_image_calls, 10);
  for (const c of config.cases) {
    const parent = { targets: { ...DEFAULT_WEIGHTS, ...c.setup_parent.targets } };
    const unchanged = conditionTargets(c, config.conditions[0], parent);
    const adjusted = conditionTargets(c, config.conditions[1], parent);
    assert.equal(unchanged.shading, parent.targets.shading);
    assert.equal(adjusted.shading, 15);
    const expected = directionConditions(config, c);
    const values = { unchanged: unchanged.shading, adjusted: adjusted.shading };
    assert.ok(values[expected.lower as keyof typeof values] < values[expected.higher as keyof typeof values]);
  }
  assert.throws(() => validateArtConfiguration({ ...config, maximum_paid_image_calls: 8 }), /Budget setup parents/);
  const mixed = structuredClone(config); mixed.conditions[0].composer_ref = "eed2927";
  assert.throws(() => validateArtConfiguration(mixed), /current composer/);
  const bad = structuredClone(config); bad.cases[0].id = "../escape";
  assert.throws(() => validateArtConfiguration(bad), /without paths/);
});

test("historical Phase 3 preparers retain matched references and controls while freezing different request structures", (context) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-composer-test-"));
  context.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const versions = ["eed2927", "4a869a1"].map((ref) => loadHistoricalComposer(ref, path.join(folder, "sources")));
  assert.equal(versions[0].provenance.control_contract_sha256, versions[1].provenance.control_contract_sha256);
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(path.join(folder, "library"), path.resolve("resources"), codec);
  context.after(() => store.close());
  store.saveGuide("Preserve cardinal stone walls and clean material shapes.", "global", "");
  const scene = store.createScene({ title: "Matched", brief: "A roofless stone courtyard beside a marsh", tags: [], aspect: "1536x1024" });
  const offline = { async request() { throw Error("Historical preparation must not call a provider"); } };
  const jobs = versions.map((version) => new version.Studio(store, offline, () => {}, () => {}).prepare({
    sceneId: scene.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "Preserve the crossing", annotationIds: [],
  }));
  assert.deepEqual(jobs[0].targets, jobs[1].targets);
  assert.deepEqual(jobs[0].references.map((r: any) => [r.role, r.sha256]), jobs[1].references.map((r: any) => [r.role, r.sha256]));
  assert.equal(jobs[0].prompt_structure, undefined);
  assert.equal(jobs[1].prompt_structure.version, 3);
  assert.match(jobs[1].prompt_structure.user_content, /Preserve the crossing/);
  assert.ok(versions[0].generationInstructions.length > 0);
  assert.equal(auditPreparedPrompt(jobs[0]).structure_version, null);
  assert.equal(auditPreparedPrompt(jobs[1]).structure_version, 3);
  assert.deepEqual(auditPreparedPrompt(jobs[0]).reference_roles, auditPreparedPrompt(jobs[1]).reference_roles);
  assert.throws(() => loadHistoricalComposer("main", folder), /explicit historical commit/);
  const frozenFile = path.join(folder, "sources", versions[0].provenance.commit, "desktop/src/main/studio.ts");
  fs.appendFileSync(frozenFile, "\n// changed\n");
  assert.throws(() => loadHistoricalComposer("eed2927", path.join(folder, "sources")), /source changed/);
});
