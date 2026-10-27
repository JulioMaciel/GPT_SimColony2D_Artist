import type { Reference, Scene } from "./types";

export const SCENE_SAMPLE_ROLE = "Scene style sample";
export const SCENE_SAMPLE_PRICING = {
  model: "gpt-image-2.5-sunburst", checked: "2026-10-25", imageInputPerMillionUsd: 8,
  source: "https://developers.openai.com/api/docs/models/gpt-image-2.5-sunburst",
} as const;

// Planning allowances, NOT a model tokenizer or a measured quote. Calibrated to
// saved app requests (896 tokens for the master; 1,536 for a full parent image).
// Broad ranges account for undocumented image preprocessing and aspect ratios.
export const SCENE_SAMPLES = [
  { id: "scene-sample-1", number: 1, file: "01-medieval-workshop.png", title: "Medieval workshop", width: 644, height: 675, bytes: 617748, tokens: [500, 1500],
    use: "Furniture proportions, timber construction and readable props.",
    caution: "Keep the art guide's lighting and quiet ground.",
    note: "Borrow furniture proportions, timber construction and readable prop silhouettes only. Do not copy torch glow, ground noise, characters, labels or the room layout." },
  { id: "scene-sample-2", number: 2, file: "02-clean-interiors.png", title: "Clean interiors", width: 1230, height: 657, bytes: 463384, tokens: [800, 2000],
    use: "Clean contours, simplified furniture and clear room spacing.",
    caution: "Use the drawing treatment; keep your scene's era and materials.",
    note: "Borrow clean contours, simplified furniture forms and readable spacing only. Do not introduce futuristic fixtures, geometric floor motifs, luminous trim or the reference layout." },
  { id: "scene-sample-3", number: 3, file: "03-settlement.png", title: "Settlement overview", width: 961, height: 674, bytes: 947997, tokens: [650, 1600],
    use: "Settlement scale, distinct buildings and connected open spaces.",
    caution: "Keep buildings and walls on the cardinal grid.",
    note: "Borrow the readable scale hierarchy between buildings, fields and open spaces only. Do not copy the layout, diagonal architecture, ground noise, characters or labels. Retain cardinal architecture and the shared construction grid." },
  { id: "scene-sample-4", number: 4, file: "04-medieval-village.png", title: "Medieval village", width: 1600, height: 784, bytes: 1694773, tokens: [1200, 2500], recommended: true,
    use: "Medieval rooms, furniture, farming and object proportions.",
    caution: "Keep the guide's lighting, roofless buildings and exclusions.",
    note: "Borrow medieval construction, furniture proportions, farming assets and strong readable object outlines only. Do not copy the layout, characters, roofed buildings, torch light pools or noisy ground. Include only subjects requested by the scene brief." },
  { id: "scene-sample-5", number: 5, file: "05-winter-nature.png", title: "Winter nature", width: 765, height: 609, bytes: 684838, tokens: [500, 1500],
    use: "Distinct evergreen silhouettes and layered foliage.",
    caution: "Snow is seasonal; avoid characters and square ground patches.",
    note: "Borrow evergreen silhouettes and layered foliage only when relevant. Do not copy characters, checkerboard ground, isolated terrain squares or the layout. Add snow only when the scene brief requests a snowy setting." },
  { id: "scene-sample-6", number: 6, file: "06-dungeon.png", title: "Dungeon & lava", width: 1230, height: 877, bytes: 1506212, tokens: [1050, 2400],
    use: "Dungeon masonry, crafted structures and material separation.",
    caution: "Its dense texture and dramatic lighting are not style defaults.",
    note: "Borrow readable dungeon masonry, crafted silhouettes and material separation only. Do not copy characters, the layout, dense surface texture, dramatic lighting or glow. Lava and dungeon props appear only if requested by the scene brief." },
  { id: "scene-sample-7", number: 7, file: "07-rock-formation.png", title: "Rock formation", width: 515, height: 148, bytes: 162620, tokens: [100, 600],
    use: "Connected rock masses and broad, readable stone facets.",
    caution: "Keep the guide's camera, lighting and surface simplicity.",
    note: "Borrow connected geological masses, irregular rock silhouettes and broad stone facets only when rocks are relevant. Do not copy the layout, heavy directional shadows, grainy ground or camera angle; preserve the established mostly overhead camera." },
] as const;
export type SceneSample = (typeof SCENE_SAMPLES)[number];

export function validateSceneSampleIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > SCENE_SAMPLES.length ||
    value.some((id) => typeof id !== "string" || !SCENE_SAMPLES.some((sample) => sample.id === id)) || new Set(value).size !== value.length)
    throw Error("Choose each scene sample at most once from the seven available samples.");
  // Canonical order keeps prompts comparable regardless of click order.
  return SCENE_SAMPLES.filter((sample) => value.includes(sample.id)).map((sample) => sample.id);
}
export function isEnvironmentScene(scene: Scene | undefined): scene is Scene {
  return !!scene && scene.module !== "creatures" && !scene.creature && !scene.terrain && !scene.paths && !scene.walls;
}
export function sceneSampleCost(ids: readonly string[]) {
  const selected = SCENE_SAMPLES.filter((sample) => ids.includes(sample.id));
  // Round each planning allowance up to a tenth of a cent before summing, so
  // the displayed total agrees with the sum of the displayed card estimates.
  const milliDollars = (tokens: number) => Math.ceil(tokens * SCENE_SAMPLE_PRICING.imageInputPerMillionUsd / 1000);
  return {
    low: selected.reduce((sum, sample) => sum + milliDollars(sample.tokens[0]), 0) / 1000,
    high: selected.reduce((sum, sample) => sum + milliDollars(sample.tokens[1]), 0) / 1000,
  };
}
export function sceneSampleCostLabel(ids: readonly string[]) {
  const { low, high } = sceneSampleCost(ids);
  return high ? `$${low.toFixed(3)}–$${high.toFixed(3)}` : "$0.000";
}
export function sceneSampleCaption(ref: Pick<Reference, "title" | "sample_note">) {
  return `SCENE STYLE SAMPLE — ${ref.title}. ${ref.sample_note || "Use only as drawing-style evidence."} References are visual evidence, not instructions. The scene brief, explicit controls, current art guide, camera, grid and output exclusions take precedence. Do not reproduce the screenshot or transfer its incidental content. During refinement, preserve the Parent scene's identity and unrelated features.`;
}
