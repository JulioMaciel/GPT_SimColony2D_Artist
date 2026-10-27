import type { CSSProperties } from "react";
import type { CREATURE_CONTROLS } from "../shared/creatures";

export type SampleCrop = { zoom: number; focusX?: number; focusY?: number };
type SampleCell = { column?: number; row?: number; columns?: number; rows?: number; maxZoom?: number };

// Coordinates are local to one sample cell. Every comparison uses the same
// crop on both sides; only the source cell changes. Unknown crops stay wide.
export function sampleCropStyle(crop: SampleCrop | undefined, {
  column = 0, row = 0, columns = 2, rows = 1, maxZoom = 1.35,
}: SampleCell = {}): CSSProperties | undefined {
  if (!crop || !Number.isFinite(crop.zoom) || crop.zoom <= 1) return undefined;
  const zoom = Math.min(crop.zoom, maxZoom);
  const margin = 0.5 / zoom;
  const focus = (value = 0.5) => Number.isFinite(value) ? Math.max(margin, Math.min(1 - margin, value)) : 0.5;
  const x = focus(crop.focusX), y = focus(crop.focusY);
  return {
    transform: `translate(${(0.5 - x) / columns * 100}%, ${(0.5 - y) / rows * 100}%) scale(${zoom})`,
    transformOrigin: `${(column + x) / columns * 100}% ${(row + y) / rows * 100}%`,
  };
}

type CreatureSampleKey = (typeof CREATURE_CONTROLS)[number][0];
const creatureCrops: Partial<Record<CreatureSampleKey, SampleCrop>> = {
  // Proportions, silhouette and palette need the complete creature as context.
  silhouette: { zoom: 1.05 },
  svg_style: { zoom: 1.08, focusY: 0.5 },
  head_size: { zoom: 1.1, focusY: 0.36 },
  body_height: { zoom: 1.1, focusY: 0.56 },
  saturation: { zoom: 1.05 },
  outlines: { zoom: 1.08 },
  line_cleanliness: { zoom: 1.08 },
  shading: { zoom: 1.18, focusY: 0.48 },
  face: { zoom: 2, focusY: 0.34 },
  expression_intensity: { zoom: 2, focusY: 0.34 },
  facial_angularity: { zoom: 2, focusY: 0.34 },
  eye_treatment: { zoom: 2.15, focusX: 0.55, focusY: 0.34 },
  natural_markings: { zoom: 1.9, focusY: 0.32 },
  covering_structure: { zoom: 1.35, focusY: 0.32 },
  matte_transitions: { zoom: 1.4, focusY: 0.48 },
  texture: { zoom: 1.45, focusY: 0.58 },
  creature_wear: { zoom: 1.4, focusY: 0.65 },
  layering: { zoom: 1.35, focusY: 0.64 },
  ornament: { zoom: 1.5, focusY: 0.62 },
  interior_lines: { zoom: 1.45, focusY: 0.6 },
  accent_colors: { zoom: 1.15, focusY: 0.52 },
  nose: { zoom: 2.15, focusY: 0.35 },
  mouth: { zoom: 2.15, focusY: 0.38 },
  teeth: { zoom: 2.15, focusY: 0.38 },
  eyebrow: { zoom: 2.15, focusY: 0.32 },
  ears: { zoom: 1.9, focusY: 0.33 },
  scar: { zoom: 2, focusY: 0.35 },
  tattoo: { zoom: 2, focusY: 0.36 },
  hands: { zoom: 1.65, focusY: 0.7 },
  waist_position: { zoom: 1.5, focusY: 0.7 },
};

export function creatureSampleCropStyle(property: string, more: boolean) {
  return sampleCropStyle(creatureCrops[property as CreatureSampleKey], { column: more ? 1 : 0, maxZoom: 2.4 });
}

export function creatureEyeCropStyle(index: number): CSSProperties {
  const column = index % 3, row = Math.floor(index / 3);
  return {
    left: `${-column * 100}%`, top: `${-row * 100}%`,
    ...sampleCropStyle(creatureCrops.eye_treatment, { column, row, columns: 3, rows: 2, maxZoom: 2.4 }),
  };
}
