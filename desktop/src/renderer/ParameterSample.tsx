import { SCENE_DIRECTION_PARAMETERS, type DirectionParameterKey } from "../shared/direction-parameters";

const samples = import.meta.glob<string>(
  "../../resources/references/{property_samples,creature_property_samples}/*_comparison.png",
  { eager: true, query: "?url", import: "default" },
);

export function ParameterSample({ property, more, creature = false }: {
  property: DirectionParameterKey; more: boolean; creature?: boolean;
}) {
  const label = SCENE_DIRECTION_PARAMETERS.find(({ key }) => key === property)!.label;
  const folder = creature ? "creature_property_samples" : "property_samples";
  const amount = creature ? more ? "Maximum" : "Minimum" : more ? "More" : "Less";
  return <div className={`property-sample-image comparison${more ? " more" : ""}`}>
    <img src={samples[`../../resources/references/${folder}/${property}_comparison.png`]}
      alt={`${amount} ${label}${creature ? " creature sample" : ""}`} draggable={false} />
  </div>;
}
