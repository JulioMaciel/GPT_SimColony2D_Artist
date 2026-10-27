import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { highlightBounds, highlightCellSize, highlightTileAt, resizeHighlightTiles, validHighlightRegions } from "../src/shared/highlight-grid";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { sameCorrection } from "../src/shared/corrections";
import { LibraryStore, pngHeader, type ImageCodec } from "../src/main/library";
import { correctionRequests } from "../src/main/prompts";
import { Studio } from "../src/main/studio";
import { composeTerrain } from "../src/main/terrain";
import { composePaths } from "../src/main/paths";
import { composeWalls } from "../src/main/walls";

test("highlight cells have uniform source-pixel sizes and clip at non-square image edges", () => {
  assert.equal(highlightCellSize(1024, 1024), 64);
  assert.equal(highlightCellSize(256, 256), 16);
  assert.equal(highlightCellSize(1024, 1024, 1), 8);
  assert.equal(highlightCellSize(1024, 1024, 10000), 1024);
  assert.equal(highlightTileAt({ x: -.01, y: .5 }, 100, 70, 32), undefined);
  assert.equal(highlightTileAt({ x: 1, y: .5 }, 100, 70, 32), undefined);
  assert.deepEqual(highlightTileAt({ x: .99, y: .99 }, 100, 70, 32),
    { x: .96, y: 64 / 70, width: .04, height: 6 / 70 });
});

test("wheel resizing preserves separate selected areas, subdivides cells, and merges overlaps", () => {
  const tiles = [{ x: .125, y: .125, width: .125, height: .125 }, { x: .75, y: .75, width: .125, height: .125 }];
  const finer = resizeHighlightTiles(tiles, 256, 256, 16);
  assert.equal(finer.length, 8);
  assert.deepEqual(highlightBounds(finer), highlightBounds(tiles));
  assert.ok(finer.every((tile) => tile.x < .25 && tile.y < .25 || tile.x >= .75 && tile.y >= .75));
  assert.deepEqual(resizeHighlightTiles(finer, 256, 256, 32), tiles);
  assert.equal(resizeHighlightTiles(finer, 256, 256, 256).length, 1);
});

test("resizing an entire odd-sized image covers every new edge cell exactly once", () => {
  const whole = [{ x: 0, y: 0, width: 1, height: 1 }];
  const coarse = resizeHighlightTiles(whole, 333, 197, 16);
  const fine = resizeHighlightTiles(coarse, 333, 197, 8);
  assert.equal(fine.length, Math.ceil(333 / 8) * Math.ceil(197 / 8));
  assert.equal(new Set(fine.map((tile) => `${tile.x}:${tile.y}`)).size, fine.length);
  assert.ok(validHighlightRegions(fine));
  assert.deepEqual(highlightBounds(fine), highlightBounds(whole));
  const area = fine.reduce((sum, tile) => sum + tile.width * tile.height, 0);
  assert.ok(Math.abs(area - 1) < 1e-9);
});

test("invalid selected tiles are rejected", () => {
  assert.equal(validHighlightRegions([]), false);
  assert.equal(validHighlightRegions([{ x: .9, y: 0, width: .2, height: .1 }]), false);
  assert.equal(validHighlightRegions([{ x: 0, y: 0, width: 0, height: .1 }]), false);
  assert.equal(validHighlightRegions([{ x: NaN, y: 0, width: .1, height: .1 }]), false);
});

test("disconnected tiles survive library reopening and frozen requests without merging different selections", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "highlight-grid-"));
  const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
  image.writeUInt32BE(1024, 16); image.writeUInt32BE(1024, 20);
  const codec: ImageCodec = { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }), crop: (bytes) => bytes,
    terrain: (bytes) => bytes, paths: (bytes) => bytes, walls: (bytes) => bytes, pathTemplate: () => image, wallTemplate: () => image };
  let store = new LibraryStore(root, path.resolve("resources"), codec);
  try {
    const scene = store.createScene({ title: "Grid test", brief: "A courtyard", tags: [], aspect: "1024x1024" });
    const parentJob = store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", "Fixture parent", []);
    const parent = store.importResult(parentJob.id, image);
    const regions = [{ x: .125, y: .125, width: .0625, height: .0625 }, { x: .75, y: .75, width: .0625, height: .0625 }];
    const points = highlightBounds(regions);
    const annotation = store.createAnnotation(scene.id, parent.id, points, "Change only these tiles", image, DEFAULT_WEIGHTS, regions);
    assert.deepEqual(annotation.regions, regions);
    assert.equal(store.createAnnotation(scene.id, parent.id, points, annotation.comment, image, DEFAULT_WEIGHTS, regions).id, annotation.id);
    const filled = [{ x: .125, y: .125, width: .6875, height: .6875 }];
    const other = store.createAnnotation(scene.id, parent.id, points, annotation.comment, image, DEFAULT_WEIGHTS, filled);
    assert.notEqual(other.id, annotation.id);
    assert.equal(sameCorrection(annotation, { ...annotation, regions: filled }), false);
    assert.throws(() => store.createAnnotation(scene.id, parent.id, points, "Invalid", image, DEFAULT_WEIGHTS, [regions[0]]), /selected tiles/);
    store.commit(() => { annotation.status = "ready"; annotation.instruction = annotation.comment; other.excluded_from_refinement = true; });
    const studio = new Studio(store, { async request() { throw Error("No provider calls expected"); } }, () => {}, () => {});
    const job = studio.prepare({ sceneId: scene.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [annotation.id] });
    assert.deepEqual(job.annotation_snapshots![0].regions, regions);
    assert.deepEqual(correctionRequests(job.annotation_snapshots!)[0].selected_tiles, regions);
    assert.match(job.prompt, /gaps are not selected/);
    for (const kind of ["terrain", "paths", "walls"] as const) {
      const derived = kind === "terrain" ? store.deriveTerrain(parent.id, points, image, "Selected ground", regions)
        : kind === "paths" ? store.derivePaths(parent.id, points, image, "Selected path", regions)
        : store.deriveWalls(parent.id, points, image, "Selected wall", regions);
      assert.deepEqual(derived[kind]!.regions, regions);
      const compose = kind === "terrain" ? composeTerrain : kind === "paths" ? composePaths : composeWalls;
      assert.match(compose(derived, undefined, DEFAULT_WEIGHTS, "", [], []), /selected tiles \(gaps are unselected\)/);
    }
    store.close();
    store = new LibraryStore(root, path.resolve("resources"), codec);
    assert.deepEqual(store.find("annotations", annotation.id).regions, regions);
    assert.deepEqual(store.find("jobs", job.id).annotation_snapshots![0].regions, regions);
  } finally {
    store.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
