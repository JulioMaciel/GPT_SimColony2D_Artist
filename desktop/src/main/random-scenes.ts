import { SETTINGS } from "../shared/art";
import type { Library, Scene } from "../shared/types";

function settingForScene(scene: Scene) {
  if (scene.biome) return scene.biome;
  // Older Godot random scenes stored the setting in the title only.
  if (scene.random_scene)
    return SETTINGS.find((setting) => scene.title.startsWith(`Random scene · ${setting} ·`));
}

export function chooseRandomSceneSetting(
  library: Pick<Library, "scenes" | "revisions">,
  random = Math.random,
) {
  const settingsByScene = new Map(library.scenes.map((scene) => [scene.id, settingForScene(scene)]));
  const drawings = new Map<string, number>();
  for (const revision of library.revisions) {
    const setting = settingsByScene.get(revision.scene_id);
    if (setting) drawings.set(setting, (drawings.get(setting) || 0) + 1);
  }
  // Unused settings have the largest weight; even the most drawn stays eligible.
  // Only saved images count, so empty scenes and failed requests do not lower the odds.
  const weights = SETTINGS.map((setting) => 1 / (1 + (drawings.get(setting) || 0)));
  let remaining = random() * weights.reduce((total, weight) => total + weight, 0);
  for (let index = 0; index < SETTINGS.length; index++) {
    remaining -= weights[index];
    if (remaining < 0) return SETTINGS[index];
  }
  return SETTINGS[SETTINGS.length - 1];
}
