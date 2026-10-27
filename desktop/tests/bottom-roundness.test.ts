import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CREATURE_WEIGHTS, normalizeCreatureWeights } from "../src/shared/creatures";
import { creatureFeatureInstruction, mentionsCreatureFeature, persistentCreatureWeights } from "../src/shared/creature-features";
import { controlInstructions, controlSuggestionGuidance } from "../src/main/direction-parameters";
import { pendingControlRequests } from "../src/main/control-outcomes";
import { LibraryStore, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import type { Provider } from "../src/main/provider";
import type { Revision } from "../src/shared/types";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");

test("bottom roundness inherits older artwork, bounds shape targets and stays local on ordinary saves", () => {
  assert.equal(normalizeCreatureWeights({}).bottom_roundness, 0);
  for (const [raw, expected] of [[-10, 0], [Infinity, 0], [NaN, 0], [1.4, 1], [49.8, 50], [1001, 100]])
    assert.equal(normalizeCreatureWeights({ bottom_roundness: raw }).bottom_roundness, expected);
  const edited = { ...CREATURE_WEIGHTS, bottom_roundness: 100, body_height: 60 };
  const saved = persistentCreatureWeights({ ...CREATURE_WEIGHTS, bottom_roundness: 50 }, edited);
  assert.equal(saved.bottom_roundness, 50);
  assert.equal(saved.body_height, 60);
  assert.equal(edited.bottom_roundness, 100);
});

test("low, mid and high are absolute lower-contour targets independent of proportions", () => {
  for (const [value, shape] of [[1, /almost flat base/], [50, /moderately rounded bowl/], [100, /deeply rounded U-shaped/]] as const) {
    const instruction = creatureFeatureInstruction("bottom_roundness", value);
    assert.match(instruction, shape);
    assert.match(instruction, /without accumulating rounding/);
    assert.match(instruction, /Preserve Head size, Body height, body width, lowest body anchor, waist position/);
    assert.match(instruction, /north, east and south/);
    assert.match(instruction, /equipment-only sheets.*preserve garment anchors and empty cells/);
    const targets = { ...CREATURE_WEIGHTS, bottom_roundness: value };
    const direction = controlInstructions("creatures", targets, CREATURE_WEIGHTS);
    assert.match(direction, new RegExp(`Bottom roundness = ${value}:`));
    assert.doesNotMatch(direction, /- Body height:|- Head size:/);
    assert.equal(controlInstructions("creatures", targets, targets), "");
  }
  for (const value of [25, 75]) assert.match(creatureFeatureInstruction("bottom_roundness", value), /interpolate between these shapes/);
  const inherit = creatureFeatureInstruction("bottom_roundness", 0);
  assert.match(inherit, /preserve the Parent or Source lower contour/);
  assert.match(inherit, /without flattening.*zero never removes the body/);
  assert.match(controlSuggestionGuidance("creatures"), /bottom_roundness .*integer from 0 to 100/);
  assert.doesNotMatch(controlSuggestionGuidance("scenes"), /bottom_roundness/);
});

test("roundness changes and inherit resets participate in control review and submission scope", () => {
  const parent: Revision = { id: "parent", created_at: "2026-10-27T12:00:00Z", scene_id: "scene", parent_id: "", job_id: "",
    status: "accepted", image_path: "", thumbnail_path: "", targets: { ...CREATURE_WEIGHTS, bottom_roundness: 50 },
    prompt: "", guide_ids: [], reference_ids: [], sha256: "", width: 768, height: 512 };
  for (const value of [0, 1, 100]) {
    const requests = pendingControlRequests("creatures", { ...parent.targets, bottom_roundness: value }, parent);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].control_key, "bottom_roundness");
    assert.equal(requests[0].from_value, 50);
    assert.equal(requests[0].to_value, value);
    assert.match(requests[0].instruction, new RegExp(`Bottom roundness = ${value}`));
  }
  const selected = { ...parent.targets, bottom_roundness: 100, body_height: 60 };
  assert.doesNotMatch(controlInstructions("creatures", selected, parent.targets, { keys: ["body_height"] }), /Bottom roundness =/);
});

