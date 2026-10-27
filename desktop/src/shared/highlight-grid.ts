import type { NormalizedBounds, Point } from "./types";

export function highlightCellSize(width: number, height: number, requested = Math.max(width, height) / 16) {
  const largest = 2 ** Math.ceil(Math.log2(Math.max(8, width, height)));
  const smallest = Math.max(8, largest / 128);
  return Math.max(smallest, Math.min(largest, 2 ** Math.round(Math.log2(Math.max(1, requested)))));
}

export function highlightTileAt(point: Point, width: number, height: number, cell: number): NormalizedBounds | undefined {
  if (point.x < 0 || point.x >= 1 || point.y < 0 || point.y >= 1) return;
  return tileAtCell(Math.floor(point.x * width / cell), Math.floor(point.y * height / cell), width, height, cell);
}

function tileAtCell(col: number, row: number, width: number, height: number, cell: number): NormalizedBounds | undefined {
  const x = col * cell, y = row * cell;
  if (x < 0 || x >= width || y < 0 || y >= height) return;
  return { x: x / width, y: y / height, width: Math.min(cell, width - x) / width, height: Math.min(cell, height - y) / height };
}

/** Keep selected coverage when refining the grid; coarser cells snap outwards. */
export function resizeHighlightTiles(tiles: NormalizedBounds[], width: number, height: number, cell: number) {
  const result = new Map<string, NormalizedBounds>();
  for (const tile of tiles) {
    const left = Math.floor(tile.x * width / cell + 1e-7);
    const top = Math.floor(tile.y * height / cell + 1e-7);
    const right = Math.ceil((tile.x + tile.width) * width / cell - 1e-7);
    const bottom = Math.ceil((tile.y + tile.height) * height / cell - 1e-7);
    for (let row = top; row < bottom; row++) for (let col = left; col < right; col++) {
      const next = tileAtCell(col, row, width, height, cell);
      if (next) result.set(`${col}:${row}`, next);
    }
  }
  return [...result.values()];
}

/** A bounding polygon keeps existing clean-crop consumers compatible. */
export function highlightBounds(tiles: NormalizedBounds[]): Point[] {
  if (!tiles.length) return [];
  let left = 1, top = 1, right = 0, bottom = 0;
  for (const tile of tiles) {
    left = Math.min(left, tile.x); top = Math.min(top, tile.y);
    right = Math.max(right, tile.x + tile.width); bottom = Math.max(bottom, tile.y + tile.height);
  }
  return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
}

export function validHighlightRegions(regions: NormalizedBounds[]) {
  return Array.isArray(regions) && regions.length > 0 && regions.length <= 16384 && regions.every((r) =>
    r && [r.x, r.y, r.width, r.height].every(Number.isFinite) && r.x >= 0 && r.y >= 0 &&
    r.width > 0 && r.height > 0 && r.x + r.width <= 1 + 1e-9 && r.y + r.height <= 1 + 1e-9);
}
