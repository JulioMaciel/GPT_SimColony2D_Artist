import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildWallLearningReport, writeWallLearningReport } from "../src/main/learning-report";
import type { Annotation, Scene } from "../src/shared/types";

function scene(id: string, created_at: string): Scene {
  return { id, created_at, updated_at: created_at, title: id, brief: "", tags: [], aspect: "1536x1024", accepted_revision_id: "" };
}

function annotation(id: string, scene_id: string, created_at: string, comment: string, extra: Partial<Annotation> = {}): Annotation {
  return {
    id, created_at, scene_id, revision_id: "revision", image_path: "", image_hash: "", points: [], comment,
    status: "completed", region_label: "", guide_path: "", turns: [], instruction: "", slider_targets: {},
    clarifying_question: "", analysis_error: "", base_targets: {}, ...extra,
  };
}

test("wall learning report counts each matching annotation once and groups by scene creation week", () => {
  const scenes = [
    scene("later", "2026-10-20T12:00:00Z"),
    scene("earlier", "2026-10-19T12:00:00Z"),
    scene("zero", "2026-10-22T12:00:00Z"),
  ];
  const annotations = [
    annotation("comment", "earlier", "2026-10-19T13:00:00Z", "Show the WALL faces", {
      global_guide_learning_status: "completed_no_change", global_rule_review_decision: "covered",
      turns: [{ role: "user", text: "Please keep the wall faces visible." }],
    }),
    annotation("turn", "later", "2026-10-20T13:00:00Z", "Make it less blocky", {
      turns: [{ role: "assistant", text: "wall" }, { role: "user", text: "The walls should follow the grid." }],
      global_guide_learning_status: "completed", global_rule_review_decision: "add",
    }),
    annotation("not-user-turn", "later", "2026-10-20T14:00:00Z", "Refine this", {
      turns: [{ role: "assistant", text: "wall" }],
    }),
    annotation("whole-word", "later", "2026-10-20T15:00:00Z", "Draw a firewall texture", {}),
    annotation("orphan", "missing", "2026-10-20T16:00:00Z", "Keep the wall low", {
      global_guide_learning_status: "completed_no_change", global_rule_review_decision: "unchanged",
    }),
  ];

  const report = buildWallLearningReport({ scenes, annotations }, "fixture-hash", "2026-10-23T00:00:00Z");
  assert.deepEqual(report.byScene.map((item) => item.scene_id), ["earlier", "later", "zero"]);
  assert.deepEqual(report.byScene.map((item) => item.wall_notes), [1, 1, 0]);
  assert.equal(report.totals.wall_notes, 3);
  assert.equal(report.totals.scenes_with_wall_notes, 2);
  assert.equal(report.totals.completed_no_change, 2);
  assert.equal(report.totals.unmatched_wall_notes, 1);
  assert.deepEqual(report.totals.review_decisions, { covered: 1, add: 1, unchanged: 1 });
  assert.equal(report.byWeek.length, 1);
  assert.equal(report.byWeek[0].scenes_created, 3);
  assert.ok(Math.abs(report.byWeek[0].wall_notes_per_scene - 2 / 3) < 0.001);
  assert.equal(report.byScene[0].review_decisions.covered, 1);
  assert.equal(report.byScene[2].wall_notes, 0);
});

test("wall learning report reads a manifest, writes outside the library and verifies it stayed unchanged", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wall-learning-report-"));
  const libraryRoot = path.join(root, "library");
  const output = path.join(root, "report");
  fs.mkdirSync(libraryRoot, { recursive: true });
  const source = path.join(libraryRoot, "library.json");
  fs.writeFileSync(source, JSON.stringify({ scenes: [scene("a", "2026-10-19T00:00:00Z")],
    annotations: [annotation("n", "a", "2026-10-19T01:00:00Z", "Walls please")] }), "utf8");
  const before = fs.readFileSync(source);
  try {
    const result = writeWallLearningReport(source, output);
    assert.equal(result.report.sourceManifestReadOnlyVerified, true);
    assert.equal(result.report.totals.wall_notes, 1);
    assert.equal(fs.readFileSync(source).equals(before), true);
    assert.equal(fs.existsSync(result.jsonPath), true);
    assert.match(fs.readFileSync(result.markdownPath, "utf8"), /1 wall-related note across 1 scene/);
    assert.throws(() => writeWallLearningReport(source, path.join(libraryRoot, "report")), /outside the production library/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
