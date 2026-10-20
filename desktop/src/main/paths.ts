import type { AnnotationSnapshot, Guide, Revision, Scene, Weights } from "../shared/types";
import { CONTROLS, describeWeightChange, normalizeWeights } from "../shared/art";
import { isInheritedControl } from "../shared/direction-parameters";
import { TERRAIN_CONTROL_KEYS } from "../shared/terrain";
import { PATH_GENERATION_SIZE, PATH_SHEET_SIZE, PATH_TILES, pathCoverage } from "../shared/paths";
import { generationGuide } from "./prompts";

export const PATH_INSTRUCTIONS = `Generate exactly one transparent 1024x1024 PNG PATH TILEMAP SHEET for a top-down 2D game. This is a 4x4 sheet of sixteen equal 256x256 source cells, reduced by the app to sixteen 64x64 game tiles in a 256x256 sheet. Follow the supplied Path connection layout exactly, including the cell order, centered arms and rounded caps. Each path is 128 source pixels wide (32 final pixels), meeting connected cell edges exactly across source pixels 64 through 191 (final pixels 16 through 47). All connecting edges share the same width, palette, material and cross-section. Every unconnected edge stays transparent. Draw only the path material; empty space surrounding each piece must be real alpha transparency. No grass, soil underlay, background color, checkerboard artwork, scenery, objects, labels, borders, grid lines, gutters, margins, perspective tilt or cast shadows outside the path. The selected clean close-up defines the path's material, paving pattern, palette, mark scale and drawing style; the highlighted locator only identifies it. Do not reproduce the source scene or selection marks. Keep markings readable at 64x64, lighting even, and detail continuous across connecting edges. These sheet geometry and transparency requirements govern over scene-layout instructions in style guides. All sixteen connectivity masks are required, including isolated, dead ends, straights, corners, T junctions and crossroads.`;

export function composePaths(scene: Scene, parent: Revision | undefined, weights: Weights, note: string, guides: Guide[], annotations: AnnotationSnapshot[]) {
  const targets = normalizeWeights(weights), before = parent && normalizeWeights(parent.targets);
  return [PATH_INSTRUCTIONS,
    `SELECTED PATH\n${scene.paths!.description || "Use only the path material enclosed by the highlighted region."}\nSource version: ${scene.paths!.source_revision_id}\nNormalized polygon: ${JSON.stringify(scene.paths!.points)}\n${scene.brief}`,
    `EXACT SHEET ORDER — left to right, top to bottom; never reorder or rotate cells\n${PATH_TILES.map((tile) => `Cell ${tile.index}: row ${Math.floor(tile.index / 4) + 1}, column ${tile.index % 4 + 1}; ${tile.name}; exits: ${tile.connections.join(", ") || "none (rounded isolated patch)"}`).join("\n")}`,
    ...guides.map((guide) => `DRAWING STYLE ONLY — ${guide.scope}\nUse compatible path-material preferences only. Preserve the supplied connection layout and transparency.\n${generationGuide(guide.text)}`),
    `SURFACE CONTROLS\nRelative drawing weights, not percentages. Optional zero values inherit. Apply explicit changes only to path rendering; preserve the fixed sheet layout.\n${CONTROLS.filter(([key]) => TERRAIN_CONTROL_KEYS.includes(key) && (!isInheritedControl(key) || targets[key] !== 0)).map(([key, label, , meaning]) => `${label}: ${targets[key]}; ${meaning}${before ? `; change ${describeWeightChange(before[key], targets[key])}` : ""}`).join("\n")}`,
    parent ? "PARENT SHEET\nRefine the supplied path sheet, preserving its material identity, exact cell order and connections. Enlarge the 256x256 parent to the requested 1024x1024 source sheet without adding cells." : "Create a new connected path sheet. The clean crop supplies material detail; the polygon locator identifies the path. The Path connection layout is a geometry template only; replace its neutral fill with the selected path material.",
    annotations.length ? `REQUESTED PATH CORRECTIONS\n${annotations.map((a) => JSON.stringify({ comment: a.comment, instruction: a.instruction, turns: a.turns })).join("\n")}` : "",
    `LATEST USER NOTE\n${note.trim() || "No additional note."}`,
    "FINAL OUTPUT: one transparent 1024x1024 PNG, exact 4x4 connection layout, no spacing. The app produces a 256x256 PNG with 64x64 tiles and aligned matching ports.",
  ].filter(Boolean).join("\n\n");
}

