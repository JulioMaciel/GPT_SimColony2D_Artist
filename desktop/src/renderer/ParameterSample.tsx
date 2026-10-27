import { CREATURE_DIRECTION_PARAMETERS, SCENE_DIRECTION_PARAMETERS, type DirectionParameterKey } from "../shared/direction-parameters";
import { creatureSampleCropStyle, sampleCropStyle, type SampleCrop } from "./sample-crops";

const samples = import.meta.glob<string>(
  "../../resources/references/{property_samples,creature_property_samples}/*_comparison.png",
  { eager: true, query: "?url", import: "default" },
);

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
  shape_abstraction: { zoom: 1.12 },
  lighting_directionality: { zoom: 1.12 },
  line_cleanliness: { zoom: 1.16 },
  matte_transitions: { zoom: 1.16 },
};

export function ParameterSample({ property, more, creature = false }: {
  property: DirectionParameterKey; more: boolean; creature?: boolean;
}) {
  const label = [...SCENE_DIRECTION_PARAMETERS, ...CREATURE_DIRECTION_PARAMETERS].find(({ key }) => key === property)!.label;
  const folder = creature ? "creature_property_samples" : "property_samples";
  const amount = creature ? more ? "Maximum" : "Minimum" : more ? "More" : "Less";
  return <div className={`property-sample-image comparison${more ? " more" : ""}`}>
    <img src={samples[`../../resources/references/${folder}/${property}_comparison.png`]}
      style={creature ? creatureSampleCropStyle(property, more) : sampleCropStyle(sampleCrops[property], { column: more ? 1 : 0 })}
      alt={`${amount} ${label}${creature ? " creature sample" : ""}`} draggable={false} />
  </div>;
}
