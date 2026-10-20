export const PATH_TILE_SIZE = 64;
export const PATH_COLUMNS = 4;
export const PATH_SHEET_SIZE = PATH_TILE_SIZE * PATH_COLUMNS;
export const PATH_GENERATION_SIZE = 1024;
export const PATH_LAYOUT = "cardinal-16-v1";
export const PATH_WIDTH = 32;
export const PATH_DIRECTIONS = [
  { name: "north", bit: 1 }, { name: "east", bit: 2 },
  { name: "south", bit: 4 }, { name: "west", bit: 8 },
] as const;
export const PATH_TILES = Array.from({ length: 16 }, (_, mask) => ({
  index: mask, mask, name: mask === 0 ? "isolated" : PATH_DIRECTIONS.filter((d) => mask & d.bit).map((d) => d.name).join("-"),
  connections: PATH_DIRECTIONS.filter((d) => mask & d.bit).map((d) => d.name),
  x: mask % PATH_COLUMNS * PATH_TILE_SIZE, y: Math.floor(mask / PATH_COLUMNS) * PATH_TILE_SIZE,
  width: PATH_TILE_SIZE, height: PATH_TILE_SIZE,
}));

// A tile's mask is the sum of the directions occupied by its path neighbors.
export function pathMaskAt(map: readonly string[], x: number, y: number) {
  if (map[y]?.[x] !== "#") return -1;
  return (map[y - 1]?.[x] === "#" ? 1 : 0) | (map[y]?.[x + 1] === "#" ? 2 : 0) |
    (map[y + 1]?.[x] === "#" ? 4 : 0) | (map[y]?.[x - 1] === "#" ? 8 : 0);
}
export const PATH_PREVIEW_MAP = [".......", ".#####.", ".#.#.#.", ".#####.", "...#...", ".#.#.#.", "......."];

// Rounded center and cardinal arms, with identical centered 32px edge ports.
export function pathCoverage(mask: number, x: number, y: number) {
  let inside = 0;
  for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
    const px = x + (sx + .5) / 4 - 32, py = y + (sy + .5) / 4 - 32;
    if (px * px + py * py <= 16 * 16 ||
      Math.abs(px) < 16 && (py < 0 && (mask & 1) || py >= 0 && (mask & 4)) ||
      Math.abs(py) < 16 && (px >= 0 && (mask & 2) || px < 0 && (mask & 8))) inside++;
  }
  return Math.round(inside / 16 * 255);
}
