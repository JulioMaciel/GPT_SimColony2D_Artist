import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CREATURE_WEIGHTS } from "../src/shared/creatures";
import { LibraryStore, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { defaultRandomOptions } from "../src/shared/random-options";
import type { GenerateInput, Job, Weights } from "../src/shared/types";

const fixture = JSON.parse(fs.readFileSync(path.resolve("tests/fixtures/blacksmith-torso-boundary/repair-case.json"), "utf8"));
const resources = path.resolve("resources");
const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9lSAAAAAASUVORK5CYII=", "base64");
function image(width: number, height: number) {
  const bytes = Buffer.from(onePixelPng);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}
const codec: ImageCodec = { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }) };

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "control-intent-"));
  const store = new LibraryStore(root, resources, codec);
  const scene = store.createCreature({ kind: "pawn", species: "human", gender: "female", profession: "blacksmith" }, defaultRandomOptions());
  const parentTargets = { ...CREATURE_WEIGHTS, ...fixture.effective_controls } as Weights;
  const rootJob = store.prepare(scene.id, "", parentTargets, "", "synthetic blacksmith parent", []);
  const parent = store.importResult(rootJob.id, image(768, 512));
  const annotation = store.createAnnotation(scene.id, parent.id,
    [{ x: .2, y: .2 }, { x: .45, y: .2 }, { x: .45, y: .7 }, { x: .2, y: .7 }],
    fixture.original_comment, image(768, 512), parentTargets);
  store.commit(() => { annotation.status = "ready"; annotation.instruction = fixture.interpreted_instruction; });
  const targets = { ...parentTargets,
    ...Object.fromEntries(fixture.selected_control_changes.map((control: any) => [control.control_key, control.selected_value])) } as Weights;
  const studio = new Studio(store, { async request() { throw Error("No provider request expected"); } }, () => {}, () => {});
  const input: GenerateInput = { sceneId: scene.id, parentId: parent.id, targets,
    note: fixture.original_comment, annotationIds: [annotation.id] };
  return { root, store, scene, parent, annotation, targets, studio, input,
    close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

function controlKeys(job: Job) {
  return (job.control_requests || []).filter((request) => request.id.startsWith("control-")).map((request) => request.control_key).sort();
}

test("blacksmith correction associates Interior-line emphasis and freezes selected, submitted, and deferred values", () => {
  const f = setup();
  try {
    const job = f.studio.prepare(f.input);
    assert.deepEqual(controlKeys(job), []);
    assert.deepEqual(job.deferred_controls?.map((control) => control.control_key).sort(), ["accent_colors", "interior_lines", "ornament", "texture"]);
    for (const selected of fixture.selected_control_changes) {
      assert.equal(job.control_intent?.selected_targets[selected.control_key], selected.selected_value);
      const entry = job.control_intent?.controls.find((item) => item.control_key === selected.control_key);
      assert.ok(entry);
      assert.equal(entry.selected_value, selected.selected_value);
      assert.equal(entry.disposition, "deferred");
    }
    const lines = job.control_intent!.controls.find((item) => item.control_key === "interior_lines")!;
    assert.equal(lines.relationship, "direct");
    assert.equal(lines.disposition, "deferred");
    assert.deepEqual(lines.annotation_ids, [f.annotation.id]);
    assert.equal(job.targets.interior_lines, -5);
    assert.deepEqual(Object.fromEntries((job.deferred_controls || []).map((item) => [item.control_key, job.targets[item.control_key]])), {
      texture: 15, ornament: 25, interior_lines: -5, accent_colors: 5,
    });

    const revision = f.store.importResult(job.id, image(768, 512));
    const exported = f.store.exportRevision(revision.id, path.join(f.root, "blacksmith.png"));
    const metadata = JSON.parse(fs.readFileSync(`${exported}.json`, "utf8"));
    assert.deepEqual(metadata.control_intent.selected_targets, job.control_intent!.selected_targets);
    assert.deepEqual(metadata.control_intent.submitted.map((control: any) => control.control_key).sort(), []);
    assert.deepEqual(metadata.control_intent.deferred.map((control: any) => control.control_key).sort(), ["accent_colors", "interior_lines", "ornament", "texture"]);
  } finally { f.close(); }
});

test("one slider can be included, all changes can be included, and an explicit defer can be applied later without accumulating", () => {
  const f = setup();
  try {
    f.store.commit(() => { f.annotation.slider_targets.texture = 5; });
    const individual = f.studio.prepare({ ...f.input, controlChoices: { texture: "submit" } });
    assert.deepEqual(controlKeys(individual), ["texture"]);
    assert.equal(individual.control_intent?.controls.find((control) => control.control_key === "texture")?.relationship, "suggested");
    assert.deepEqual(individual.deferred_controls?.map((control) => control.control_key).sort(), ["accent_colors", "interior_lines", "ornament"]);
    const directIncluded = f.studio.prepare({ ...f.input, controlChoices: { interior_lines: "submit" } });
    assert.deepEqual(controlKeys(directIncluded), ["interior_lines"]);

    const all = f.studio.prepare({ ...f.input, includeStyleChanges: true });
    assert.deepEqual(controlKeys(all), ["accent_colors", "interior_lines", "ornament", "texture"]);
    assert.deepEqual(all.deferred_controls || [], []);

    const explicitlyDeferred = f.studio.prepare({ ...f.input, controlChoices: { interior_lines: "defer" } });
    assert.deepEqual(controlKeys(explicitlyDeferred), []);
    assert.deepEqual(explicitlyDeferred.deferred_controls?.map((control) => control.control_key).sort(),
      ["accent_colors", "interior_lines", "ornament", "texture"]);
    assert.equal(explicitlyDeferred.control_intent?.overrides.interior_lines, "defer");

    const first = f.studio.prepare(f.input);
    const firstResult = f.store.importResult(first.id, image(768, 512));
    const later = f.studio.prepare({ ...f.input, parentId: firstResult.id,
      targets: first.control_intent!.selected_targets,
      controlChoices: { interior_lines: "submit", texture: "submit", ornament: "defer", accent_colors: "defer" } });
    const texture = later.control_requests?.find((control) => control.control_key === "texture");
    assert.deepEqual(texture && [texture.from_value, texture.to_value], [15, 5]);
    assert.deepEqual(controlKeys(later), ["interior_lines", "texture"]);
    assert.deepEqual(later.deferred_controls?.map((control) => [control.control_key, control.from_value, control.to_value]).sort(), [
      ["accent_colors", 5, 10], ["ornament", 25, 20],
    ]);
  } finally { f.close(); }
});

test("draft choices survive restart and automatic continuation does not submit deferred sliders", () => {
  const f = setup();
  let reopened: LibraryStore | undefined;
  try {
    const choices = { interior_lines: "defer", texture: "submit", ornament: "defer", accent_colors: "defer" } as const;
    f.store.saveDraft(f.scene.id, f.parent.id, f.targets, fixture.original_comment, [f.annotation.id], "", choices, false);
    f.store.close();
    reopened = new LibraryStore(f.root, resources, codec);
    const saved = reopened.data.refinement_drafts.find((draft) => draft.revision_id === f.parent.id)!;
    assert.deepEqual(saved.control_choices, choices);
    assert.equal(saved.include_style_changes, false);

    const restoredStudio = new Studio(reopened, { async request() { throw Error("No provider request expected"); } }, () => {}, () => {});
    const first = restoredStudio.prepare({ ...f.input, controlChoices: saved.control_choices });
    const revision = reopened.importResult(first.id, image(768, 512));
    const correction: NonNullable<Job["correction_review"]>["corrections"][number] = { annotation_id: f.annotation.id, status: "unmet", evidence: "The boundary remains visible.",
      repair_instruction: "Soften the torso and arm separation.", remaining_regions: [{ x: .2, y: .2, width: .1, height: .2 }],
      progress: { version: 1, outcome: "improved", evidence: "The boundary is less distinct." } };
    reopened.commit(() => {
      first.correction_review = { id: "review-1", created_at: new Date().toISOString(), status: "needs_changes", corrections: [correction],
        assessments: (["overview", "detail"] as const).map((pass) => ({ pass, status: "needs_changes", corrections: [correction], prompt: "frozen" })) };
    });
    const automatic = (restoredStudio as any).nextAutomaticCorrection(first, new AbortController().signal) as Job;
    assert.equal(automatic.parent_id, revision.id);
    assert.deepEqual(controlKeys(automatic), ["texture"]);
    assert.deepEqual(automatic.deferred_controls?.map((control) => control.control_key).sort(), ["accent_colors", "interior_lines", "ornament"]);
    assert.deepEqual(automatic.control_intent?.selected_targets, first.control_intent?.selected_targets);

    const doneWithoutExtraStyleRun = restoredStudio.prepare({ ...f.input, controlChoices: saved.control_choices });
    reopened.importResult(doneWithoutExtraStyleRun.id, image(768, 512));
    reopened.commit(() => {
      doneWithoutExtraStyleRun.correction_review = { id: "passed-review", created_at: new Date().toISOString(), status: "passed", corrections: [] };
    });
    const count = reopened.data.jobs.length;
    const noFollowup = (restoredStudio as any).nextAutomaticCorrection(doneWithoutExtraStyleRun, new AbortController().signal);
    assert.equal(noFollowup, undefined);
    assert.equal(reopened.data.jobs.length, count);
    assert.equal(doneWithoutExtraStyleRun.automatic_correction?.stop_reason, "passed");
  } finally {
    reopened?.close();
    f.close();
  }
});
