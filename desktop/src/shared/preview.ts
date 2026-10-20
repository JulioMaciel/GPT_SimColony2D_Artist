export type PreviewSampling = "auto" | "smooth" | "pixels";
export interface PreviewGrid { cell: number; x: number; y: number }
export const DEFAULT_PREVIEW_GRID: PreviewGrid = { cell: 32, x: 0, y: 0 };
export function normalizePreviewGrid(value: Partial<PreviewGrid> = {}): PreviewGrid {
  if (!value || typeof value !== "object") value = {};
  const integer = (v: unknown, fallback: number, min: number, max: number) => typeof v === "number" && Number.isFinite(v)
    ? Math.max(min, Math.min(max, Math.round(v))) : fallback;
  return { cell: integer(value.cell, 32, 1, 4096), x: integer(value.x, 0, -16384, 16384), y: integer(value.y, 0, -16384, 16384) };
}
export function previewSmoothing(sampling: PreviewSampling, zoom: number) {
  return sampling === "smooth" || sampling === "auto" && zoom < 1;
}
export function previewGridLines(length: number, origin: number, cell: number, zoom: number) {
  if (![length, origin, cell, zoom].every(Number.isFinite) || length < 0 || cell <= 0 || zoom <= 0) return [];
  let stride = cell;
  while (stride * zoom < 8) stride *= 2;
  const first = ((origin % stride) + stride) % stride;
  const lines: number[] = [];
  for (let at = first; at <= length; at += stride) lines.push(at);
  return lines;
}