test("roundness persists through requests, versions, drafts, derived assets, exports and restart; promotion is explicit", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-roundness-"));
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  const provider: Provider = { async request() { return { responseId: "roundness-test", text: "", image: png, usage: {}, imageUsage: {}, revisedPrompt: "" }; } };
  try {
    const scene = store.createCreature({ kind: "pawn", species: "wood-elf", gender: "female" });
    const guide = store.guide("creature")!;
    const targets = { ...CREATURE_WEIGHTS, bottom_roundness: 100 };
    const studio = new Studio(store, provider, () => {}, () => {});
    const id = studio.generate({ sceneId: scene.id, parentId: "", targets, note: "", annotationIds: [] });
    await studio.pending;
    const job = store.find("jobs", id), revision = store.revision(job.result_revision_id);
    assert.equal(job.state, "imported");
    assert.equal(job.targets.bottom_roundness, 100);
    assert.match(job.prompt, /Bottom roundness = 100: use a deeply rounded U-shaped base/);
    assert.match(job.prompt, /zero-valued presence features/);
    assert.equal(store.guide("creature")!.id, guide.id);
    const same = studio.prepare({ sceneId: scene.id, parentId: revision.id, targets, note: "", annotationIds: [] });
    assert.match(same.prompt, /Bottom roundness = 100:/);
    const reset = studio.prepare({ sceneId: scene.id, parentId: revision.id, targets: CREATURE_WEIGHTS, note: "", annotationIds: [] });
    assert.match(reset.prompt, /Bottom roundness = 0 \(Current \/ inherit\): preserve the Parent or Source lower contour/);
    assert.equal(reset.control_requests?.[0].control_key, "bottom_roundness");
    const deferred = studio.prepare({ sceneId: scene.id, parentId: revision.id, targets: { ...targets, bottom_roundness: 1 }, note: "", annotationIds: [], controlChoices: { bottom_roundness: "defer" } });
    assert.equal(deferred.targets.bottom_roundness, 100);
    assert.equal(deferred.deferred_controls?.[0].to_value, 1);
    assert.doesNotMatch(deferred.prompt, /Bottom roundness = 1:/);
    store.saveDraft(scene.id, revision.id, { ...targets, bottom_roundness: 50 }, "Mid trial", []);
    for (const asset of ["body", "equipment", "opposite"] as const) {
      const derived = store.deriveCreature(revision.id, asset);
      const request = studio.prepare({ sceneId: derived.id, parentId: "", targets: revision.targets, note: "", annotationIds: [] });
      assert.equal(request.targets.bottom_roundness, 100);
      assert.match(request.prompt, /Bottom roundness = 100:/);
    }
    const file = store.exportRevision(revision.id, path.join(root, "roundness.png"));
    assert.equal(JSON.parse(fs.readFileSync(file + ".json", "utf8")).revision_snapshot.targets.bottom_roundness, 100);
    const promoted = store.promoteCreatureFeatures(scene.id, targets);
    assert.match(promoted.text, /Bottom roundness = 100:/);
    const updated = store.promoteCreatureFeatures(scene.id, { ...targets, bottom_roundness: 0 });
    assert.equal(updated.text.match(/creature-feature-defaults:start/g)?.length, 1);
    assert.match(updated.text, /Bottom roundness = 0 \(Current \/ inherit\)/);
    assert.doesNotMatch(updated.text, /Bottom roundness = 100:/);
    assert.equal(store.revision(revision.id).targets.bottom_roundness, 100);
    store.close();
    const reopened = new LibraryStore(root, path.resolve("resources"), codec);
    try {
      assert.equal(reopened.revision(revision.id).targets.bottom_roundness, 100);
      assert.equal(reopened.data.refinement_drafts.find((draft) => draft.scene_id === scene.id)!.targets.bottom_roundness, 50);
    } finally { reopened.close(); }
  } finally { store.close(); fs.rmSync(root, { recursive: true, force: true }); }
});

test("bottom-shape learning stays per-art without blocking unrelated face or drawing style", () => {
  for (const text of ["Increase bottom roundness.", "Use a deeply rounded bottom.", "Use a deep U-shaped base.", "Make the lower contour flatter."])
    assert.equal(mentionsCreatureFeature(text), true, text);
  for (const text of ["Use rounder facial planes.", "Use clean hand-inked contours.", "Use broad matte color areas."])
    assert.equal(mentionsCreatureFeature(text), false, text);
});
