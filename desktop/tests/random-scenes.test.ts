import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseRandomSceneSetting } from "../src/main/random-scenes";
import { SETTINGS } from "../src/shared/art";
import type { Library, Revision, Scene } from "../src/shared/types";

type History = Pick<Library, "scenes" | "revisions">;
function scene(id: string, biome?: string, extra: Partial<Scene> = {}): Scene {
  return { id, biome, title: id, brief: "", tags: [], aspect: "1536x1024",
    accepted_revision_id: "", created_at: "2026-10-19T00:00:00Z",
    updated_at: "2026-10-19T00:00:00Z", random_scene: true, ...extra };
}
function drawing(sceneId: string, index: number, status: Revision["status"] = "candidate"): Revision {
  return { id: `${sceneId}-${index}`, scene_id: sceneId, status, created_at: "2026-10-19T00:00:00Z",
    parent_id: "", job_id: "job", image_path: "image.png", thumbnail_path: "thumbnail.png",
    targets: {}, prompt: "", guide_ids: [], reference_ids: [], sha256: "hash", width: 1, height: 1 };
}
function frequencies(history: History) {
  const counts = new Map(SETTINGS.map((setting) => [setting, 0]));
  // Cover the random interval evenly so probability checks are deterministic.
  for (let index = 0; index < 16000; index++) {
    const selected = chooseRandomSceneSetting(history, () => (index + 0.5) / 16000);
    counts.set(selected, counts.get(selected)! + 1);
  }
  return counts;
}

test("unused settings start equally likely, including settings with empty scenes", () => {
  const history: History = { scenes: [scene("empty", SETTINGS[0])], revisions: [] };
  for (let index = 0; index < SETTINGS.length; index++)
    assert.equal(chooseRandomSceneSetting(history, () => (index + 0.5) / SETTINGS.length), SETTINGS[index]);
  assert.equal(chooseRandomSceneSetting(history, () => 0), SETTINGS[0]);
  assert.equal(chooseRandomSceneSetting(history, () => 1 - Number.EPSILON), SETTINGS.at(-1));
});

test("unused and less-drawn settings win more often while every setting can repeat", () => {
  const history: History = {
    scenes: [scene("once", SETTINGS[1]), scene("older", SETTINGS[2]), scene("recent", SETTINGS[2])],
    revisions: [drawing("once", 0), drawing("older", 0, "accepted"),
      drawing("recent", 0, "rejected"), drawing("recent", 1)],
  };
  const counts = frequencies(history);
  const unused = counts.get(SETTINGS[0])!, once = counts.get(SETTINGS[1])!, three = counts.get(SETTINGS[2])!;
  assert.ok(Math.abs(unused / once - 2) < 0.02);
  assert.ok(Math.abs(unused / three - 4) < 0.05);
  for (const count of counts.values()) assert.ok(count > 0);
});

test("practice drawings and older Godot random titles contribute to the same setting history", () => {
  const history: History = {
    scenes: [scene("practice", SETTINGS[0], { random_scene: false, style_practice: true }),
      scene("legacy", undefined, { title: `Random scene · ${SETTINGS[1]} · 2026-10-17T17-35-46` }),
      scene("custom", undefined, { title: `Random scene · ${SETTINGS[2]} · custom`, random_scene: false })],
    revisions: [drawing("practice", 0), drawing("legacy", 0), drawing("custom", 0)],
  };
  const counts = frequencies(history);
  assert.ok(Math.abs(counts.get(SETTINGS[0])! - counts.get(SETTINGS[1])!) <= 1);
  assert.ok(Math.abs(counts.get(SETTINGS[2])! / counts.get(SETTINGS[0])! - 2) < 0.02);
});
