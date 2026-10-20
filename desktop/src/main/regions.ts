import type { PixelRect, Point } from "../shared/types";

export const MAX_HIGHLIGHT_CROP_SIDE = 768;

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