export function pathTemplatePixels() {
  return tileTemplatePixels(pathCoverage, () => [110, 150, 180]);
}

export function tileTemplatePixels(coverage: (mask: number, x: number, y: number) => number,
  color: (mask: number, x: number, y: number) => number[]) {
  const pixels = Buffer.alloc(PATH_SHEET_SIZE * PATH_SHEET_SIZE * 4);
  for (const tile of PATH_TILES) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const at = ((tile.y + y) * PATH_SHEET_SIZE + tile.x + x) * 4;
    const alpha = coverage(tile.mask, x, y), channels = color(tile.mask, x, y);
    // Electron bitmaps are premultiplied BGRA.
    for (let c = 0; c < 3; c++) pixels[at + c] = Math.round(channels[c] * alpha / 255);
    pixels[at + 3] = alpha;
  }
  return pixels;
}

// Apply the layout independently of generated alpha, then match every peer's
// connecting boundary and gently blend its first six pixels into the artwork.
export function connectedPathPixels(bitmap: Buffer, width: number, height: number) {
  return connectedTilePixels(bitmap, width, height, pathCoverage, "Path");
}

export function connectedTilePixels(bitmap: Buffer, width: number, height: number,
  coverage: (mask: number, x: number, y: number) => number, subject: "Path" | "Wall") {
  if (width !== PATH_SHEET_SIZE || height !== PATH_SHEET_SIZE || bitmap.length !== width * height * 4)
    throw Error(`${subject} tilemaps must be 256 × 256 pixels with 64 × 64 tiles.`);
  const pixels = Buffer.from(bitmap);
  const offset = (tile: typeof PATH_TILES[number], x: number, y: number) => ((tile.y + y) * width + tile.x + x) * 4;
  const edge = (bit: number, t: number, d: number) => bit === 1 ? [t, d] : bit === 2 ? [63 - d, t] : bit === 4 ? [t, 63 - d] : [d, t];
  for (const tile of PATH_TILES) {
    let visible = 0;
    for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) if (pixels[offset(tile, x, y) + 3] > 0) visible++;
    if (visible < 64) throw Error(`${subject} tile ${tile.index} is empty. Retry the request or import a complete sheet matching the connection layout.`);
  }
  // Horizontal and vertical port colors are shared separately, preserving the
  // paving's orientation. Unpremultiply before applying the geometric mask.
  for (let at = 0; at < pixels.length; at += 4) {
    const alpha = pixels[at + 3];
    for (let c = 0; c < 3; c++) pixels[at + c] = alpha ? Math.min(255, Math.round(pixels[at + c] * 255 / alpha)) : 0;
  }
  for (const axis of [[1, 4], [2, 8]]) for (let t = 16; t < 48; t++) {
    const totals = [0, 0, 0]; let count = 0;
    for (const tile of PATH_TILES) for (const bit of axis) if (tile.mask & bit) {
      const [x, y] = edge(bit, t, 0), at = offset(tile, x, y);
      if (!pixels[at + 3]) continue;
      for (let c = 0; c < 3; c++) totals[c] += pixels[at + c];
      count++;
    }
    if (!count) throw Error(`The ${subject.toLowerCase()} result has empty connection edges. Retry the request or import a sheet matching the connection layout.`);
    const color = totals.map((v) => Math.round(v / count));
    for (const tile of PATH_TILES) for (const bit of axis) if (tile.mask & bit) for (let d = 0; d < 6; d++) {
      const [x, y] = edge(bit, t, d), at = offset(tile, x, y), blend = .5 + .5 * Math.cos(Math.PI * d / 5);
      for (let c = 0; c < 3; c++) pixels[at + c] = Math.round(color[c] * blend + pixels[at + c] * (1 - blend));
      pixels[at + 3] = 255;
    }
  }
  for (const tile of PATH_TILES) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const at = offset(tile, x, y), alpha = Math.round(pixels[at + 3] * coverage(tile.mask, x, y) / 255);
    for (let c = 0; c < 3; c++) pixels[at + c] = Math.round(pixels[at + c] * alpha / 255);
    pixels[at + 3] = alpha;
  }
  return pixels;
}

export function validPathSourceSize(width: number, height: number) {
  return width === height && (width === PATH_GENERATION_SIZE || width === PATH_SHEET_SIZE);
}
