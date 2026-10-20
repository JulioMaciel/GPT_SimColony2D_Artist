import type { PixelRect } from "../shared/types";
import { jsonObject } from "./provider";

export function parseRepaintPlan(text: string, ids: string[], width: number, height: number) {
  const value = jsonObject(text);
  if (!Array.isArray(value.regions) || !value.regions.length || value.regions.length > 48) throw Error("The repaint plan needs 1–48 wall regions.");
  const covered = new Set<string>();
  let area = 0;
  const regions = value.regions.map((raw: any) => {
    if (!raw || !Array.isArray(raw.annotation_ids) || !raw.annotation_ids.length || raw.annotation_ids.some((id: unknown) => typeof id !== "string" || !ids.includes(id)))
      throw Error("The repaint plan refers to an unknown correction.");
    const rect = raw.rect as PixelRect;
    if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(Number.isSafeInteger) || rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0 ||
      rect.x + rect.width > width || rect.y + rect.height > height) throw Error("A repaint region is outside the current image.");
    area += rect.width * rect.height;
    raw.annotation_ids.forEach((id: string) => covered.add(id));
    return { annotation_ids: [...new Set<string>(raw.annotation_ids)], rect };
  });
  if (ids.some((id) => !covered.has(id))) throw Error("The repaint plan omitted a wall correction.");
  if (area > width * height * .55) throw Error("The repaint plan covers too much of the scene to be a targeted wall edit.");
  return regions;
}

export function repaintBitmap(width: number, height: number, regions: PixelRect[]) {
  const bitmap = Buffer.alloc(width * height * 4, 255);
  for (const rect of regions) for (let y = rect.y; y < rect.y + rect.height; y++)
    for (let x = rect.x; x < rect.x + rect.width; x++) bitmap[(y * width + x) * 4 + 3] = 0;
  return bitmap;
}

export function clearRepaintPixels(bitmap: Buffer, width: number, regions: PixelRect[]) {
  const canvas = Buffer.from(bitmap);
  for (const rect of regions) for (let y = rect.y; y < rect.y + rect.height; y++)
    canvas.fill(0, (y * width + rect.x) * 4, (y * width + rect.x + rect.width) * 4);
  return canvas;
}
