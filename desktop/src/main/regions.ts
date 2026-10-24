import type { ComparisonImageTransform, PixelRect, Point } from "../shared/types";

export const MAX_HIGHLIGHT_CROP_SIDE = 768;

export type CreatureComparisonView = "north" | "east" | "south";
export interface ComparisonCropRegion {
  rect: PixelRect;
  view: CreatureComparisonView | "sheet";
  source_view?: CreatureComparisonView;
}

/** Only proportional transforms are safe for comparing the same scene area. */
export function comparisonTransform(
  source: { width: number; height: number },
  comparison: { width: number; height: number },
): ComparisonImageTransform | undefined {
  const { width: sourceWidth, height: sourceHeight } = source;
  const { width, height } = comparison;
  if (![sourceWidth, sourceHeight, width, height].every((n) => Number.isInteger(n) && n > 0) ||
    sourceWidth * height !== sourceHeight * width) return;
  return {
    method: sourceWidth === width && sourceHeight === height ? "identity" : "resize",
    source_width: sourceWidth,
    source_height: sourceHeight,
    comparison_width: width,
    comparison_height: height,
    scale_x: width / sourceWidth,
    scale_y: height / sourceHeight,
  };
}

/** Map one marked creature view to matching cell-relative locations in N/E/S. */
export function comparisonCropRegions(
  points: Point[] | undefined,
  width: number,
  height: number,
  creatureViews = false,
): ComparisonCropRegion[] {
  const wholeRect = regionRect(points, width, height);
  if (!wholeRect) return [];
  if (!creatureViews || !points?.length) return [{ rect: wholeRect, view: "sheet" }];

  const minX = Math.min(...points.map((point) => point.x));
  const maxX = Math.max(...points.map((point) => point.x));
  const centerX = (minX + maxX) / 2;
  const sourceIndex = Math.min(2, Math.floor(centerX * 3));
  const sourceStart = sourceIndex / 3, sourceEnd = (sourceIndex + 1) / 3;
  if (minX < sourceStart || maxX > sourceEnd)
    return [{ rect: wholeRect, view: "sheet" }];

  const sourceView = (["north", "east", "south"] as const)[sourceIndex];
  const views = ["north", "east", "south"] as const;
  return views.flatMap((view, viewIndex) => {
    const projected = points.map((point) => ({
      x: (viewIndex + point.x * 3 - sourceIndex) / 3,
      y: point.y,
    }));
    const rect = regionRect(projected, width, height);
    if (!rect) return [];
    const cellLeft = Math.floor(width * viewIndex / 3);
    const cellRight = Math.ceil(width * (viewIndex + 1) / 3);
    const left = Math.max(cellLeft, rect.x), right = Math.min(cellRight, rect.x + rect.width);
    const top = Math.max(0, rect.y), bottom = Math.min(height, rect.y + rect.height);
    if (right <= left || bottom <= top) return [];
    return [{ rect: { x: left, y: top, width: right - left, height: bottom - top }, view, source_view: sourceView }];
  });
}

// Locator coordinates describe the clean source image. Never use tinted pixels.
export function regionRect(points: Point[] | undefined, width: number, height: number): PixelRect | undefined {
  if (!Array.isArray(points) || points.length < 2 || width < 2 || height < 2) return;
  const valid = points.map((p: Point | number[]) => Array.isArray(p) ? { x: p[0], y: p[1] } : p)
    .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
  if (valid.length !== points.length) return;
  const xs = valid.map((p) => p.x * width), ys = valid.map((p) => p.y * height);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const pad = Math.max(24, Math.max(right - left, bottom - top) * .22);
  const x = Math.max(0, Math.floor(left - pad)), y = Math.max(0, Math.floor(top - pad));
  return { x, y, width: Math.min(width - x, Math.ceil(right + pad) - x), height: Math.min(height - y, Math.ceil(bottom + pad) - y) };
}

/** Return a close-up only when it preserves the complete padded selection within a bounded size. */
export function boundedRegionRect(
  points: Point[] | undefined,
  width: number,
  height: number,
  maxSide = MAX_HIGHLIGHT_CROP_SIDE,
): PixelRect | undefined {
  if (!Number.isInteger(maxSide) || maxSide < 2) return;
  const rect = regionRect(points, width, height);
  if (!rect || rect.width > maxSide || rect.height > maxSide) return;
  return rect;
}
