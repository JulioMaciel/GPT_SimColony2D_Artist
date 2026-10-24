import type { CreatureView, PixelRect } from "../shared/types";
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

export function parseCreatureRepairPlan(text: string, annotationId: string, views: CreatureView[], width: number, height: number) {
  const value = jsonObject(text);
  if (value.status === "uncertain")
    throw Error(typeof value.reason === "string" && value.reason.trim()
      ? `Target locations need review: ${value.reason.trim()}`
      : "Target locations are uncertain. Review the current Parent and name the missing view or boundary before generating.");
  if (value.status !== "located" || !Array.isArray(value.regions) || !value.regions.length || value.regions.length > 48)
    throw Error("The creature repair locator must return a located result with 1–48 view-specific regions.");
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 3 || width % 3 !== 0 || height < 1)
    throw Error("The Parent is not a supported three-cell creature sheet, so a safe targeted mask cannot be aligned.");
  if (!views.length || new Set(views).size !== views.length || views.some((view) => !["north", "east", "south"].includes(view)))
    throw Error("The frozen correction does not identify a valid set of creature views.");
  const viewOrder: CreatureView[] = ["north", "east", "south"];
  const cellWidth = width / 3, covered = new Set<CreatureView>(), areaByView = new Map<CreatureView, number>();
  const regions = value.regions.map((raw: any) => {
    if (!raw || raw.annotation_id !== annotationId || !viewOrder.includes(raw.view))
      throw Error("A creature repair region refers to the wrong correction or an unknown view.");
    const view = raw.view as CreatureView, index = viewOrder.indexOf(view), rect = raw.rect as PixelRect;
    if (!views.includes(view)) throw Error(`The locator included ${view} even though that view is outside the frozen correction scope.`);
    if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(Number.isSafeInteger) || rect.x < 0 || rect.y < 0 ||
      rect.width <= 0 || rect.height <= 0 || rect.x + rect.width > width || rect.y + rect.height > height)
      throw Error(`The ${view} repair region is outside the current Parent.`);
    const cellStart = index * cellWidth, cellEnd = cellStart + cellWidth;
    if (rect.x < cellStart || rect.x + rect.width > cellEnd)
      throw Error(`The ${view} repair region crosses a creature view boundary; no mask was created.`);
    const area = rect.width * rect.height;
    if (area > cellWidth * height * .3)
      throw Error(`A ${view} repair region is too broad to isolate the requested internal boundary.`);
    covered.add(view);
    areaByView.set(view, (areaByView.get(view) || 0) + area);
    return { annotation_id: annotationId, view, rect: { ...rect } };
  });
  const missing = views.filter((view) => !covered.has(view));
  if (missing.length) throw Error(`The repair locator did not find a safe target in ${missing.join(", ")}. Review the location or narrow the requested view scope; a whole-sheet redraw will not be started.`);
  if (regions.reduce((sum: number, region: { rect: PixelRect }) => sum + region.rect.width * region.rect.height, 0) > width * height * .22)
    throw Error("The combined creature repair mask covers too much of the sheet to be a localized edit.");
  for (const [view, area] of areaByView) if (area > cellWidth * height * .45)
    throw Error(`The combined ${view} repair regions are too broad to preserve nearby features safely.`);
  return regions.sort((a: { view: CreatureView; rect: PixelRect }, b: { view: CreatureView; rect: PixelRect }) =>
    viewOrder.indexOf(a.view) - viewOrder.indexOf(b.view) || a.rect.y - b.rect.y || a.rect.x - b.rect.x);
}

export function repaintBitmap(width: number, height: number, regions: PixelRect[]) {
  const bitmap = Buffer.alloc(width * height * 4, 255);
  for (const rect of regions) for (let y = rect.y; y < rect.y + rect.height; y++)
    for (let x = rect.x; x < rect.x + rect.width; x++) bitmap[(y * width + x) * 4 + 3] = 0;
  return bitmap;
}

export function measureMaskedPixelDrift(source: Buffer, result: Buffer, mask: Buffer, width: number, height: number) {
  const expectedBytes = width * height * 4;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
    source.length !== expectedBytes || result.length !== expectedBytes || mask.length !== expectedBytes)
    throw Error("The source, result, and mask must have matching RGBA dimensions.");
  const targetAt = (x: number, y: number) => mask[(y * width + x) * 4 + 3] < 128;
  const changedAt = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    return [0, 1, 2, 3].some((channel) => Math.abs(source[offset + channel] - result[offset + channel]) > 16);
  };
  let targetPixels = 0, exteriorPixels = 0, exteriorChanged = 0, boundaryPixels = 0, boundaryChanged = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const target = targetAt(x, y), changed = changedAt(x, y);
    if (target) targetPixels++;
    else { exteriorPixels++; if (changed) exteriorChanged++; }
    const edge = (x > 0 && targetAt(x - 1, y) !== target) || (x + 1 < width && targetAt(x + 1, y) !== target) ||
      (y > 0 && targetAt(x, y - 1) !== target) || (y + 1 < height && targetAt(x, y + 1) !== target);
    if (edge) { boundaryPixels++; if (changed) boundaryChanged++; }
  }
  return {
    target_pixels: targetPixels, exterior_pixels: exteriorPixels, exterior_changed_pixels: exteriorChanged,
    exterior_changed_percent: exteriorPixels ? exteriorChanged / exteriorPixels * 100 : 0,
    boundary_pixels: boundaryPixels, boundary_changed_pixels: boundaryChanged,
    boundary_changed_percent: boundaryPixels ? boundaryChanged / boundaryPixels * 100 : 0,
  };
}

export function clearRepaintPixels(bitmap: Buffer, width: number, regions: PixelRect[]) {
  const canvas = Buffer.from(bitmap);
  for (const rect of regions) for (let y = rect.y; y < rect.y + rect.height; y++)
    canvas.fill(0, (y * width + rect.x) * 4, (y * width + rect.x + rect.width) * 4);
  return canvas;
}
