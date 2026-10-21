import type { CSSProperties } from "react";
import { CREATURE_DIRECTION_PARAMETERS, SCENE_DIRECTION_PARAMETERS, type DirectionParameterKey } from "../shared/direction-parameters";

const samples = import.meta.glob<string>(
  "../../resources/references/{property_samples,creature_property_samples}/*_comparison.png",
  { eager: true, query: "?url", import: "default" },
);

type SampleCrop = { zoom: number; focusX?: number; focusY?: number };

// Keep these as display-only crops. Missing entries deliberately preserve the
// broad original view when a tighter crop would hide useful context.
const sampleCrops: Partial<Record<DirectionParameterKey, SampleCrop>> = {
  interior_lines: { zoom: 1.22 },
  accent_colors: { zoom: 1.3, focusX: 0.18, focusY: 0.4 },
  contact_shadows: { zoom: 1.16 },
  ground_variation: { zoom: 1.12, focusY: 0.56 },
  rock_facets: { zoom: 1.25, focusY: 0.44 },
  water_depth: { zoom: 1.12 },
  water_detail: { zoom: 1.16 },
  foliage_variety: { zoom: 1.2 },
  wall_height: { zoom: 1.2, focusY: 0.48 },
  natural_boundaries: { zoom: 1.24, focusX: 0.72, focusY: 0.52 },
  ground_detail: { zoom: 1.18, focusY: 0.58 },
  terrain_overlays: { zoom: 1.14, focusY: 0.56 },
  prop_isolation: { zoom: 1.24 },
  tree_crown: { zoom: 1.18, focusY: 0.44 },
  lighting_directionality: { zoom: 1.12 },
  line_cleanliness: { zoom: 1.16 },
  matte_transitions: { zoom: 1.16 },
};

function cropStyle(property: DirectionParameterKey, more: boolean): CSSProperties | undefined {
  const crop = sampleCrops[property];
  if (!crop || !Number.isFinite(crop.zoom) || crop.zoom <= 1) return undefined;

  // Bound the zoom and clamp the focus so the crop never exposes empty edges.
  const zoom = Math.min(crop.zoom, 1.35);
  const margin = 0.5 / zoom;
  const focusX = Math.max(margin, Math.min(1 - margin, crop.focusX ?? 0.5));
  const focusY = Math.max(margin, Math.min(1 - margin, crop.focusY ?? 0.5));
  const originX = (more ? 0.5 + focusX / 2 : focusX / 2) * 100;

  return {
    "--sample-zoom": zoom,
    "--sample-origin-x": `${originX}%`,
    "--sample-origin-y": `${focusY * 100}%`,
    "--sample-pan-x": `${(0.25 - focusX / 2) * 100}%`,
    "--sample-pan-y": `${(0.5 - focusY) * 100}%`,
  } as CSSProperties;
}

export function ParameterSample({ property, more, creature = false }: {
  property: DirectionParameterKey; more: boolean; creature?: boolean;
}) {
  const label = [...SCENE_DIRECTION_PARAMETERS, ...CREATURE_DIRECTION_PARAMETERS].find(({ key }) => key === property)!.label;
  const folder = creature ? "creature_property_samples" : "property_samples";
  const amount = creature ? more ? "Maximum" : "Minimum" : more ? "More" : "Less";
  return <div className={`property-sample-image comparison${more ? " more" : ""}`} style={cropStyle(property, more)}>
    <img src={samples[`../../resources/references/${folder}/${property}_comparison.png`]}
      alt={`${amount} ${label}${creature ? " creature sample" : ""}`} draggable={false} />
  </div>;
}
