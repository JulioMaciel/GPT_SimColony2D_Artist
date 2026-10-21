import type { Weights } from "./types";

// Presence controls are deliberately separate from signed / inherited style controls.
export const CREATURE_FEATURES = [
  { key: "nose", label: "Nose", help: "From no nose to a faint mark, then a clearly defined nose.", detail: "a nose or species-appropriate snout detail", scope: "Change only the nose; keep the head identity and eyes." },
  { key: "mouth", label: "Mouth", help: "From no mouth to a faint line, then a distinct mouth.", detail: "a mouth line or species-appropriate mouth opening", scope: "Change only the mouth, without changing expression elsewhere or adding teeth unless requested." },
  { key: "teeth", label: "Teeth and fangs", help: "From no visible teeth to subtle teeth, then clearly readable teeth, fangs or tusks. A visible mouth is required.", detail: "existing species-appropriate teeth, fangs or tusks", scope: "Change visible dental features only. Teeth require Mouth above 0; preserve the species and expression, with no blood or gore." },
  { key: "eyebrow", label: "Eyebrows", help: "From no brows to light marks, then stronger defined brows.", detail: "separate eyebrow marks", scope: "Change brows only; preserve eyes and hair." },
  { key: "ears", label: "Ears", help: "From no visible ears to subtle shapes, then prominent species-specific ears.", detail: "species-appropriate ears", scope: "Change ears only, consistently in all relevant views; retain species through the other features." },
  { key: "hands", label: "Hands", help: "Small detached hands on humanoids. No arms or legs.", detail: "small detached pawn hands alongside the torso", scope: "Only humanoid pawns or humanoid monsters may show hands. Keep them compact, without arms, forearms, sleeves, dangling cuffs or weapons; never add hands or paws to wild creatures." },
  { key: "scar", label: "Scars", help: "From no scars to a faint mark, then clearly defined scarring.", detail: "a readable scar mark", scope: "Keep the same scar placement across matching views. No wounds or gore." },
  { key: "tattoo", label: "Tattoos", help: "From no tattoos to faint markings, then a clearly defined design.", detail: "simple tattoo markings", scope: "Keep the same tattoo design and placement across matching views. Use graphic marks, without lettering or extra accessories." },
  { key: "waist", label: "Waist definition", help: "0: clothing covers the body. Higher: a defined waist, lower abdomen and pelvis. Still no legs.", detail: "a defined waist with a separate lower abdomen and compact pelvis", scope: "Apply only to humanoid pawn bodies. Higher values let upper-body garments end at the waist and reveal a distinct clothed lower abdomen and pelvis, still with no legs, feet or crotch detail. A base body stays a smooth sexless doll; never copy sexualized anatomy from references." },
] as const;
export type CreatureFeatureKey = (typeof CREATURE_FEATURES)[number]["key"];
export const CREATURE_FEATURE_CONTROLS = CREATURE_FEATURES.map(({ key, label, help }) =>
  [key, label, 0, help] as const);

export function isCreatureFeature(key: string): key is CreatureFeatureKey {
  return CREATURE_FEATURES.some((feature) => feature.key === key);
}
export function normalizeFeatureValue(value: number | undefined) {
  return Number.isFinite(value) ? Math.max(0, Math.round(value!)) : 0;
}
export function creatureFeatureValues(values: Weights = {}): Weights {
  return Object.fromEntries(CREATURE_FEATURES.map(({ key }) => [key, normalizeFeatureValue(values[key])]));
}
/** Ordinary saves remember the existing style controls, never export feature trials. */
export function persistentCreatureWeights(current: Weights, edited: Weights): Weights {
  return { ...edited, ...creatureFeatureValues(current) };
}
export function creatureFeatureInstruction(key: CreatureFeatureKey, rawValue: number, values: Weights = {}) {
  const feature = CREATURE_FEATURES.find((item) => item.key === key)!;
  const value = normalizeFeatureValue(rawValue);
  if (value === 0) return key === "waist"
    ? "- Waist definition = 0 (none): no visible waist division, lower abdomen or separate pelvis. On outfitted pawns, upper-body clothing covers the entire compact body; the waist is only implied below it. On base bodies, use one continuous sexless doll mass. No legs or feet."
    : `- ${feature.label} = 0 (none): omit ${feature.detail} completely, including any visible in the Parent or Source. Zero means absent, never less emphasis or Current / inherit. ${feature.scope}`;
  if (key === "teeth" && normalizeFeatureValue(values.mouth) === 0) return `- ${feature.label} = ${value}: keep dental details hidden while Mouth = 0; do not add a visible mouth to reveal them. Increase the Mouth target to show teeth.`;
  const strength = value === 1 ? "very subtle, minimal but visible"
    : value <= 3 ? "increasingly readable and lightly defined"
    : value <= 6 ? "clearly defined and prominent" : "strongly prominent and well defined";
  return `- ${feature.label} = ${value}: draw ${feature.detail}, ${strength}. Larger positive values increase prominence and definition, not the number of features. ${feature.scope}`;
}
export const CREATURE_FEATURE_POLICY = "Creature feature controls (nose, mouth, teeth and fangs, eyebrows, ears, hands, scars, tattoos and waist) are per-art presence targets: 0 means omit completely; 1 means visible but very subtle; larger positive integers mean greater prominence and definition. They override conflicting guide text, species briefs and broader Face detail / Silhouette controls only for that feature. Teeth require Mouth above 0. Reapply the exact target on every view, even when unchanged from the Parent; do not accumulate emphasis across refinements. No arms, legs, feet or paws are permitted. The Hands control is the sole exception to the default no-hands silhouette and permits compact detached hands only on humanoid pawns or humanoid monsters when positive. Equipment-only sheets never acquire a body, face or hands; waist affects garment fit only. These trials must never become learned global rules automatically; only the user's explicit Export features to global Art Direction command or manual guide editing establishes global feature rules.";
export function creatureFeatureInstructions(values: Weights) {
  return `${CREATURE_FEATURE_POLICY}\n${CREATURE_FEATURES.map(({ key }) => creatureFeatureInstruction(key, values[key], values)).join("\n")}`;
}

/** Keep score/highlight/reference learning from silently making experimental anatomy official. */
export function mentionsCreatureFeature(text: string) {
  const withoutDrawingStyle = text.replace(/\bhand[- ](?:drawn|inked|painted|crafted)\b/gi, "");
  return /\b(?:nos(?:e|es)|snouts?|muzzles?|mouths?|lips?|teeth|fangs?|tusks?|brows?|eyebrows?|ears?|hands?|fingers?|scars?|tattoos?|waists?|abdomens?|pelvi[sc]|hips?)\b/i.test(withoutDrawingStyle);
}
const featureBlock = /\n?<!-- creature-feature-defaults:start -->[\s\S]*?<!-- creature-feature-defaults:end -->\n?/g;
export function withGlobalCreatureFeatures(guide: string, values: Weights) {
  return `${guide.replace(featureBlock, "\n").trim()}\n\n<!-- creature-feature-defaults:start -->\n## Creature feature defaults — explicitly exported\nThese feature defaults apply to future creature artwork. Per-art feature targets override them.\n${CREATURE_FEATURES.map(({ key }) => creatureFeatureInstruction(key, values[key], values)).join("\n")}\n<!-- creature-feature-defaults:end -->`;
}
