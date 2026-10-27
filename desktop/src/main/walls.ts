import type { AnnotationSnapshot, Guide, Reference, Revision, Scene, Weights } from "../shared/types";
import { WALL_CAP_WIDTH, WALL_CONTROL_KEYS, WALL_TILES, wallCoverage } from "../shared/walls";
import { connectedTilePixels, tileTemplatePixels } from "./paths";
import { correctionPayload, generationGuide, styleAnchorCaption } from "./prompts";
import { controlInstructions } from "./direction-parameters";
import { WALL_TILE_CONVENTION } from "../shared/wall-target";

export const WALL_INSTRUCTIONS = `Generate exactly one transparent 1024x1024 PNG WALL TILEMAP SHEET for a near top-down 2D game. Use the supplied Wall connection layout exactly: a 4x4 grid of sixteen equal 256x256 source cells, reduced by the app to sixteen 64x64 tiles in a 256x256 sheet. Follow the exact cell order, square ends, square corners and cardinal arms. Each wall occupies a centered 128-source-pixel-wide footprint (32 final pixels), meeting connected cell edges across source pixels 64 through 191 (final pixels 16 through 47). ${WALL_TILE_CONVENTION.generationInstruction} Cell zero is an isolated square pillar. These are raised walls with material side faces, not flat ground paving. The neutral template distinguishes cap and faces; use its geometry, replacing its colors with the highlighted wall material. Preserve the selected wall's masonry or timber, palette, construction detail and drawing style. Make peers' opposite edge profiles match, with identical footprint, cap alignment, face arrangement, lighting and material scale. Keep empty space truly alpha transparent. No ground, floors, roofs, buildings, scenery, doors, gates, labels, borders, grid lines, gutters, checkerboard artwork, margins, isometric rotation or shadows outside the footprint. The source crop supplies wall detail; the highlighted locator only identifies it. Never reproduce the source scene or selection tint. Keep detail readable at 64x64. Fixed sheet geometry, transparency and wall-face requirements govern over scene-layout guide instructions. Include all sixteen masks: isolated pillar, four end caps, two straights, four corners, four T junctions and one cross junction.`;

export function composeWalls(scene: Scene, parent: Revision | undefined, weights: Weights, note: string, guides: Guide[], annotations: AnnotationSnapshot[], styleAnchors: Reference[] = [], submittedKeys?: readonly string[]) {
  return [`SELECTED WALL\n${scene.walls!.description || "Use only the wall material enclosed by the highlighted region."}\nSource version: ${scene.walls!.source_revision_id}\nNormalized ${scene.walls!.regions ? "selected tiles (gaps are unselected)" : "polygon"}: ${JSON.stringify(scene.walls!.regions || scene.walls!.points)}\n${scene.brief}`,
    `EXACT SHEET ORDER — left to right, top to bottom; never reorder or rotate cells\n${WALL_TILES.map((tile) => `Cell ${tile.index}: row ${Math.floor(tile.index / 4) + 1}, column ${tile.index % 4 + 1}; ${tile.name}; exits: ${tile.connections.join(", ") || "none (isolated square pillar)"}`).join("\n")}`,
    ...guides.map((guide) => `DRAWING STYLE ONLY — ${guide.scope}\nUse compatible wall-material preferences only. Keep the supplied layout, narrow cap, both side faces and transparency.\n${generationGuide(guide.text)}`),
    ...(styleAnchors.length ? [`WALL STYLE ANCHOR\n${styleAnchors.map(styleAnchorCaption).join("\n")}\nUse these cropped wall references for construction, proportions and drawing style. The selected wall crop remains the source for this sheet's material; preserve the fixed connection layout.`] : []),
    controlInstructions("scenes", weights, parent?.targets, {
      keys: WALL_CONTROL_KEYS,
      submittedKeys,
      title: "WALL CONTROL INTENT",
      scope: "existing wall construction and surface rendering while preserving every connection, the narrow cap, both side faces and the fixed footprint",
    }),
    parent ? "PARENT WALL SHEET\nRefine this wall sheet, preserving its material identity, cell order, cap and side-face arrangement. Enlarge the 256x256 parent to a 1024x1024 source sheet without adding cells." : "Create a new connected wall sheet. The clean crop supplies wall detail; the polygon locator identifies the wall. The Wall connection layout supplies geometry and cap/side-face regions only, not the final palette.",
    annotations.length ? `REQUESTED WALL TILE CORRECTIONS\n${annotations.map((a) => JSON.stringify({ annotation_id: a.id, ...correctionPayload(a) })).join("\n")}` : "",
    `LATEST USER NOTE\n${note.trim() || "No additional note."}`,
    "FINAL OUTPUT: one transparent 1024x1024 PNG, exact 4x4 wall layout, no spacing. The app produces a 256x256 PNG with 64x64 wall tiles and matching cardinal connection edges.",
  ].filter(Boolean).join("\n\n");
}

export function wallTemplatePixels() {
  return tileTemplatePixels(wallCoverage, (mask, x, y) => {
    if (wallCoverage(mask, x, y, WALL_CAP_WIDTH)) return [166, 184, 196];
    const vertical = !!(mask & 5) && (!(mask & 10) || Math.abs(x - 31.5) <= Math.abs(y - 31.5));
    const darker = vertical ? x < 32 : y < 32;
    return darker ? [76, 91, 103] : [110, 129, 143];
  });
}
export function connectedWallPixels(bitmap: Buffer, width: number, height: number) {
  return connectedTilePixels(bitmap, width, height, wallCoverage, "Wall");
}
