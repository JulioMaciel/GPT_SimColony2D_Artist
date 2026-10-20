import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_WEIGHTS, normalizeWeights } from "../src/shared/art";
import { GEOMETRY_DIRECTION_PARAMETERS } from "../src/shared/direction-parameters";
import { normalizeCreatureWeights } from "../src/shared/creatures";
import { previewGridLines, normalizePreviewGrid, previewSmoothing } from "../src/shared/preview";
import { HORIZONTAL_WALL_FEATURES, WALL_FEATURES, wallTargetSpec, visualTargetRequirements, usesWallSideTarget } from "../src/shared/wall-target";
import { directionParameterInstructions } from "../src/main/direction-parameters";
import { LibraryStore, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { parseCorrectionReview } from "../src/main/corrections";
import type { AnnotationSnapshot } from "../src/shared/types";
import type { Provider } from "../src/main/provider";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
const wall = (comment: string): AnnotationSnapshot => ({ id: "wall", revision_id: "parent", comment, instruction: comment, status: "ready", turns: [] });

test("geometry controls inherit in legacy settings and never enter creature weights", () => {
  assert.equal(GEOMETRY_DIRECTION_PARAMETERS.length, 9);
  const old = normalizeWeights({ outlines: 62 });
  for (const { key } of GEOMETRY_DIRECTION_PARAMETERS) {
    assert.equal(old[key], 0);
    assert.equal(normalizeCreatureWeights({ [key]: 12 })[key], undefined);
  }
  assert.equal(old.lighting_direction, 0);
  assert.equal(normalizeWeights({ lighting_direction: 4 }).lighting_direction, 4);
  for (const bad of [-1, 1.5, 9, NaN, Infinity]) assert.equal(normalizeWeights({ lighting_direction: bad }).lighting_direction, 0);
});

test("lighting direction is scoped, inactive while inherited, and consistent across all structures", () => {
  const direction = { ...DEFAULT_WEIGHTS, lighting_direction: 4 };
  assert.equal(directionParameterInstructions("scenes", direction), "");
  const active = directionParameterInstructions("scenes", { ...direction, lighting_directionality: 3 });
  assert.match(active, /light direction: from South-east/);
  assert.match(active, /Use the same direction on all structures and orientations/);
  assert.match(active, /No new light sources/);
  assert.doesNotMatch(directionParameterInstructions("scenes", { ...direction, lighting_directionality: -3 }), /light direction: from South-east/);
  assert.equal(directionParameterInstructions("creatures", { ...direction, lighting_directionality: 3 }), "");
});

test("manual grid calibration and preview sampling handle origins, scale and damaged preferences", () => {
  assert.deepEqual(normalizePreviewGrid(), { cell: 32, x: 0, y: 0 });
  assert.deepEqual(normalizePreviewGrid({ cell: 48, x: 7, y: -9 }), { cell: 48, x: 7, y: -9 });
  assert.deepEqual(previewGridLines(100, 7, 32, 1), [7, 39, 71]);
  assert.deepEqual(previewGridLines(100, -9, 32, 1), [23, 55, 87]);
  assert.deepEqual(previewGridLines(256, 7, 32, .1), [7, 135]);
  assert.deepEqual(previewGridLines(100, 0, 0, 1), []);
  assert.deepEqual(previewGridLines(100, 0, 32, 0), []);
  assert.equal(normalizePreviewGrid({ cell: NaN }).cell, 32);
  assert.equal(previewSmoothing("auto", .25), true);
  assert.equal(previewSmoothing("auto", 1), false);
  assert.equal(previewSmoothing("pixels", .25), false);
  assert.equal(previewSmoothing("smooth", 2), true);
});

test("wall targets handle either axis, mixed runs, corners and later human scope changes", () => {
  assert.deepEqual(wallTargetSpec(wall("Show both side faces on vertical walls"))!.required_features, [...WALL_FEATURES]);
  assert.deepEqual(wallTargetSpec(wall("Show both side faces on horizontal walls"))!.required_features, [...HORIZONTAL_WALL_FEATURES]);
  const all = wallTargetSpec(wall("Show opposite wall faces in all orientations, including corners"))!;
  assert.deepEqual(all.axes, ["ns", "ew"]);
  assert.ok(all.required_features.includes("orientation_height_consistency"));
  assert.ok(all.required_features.includes("corner_junction_continuity"));
  assert.equal(all.required_features.length, 8);
  assert.equal(usesWallSideTarget(wall("Show only the north side face of horizontal walls")), false);
  assert.equal(usesWallSideTarget(wall("Remove the horizontal walls")), false);
  assert.equal(usesWallSideTarget(wall("Correct the wall side face")), false);
  assert.equal(usesWallSideTarget(wall("Show the left wall side face")), false);
  assert.equal(usesWallSideTarget(wall("Show both faces on all walls"), "Keep wall geometry unchanged."), false);
  const changed = wallTargetSpec(wall("Show both faces on north-south walls"), "Apply to east-west walls only.")!;
  assert.deepEqual(changed.axes, ["ew"]);
});

test("horizontal and mixed wall repairs freeze per-correction features and cannot hide a missing plane", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-cardinal-"));
  const store = new LibraryStore(root, path.resolve("resources"), { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }) });
  try {
    const s = store.createScene({ title: "Cardinal walls", brief: "Walls with open doors.", tags: [], aspect: "1536x1024" });
    const initial = store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "initial", []);
    const parent = store.importResult(initial.id, png);
    const a = store.createAnnotation(s.id, parent.id, [{ x: 0, y: 0 }, { x: .5, y: 0 }, { x: .5, y: .5 }], "Show both wall faces in all orientations and at corners.", png, DEFAULT_WEIGHTS);
    const provider: Provider = { async request() { throw Error("No provider call expected"); } };
    const studio = new Studio(store, provider, () => {}, () => {});
    const job = studio.prepare({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    const targets = visualTargetRequirements(job.references);
    assert.equal(targets.length, 1); assert.equal(targets[0].required_features.length, 8);
    assert.ok(job.references.some((ref) => ref.image_path.endsWith(".png") && ref.wall_targets?.[0].axes.includes("ew")));
    assert.match(job.prompt, /EAST-WEST runs require separate NORTH and SOUTH/);
    const frozen = JSON.parse(fs.readFileSync(path.join(root, "jobs", job.id, "request.json"), "utf8"));
    assert.equal(frozen.references.find((ref: any) => ref.wall_targets)?.wall_targets[0].required_features.length, 8);
    const features = targets[0].required_features.map((name) => ({ name, status: name === "south_lateral_face" ? "unmet" : "satisfied", evidence: "Visible test evidence." }));
    const review = parseCorrectionReview(JSON.stringify({ corrections: [{ annotation_id: a.id, status: "satisfied", evidence: "Claimed overall success", repair_instruction: "", features }] }), [a], targets);
    assert.equal(review.status, "needs_changes");
    assert.equal(review.corrections[0].status, "unmet");
    assert.match(review.corrections[0].repair_instruction, /south lateral face/);
  } finally { store.close(); fs.rmSync(root, { recursive: true, force: true }); }
});
