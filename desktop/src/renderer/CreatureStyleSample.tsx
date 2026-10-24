import { creatureEyeCropStyle, creatureSampleCropStyle } from "./sample-crops";

export type CreatureStyleProperty = "head_body_ratio" | "expression_intensity" | "facial_angularity" | "covering_structure" | "natural_markings" | "creature_wear" | "line_cleanliness" | "matte_transitions" | "eye_treatment";
type SampleKey = Exclude<CreatureStyleProperty, "eye_treatment">;

const comparisons = import.meta.glob<string>(
  "../../resources/references/creature_property_samples/*_comparison.png",
  { eager: true, query: "?url", import: "default" },
);
const eyeTreatmentAssets = import.meta.glob<string>(
  "../../resources/references/creature_property_samples/eye_treatment_options.png",
  { eager: true, query: "?url", import: "default" },
);

const treatments = ["CURRENT", "SOLID DARK", "PUPILS", "HOLLOW", "PALE", "GLOW"];
const treatmentDescriptions = [
  "Current eye treatment",
  "Solid dark eyes",
  "Outlined eyes with pupils",
  "Hollow eye sockets",
  "Pale eyes without glow",
  "Contained softly glowing eyes",
];

export function CreatureStyleSample({ property, more }: { property: SampleKey; more: boolean }) {
  const src = comparisons[`../../resources/references/creature_property_samples/${property}_comparison.png`];
  const direction = more ? "maximum" : "minimum";
  return <div className={`property-sample-image comparison creature-art-sample${more ? " more" : ""}`}
    role="img" aria-label={`${direction} ${property.replace(/_/g, " ")} creature sample`}>
    <img src={src} alt="" draggable={false} style={creatureSampleCropStyle(property, more)} />
  </div>;
}

export function CreatureEyeTreatmentSamples() {
  const src = eyeTreatmentAssets["../../resources/references/creature_property_samples/eye_treatment_options.png"];
  return <div className="property-sample-pair creature-eye-samples">
    {treatments.map((treatment, index) => <figure key={treatment}>
      <figcaption>{treatment}</figcaption>
      <div className="property-sample-image creature-art-sample creature-eye-cell" role="img"
        aria-label={treatmentDescriptions[index]}>
        <img src={src} alt="" draggable={false}
          style={creatureEyeCropStyle(index)} />
      </div>
    </figure>)}
  </div>;
}
