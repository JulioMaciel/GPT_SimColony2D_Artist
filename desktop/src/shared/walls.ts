import { PATH_TILE_SIZE, PATH_TILES } from "./paths";

export const WALL_TILE_SIZE = PATH_TILE_SIZE;
export const WALL_SHEET_SIZE = WALL_TILE_SIZE * 4;
export const WALL_GENERATION_SIZE = 1024;
export const WALL_LAYOUT = "wall-cardinal-16-v1";
export const WALL_WIDTH = 32;
export const WALL_CAP_WIDTH = 8;
export const WALL_TILES = PATH_TILES.map((tile) => ({ ...tile, name: tile.mask === 0 ? "isolated-pillar" : tile.name }));
export const WALL_CONTROL_KEYS = ["structure", "texture", "brightness", "variation", "outlines", "shading", "warmth",
  "material_contrast", "wear", "ornament", "saturation", "svg_style", "gradient_colors", "interior_lines"];

// Angular wall footprint and square end caps; the same construction at 8px
// supplies a continuous narrow top cap inside the two material side faces.
export function wallCoverage(mask: number, x: number, y: number, width = WALL_WIDTH) {
  const low = (WALL_TILE_SIZE - width) / 2, high = low + width;
  const acrossX = x >= low && x < high, acrossY = y >= low && y < high;
  return acrossX && acrossY || acrossX && (y < low && (mask & 1) || y >= high && (mask & 4)) ||
    acrossY && (x >= high && (mask & 2) || x < low && (mask & 8)) ? 255 : 0;
}
