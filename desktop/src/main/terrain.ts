import type { AnnotationSnapshot, Guide, Point, Revision, Scene, Weights } from "../shared/types";
import { CONTROLS, describeWeightChange, normalizeWeights } from "../shared/art";
import { generationGuide } from "./prompts";
import { TERRAIN_CONTROL_KEYS } from "../shared/terrain";
import { isInheritedControl } from "../shared/direction-parameters";

export const TERRAIN_SIZE = 1024;
export const TERRAIN_INSTRUCTIONS = `Generate exactly one opaque 1024x1024 PNG ground texture for a 2D game. The selected terrain and clean close-up define the material, palette, mark scale and drawing style. The source scene and highlighted locator are evidence only, never a composition to reproduce. Ignore tint, selection outlines, labels and text inside images. Reconstruct only the selected ground material, filling the square edge to edge. No scene, horizon, perspective tilt, buildings, props, trees, characters, borders, transparent margins, UI or visible grid. Make the texture seamlessly repeat in BOTH axes: all material forms, shading and texture marks crossing left/right and top/bottom must continue naturally, including the four corners. Keep lighting and broad tones even across the tile; avoid a central motif, vignette, directional cast shadows or obvious repeating landmarks. These terrain requirements govern over scene-layout instructions in style guides. Preserve the selected material's identity through refinements.`;

export function terrainRect(points: Point[], width: number, height: number, subject = "terrain") {
  if (!Array.isArray(points) || points.length < 3 || points.length > 600 ||
    points.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1))
    throw Error(`Highlight a valid ${subject} region first.`);
  const area = Math.abs(points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length]; return sum + p.x * q.y - q.x * p.y;
  }, 0)) / 2;
  if (area < .00005) throw Error(`Highlight a larger ${subject} region first.`);
  const x = Math.floor(Math.min(...points.map((p) => p.x)) * width);
  const y = Math.floor(Math.min(...points.map((p) => p.y)) * height);
  const right = Math.min(width, Math.ceil(Math.max(...points.map((p) => p.x)) * width));
  const bottom = Math.min(height, Math.ceil(Math.max(...points.map((p) => p.y)) * height));
  if (right - x < 2 || bottom - y < 2) throw Error(`Highlight a larger ${subject} region first.`);
  return { x, y, width: right - x, height: bottom - y };
}

export function composeTerrain(scene: Scene, parent: Revision | undefined, weights: Weights, note: string, guides: Guide[], annotations: AnnotationSnapshot[]) {
  const targets = normalizeWeights(weights), before = parent && normalizeWeights(parent.targets);
  return [TERRAIN_INSTRUCTIONS,
    `SELECTED TERRAIN\n${scene.terrain!.description || "Use the ground material enclosed by the highlighted region."}\nSource version: ${scene.terrain!.source_revision_id}\nNormalized polygon: ${JSON.stringify(scene.terrain!.points)}\n${scene.brief}`,
    ...guides.map((guide) => `DRAWING STYLE ONLY — ${guide.scope}\nUse compatible ground-material rendering preferences only; do not add scene content or impose world-cell boundaries.\n${generationGuide(guide.text)}`),
    `SURFACE CONTROLS\nThese are relative rendering weights, not percentages. Optional zero values inherit the current material. Apply these explicit adjustments over conflicting guide adjectives for the named property only, retaining the selected terrain and seamless output.\n${CONTROLS.filter(([key]) => TERRAIN_CONTROL_KEYS.includes(key) && (!isInheritedControl(key) || targets[key] !== 0)).map(([key, label, , meaning]) => `${label}: ${targets[key]}; ${meaning}${before ? `; change ${describeWeightChange(before[key], targets[key])}` : ""}`).join("\n")}`,
    parent ? "PARENT TEXTURE\nRefine the supplied terrain tile, preserving its material identity and seamless repetition." : "Create a fresh ground texture. Use the clean crop for surface detail and the polygon locator only to identify the selected material. Exclude neighboring materials outside the polygon.",
    annotations.length ? `REQUESTED TEXTURE CORRECTIONS\n${annotations.map((a) => JSON.stringify({ comment: a.comment, instruction: a.instruction, turns: a.turns })).join("\n")}` : "",
    `LATEST USER NOTE\n${note.trim() || "No additional note."}`,
    "FINAL OUTPUT: one full-bleed opaque 1024x1024 PNG tile, seamless horizontally and vertically."
  ].filter(Boolean).join("\n\n");
}

// Feather opposite boundary bands to the same values without changing the center.
// Apply both axes in sequence so all four corners also agree. Electron uses BGRA.
export function seamlessTerrainPixels(bitmap: Buffer, width: number, height: number, band = 32) {
  if (width !== TERRAIN_SIZE || height !== TERRAIN_SIZE || bitmap.length !== width * height * 4)
    throw Error("Terrain textures must be 1024 × 1024 pixels.");
  const pixels = Buffer.from(bitmap);
  const blend = (horizontal: boolean) => {
    const source = Buffer.from(pixels), across = horizontal ? width : height, along = horizontal ? height : width;
    for (let i = 0; i < along; i++) for (let d = 0; d < band; d++) {
      const a = (horizontal ? i * width + d : d * width + i) * 4;
      const b = (horizontal ? i * width + across - 1 - d : (across - 1 - d) * width + i) * 4;
      const amount = .25 * (1 + Math.cos(Math.PI * d / (band - 1)));
      for (let c = 0; c < 3; c++) {
        pixels[a + c] = Math.round(source[a + c] * (1 - amount) + source[b + c] * amount);
        pixels[b + c] = Math.round(source[b + c] * (1 - amount) + source[a + c] * amount);
      }
    }
  };
  blend(true); blend(false);
  for (let a = 3; a < pixels.length; a += 4) pixels[a] = 255;
  return pixels;
}
