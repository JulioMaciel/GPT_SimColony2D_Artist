import type { CreatureFeatureKey } from "../shared/creature-features";
import { creatureSampleCropStyle } from "./sample-crops";

const samples = import.meta.glob<string>(
  "../../resources/references/creature_property_samples/*_feature_comparison.png",
  { eager: true, query: "?url", import: "default" },
);

export function CreatureFeatureSample({ feature, level }: { feature: CreatureFeatureKey; level: 0 | 1 | 6 }) {
  const src = samples[`../../resources/references/creature_property_samples/${feature}_feature_comparison.png`];
  const amount = level === 0 ? "absent" : level === 1 ? "very subtle" : "defined";

  return <div className={`property-sample-image comparison creature-feature-image${level === 6 ? " more" : ""}${level === 1 ? " subtle" : ""}`}
    role="img" aria-label={`${feature} ${amount} creature sample`}>
    <img src={src} alt="" draggable={false} style={creatureSampleCropStyle(feature, level === 6)} />
    {level === 1 && <img className="feature-overlay" src={src} alt="" draggable={false} style={creatureSampleCropStyle(feature, true)} />}
  </div>;
}
