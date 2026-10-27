import type { Weights } from "./types";

// Per-art feature, location and shape trials stay separate from global style controls.
export const CREATURE_FEATURES = [
  { key: "nose", label: "Nose", help: "From no nose to a faint mark, then a clearly defined nose.", detail: "a nose or species-appropriate snout detail", scope: "Change only the nose; keep the head identity and eyes." },
  { key: "mouth", label: "Mouth", help: "From no mouth to a faint line, then a distinct mouth.", detail: "a mouth line or species-appropriate mouth opening", scope: "Change only the mouth, without changing expression elsewhere or adding teeth unless requested." },
  { key: "teeth", label: "Teeth and fangs", help: "From no visible teeth to subtle teeth, then clearly readable teeth, fangs or tusks. A visible mouth is required.", detail: "existing species-appropriate teeth, fangs or tusks", scope: "Change visible dental features only. Teeth require Mouth above 0; preserve the species and expression, with no blood or gore." },
  { key: "eyebrow", label: "Eyebrows", help: "From no brows to light marks, then stronger defined brows.", detail: "separate eyebrow marks", scope: "Change brows only; preserve eyes and hair." },
  { key: "ears", label: "Ears", help: "From no visible ears to subtle shapes, then prominent species-specific ears.", detail: "species-appropriate ears", scope: "Change ears only, consistently in all relevant views; retain species through the other features." },
  { key: "hands", label: "Hands", help: "Small detached hands on humanoids. No arms or legs.", detail: "small detached pawn hands alongside the torso", scope: "Only humanoid pawns or humanoid monsters may show hands. Keep them compact, without arms, forearms, sleeves, dangling cuffs or weapons; never add hands or paws to wild creatures." },
  { key: "scar", label: "Scars", help: "From no scars to a faint mark, then clearly defined scarring.", detail: "a readable scar mark", scope: "Keep the same scar placement across matching views. No wounds or gore." },
  { key: "tattoo", label: "Tattoos", help: "From no tattoos to faint markings, then a clearly defined design.", detail: "simple tattoo markings", scope: "Keep the same tattoo design and placement across matching views. Use graphic marks, without lettering or extra accessories." },
  { key: "waist_position", label: "Waist position", help: "0: no waist or belt. Higher values move a visible waistline upward, from low to high.", detail: "a visible waistline at the selected height", scope: "Apply to humanoid pawn bodies. Treat the target as a relative height from low to high on the body; keep the same relative position when body height changes and repeat it across all three views. Move an existing belt or garment division with the waist when present, but add no belt or garment. Keep the lower-body silhouette clothed, compact and legless; no crotch detail or sexualized anatomy." },
  { key: "bottom_roundness", label: "Bottom roundness", help: "0: Current / inherit. 1: low, shallow lower curve. 50: mid, rounded bowl. 100: high, deep U-shaped base. Changes the lower contour only; head size and body height stay fixed.", detail: "the curvature of the lower body silhouette", scope: "Reshape only the lower silhouette where the sides curve into the base, consistently across north, east and south views. This named contour change overrides generic silhouette-preservation wording only at the bottom. Preserve Head size, Body height, body width, lowest body anchor, waist position, identity, clothing construction and cell alignment. Do not shorten the torso, inflate the whole body, add limbs, or copy sample proportions, faces, outfits or backgrounds. On equipment-only sheets, adjust only an existing garment's lower outline where it follows the source body; preserve garment anchors and empty cells, and never add a body." },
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
export function normalizeCreatureFeatureValue(key: CreatureFeatureKey, value: number | undefined) {
  const normalized = normalizeFeatureValue(value);
  return key === "waist_position" || key === "bottom_roundness" ? Math.min(100, normalized) : normalized;
}
export function creatureFeatureValues(values: Weights = {}): Weights {
  return Object.fromEntries(CREATURE_FEATURES.map(({ key }) => [key, normalizeCreatureFeatureValue(key, values[key])]));
}
/** Ordinary saves remember the existing style controls, never export feature trials. */
export function persistentCreatureWeights(current: Weights, edited: Weights): Weights {
  return { ...edited, ...creatureFeatureValues(current) };
}
export function creatureFeatureInstruction(key: CreatureFeatureKey, rawValue: number, values: Weights = {}) {
  const feature = CREATURE_FEATURES.find((item) => item.key === key)!;
  const value = normalizeCreatureFeatureValue(key, rawValue);
  if (key === "bottom_roundness") {
    if (value === 0) return "- Bottom roundness = 0 (Current / inherit): preserve the Parent or Source lower contour, or use the creature guide for new artwork. Withdraw the explicit rounding target without flattening the base or undoing an earlier image change; zero never removes the body.";
    const shape = value === 1 ? "a broad, almost flat base with a shallow lower arc and lightly rounded corners"
      : value < 50 ? "a shallow lower arc, gradually rounding the corners toward a bowl-shaped base"
      : value === 50 ? "a moderately rounded bowl-shaped base, between the shallow low sample and the deep U-shaped high sample"
      : value < 100 ? "a progressively deeper U-shaped lower curve, with the side-to-base turn rising higher toward the high sample"
      : "a deeply rounded U-shaped base, with the lower sides curving inward well above the lowest center point";
    return `- Bottom roundness = ${value}: use ${shape}. Absolute shape target on a 1–100 low-to-high scale (1 low, 50 mid, 100 high); interpolate between these shapes and reapply the same target without accumulating rounding across refinements. ${feature.scope}`;
  }
  if (key === "waist_position" && Number.isFinite(values._legacy_waist_definition)) {
    const legacy = values._legacy_waist_definition!;
    return legacy === 0
      ? "- Legacy Waist definition = 0: this saved target predates Waist position. Preserve the Parent or Source body and garment treatment as drawn; the old zero omitted a defined waist but did not specify belt removal or a position. Do not reinterpret it as the new no-waist-and-no-belt target. If Body height changes, carry the current waist/belt treatment at the same relative position."
      : `- Legacy Waist definition target ${legacy}: this saved target predates Waist position and records definition strength, not height. Preserve the existing Parent or Source waistline and belt placement without changing its location or definition; if Body height changes, carry its current position with the body at the same relative height. The new control is unchanged, so do not reinterpret this legacy number as a position.`;
  }
  if (value === 0) return key === "waist_position"
    ? "- Waist position = 0 (none): draw no waistline, waist division, separate lower abdomen or pelvis. Treat the whole body as above the waistline. Remove any belt from the creature, even if it appears in the Parent or Source; do not replace it with another waist marker. A base body remains one continuous smooth sexless doll form. For a belt-only equipment cell, leave the cell transparent. No legs, feet or crotch detail."
    : `- ${feature.label} = 0 (none): omit ${feature.detail} completely, including any visible in the Parent or Source. Zero means absent, never less emphasis or Current / inherit. ${feature.scope}`;
  if (key === "waist_position") {
    const placement = value === 1 ? "at the lowest visible waist position" : value === 100 ? "at the highest visible waist position" : `at low-to-high position ${value} on a 1–100 scale`;
    return `- Waist position = ${value}: draw a clearly readable waistline ${placement}. Apply the same relative position in every view, and keep it at that relative position as Body height changes. Move an existing belt or garment division to this height, but do not add a belt, garment, exposed skin, legs, feet or crotch detail. Keep a smooth sexless base body and clothed compact lower body.`;
  }
  if (key === "teeth" && normalizeFeatureValue(values.mouth) === 0) return `- ${feature.label} = ${value}: keep dental details hidden while Mouth = 0; do not add a visible mouth to reveal them. Increase the Mouth target to show teeth.`;
  const strength = value === 1 ? "very subtle, minimal but visible"
    : value <= 3 ? "increasingly readable and lightly defined"
    : value <= 6 ? "clearly defined and prominent" : "strongly prominent and well defined";
  return `- ${feature.label} = ${value}: draw ${feature.detail}, ${strength}. Larger positive values increase prominence and definition, not the number of features. ${feature.scope}`;
}
export const CREATURE_FEATURE_POLICY = "Creature feature controls (nose, mouth, teeth and fangs, eyebrows, ears, hands, scars and tattoos) are per-art presence targets: 0 means omit completely; 1 means visible but very subtle; larger positive integers mean greater prominence and definition. Waist position is a per-art location target: 0 removes the waist and belt; 1–100 places the waist from low to high on the body. Historical saved Waist definition targets preserve their Parent or Source treatment until the user changes Waist position. Bottom roundness is a per-art shape target: 0 means Current / inherit; 1 means a shallow lower arc, 50 a moderately rounded bowl, and 100 a deep U-shaped base. Change only that lower contour, holding head size, body height, width and lowest anchor fixed. These controls override conflicting guide text, species briefs and broader Face detail / Silhouette controls only for their named property. Teeth require Mouth above 0. Reapply the exact target on every view, even when unchanged from the Parent; do not accumulate emphasis across refinements. No arms, legs, feet or paws are permitted. The Hands control is the sole exception to the default no-hands silhouette and permits compact detached hands only on humanoid pawns or humanoid monsters when positive. Equipment-only sheets never acquire a body, face or hands; Waist position = 0 leaves a belt-only equipment cell transparent. These trials must never become learned global rules automatically; only the user's explicit Export features to global Art Direction command or manual guide editing establishes global feature rules.";
export function creatureFeatureInstructions(values: Weights) {
  return `${CREATURE_FEATURE_POLICY}\n${CREATURE_FEATURES.map(({ key }) => creatureFeatureInstruction(key, values[key], values)).join("\n")}`;
}

/** Keep score/highlight/reference learning from silently making experimental anatomy official. */
export function mentionsCreatureFeature(text: string) {
  const withoutDrawingStyle = text.replace(/\bhand[- ](?:drawn|inked|painted|crafted)\b/gi, "");
  return /\b(?:nos(?:e|es)|snouts?|muzzles?|mouths?|lips?|teeth|fangs?|tusks?|brows?|eyebrows?|ears?|hands?|fingers?|scars?|tattoos?|waists?|abdomens?|pelvi[sc]|hips?)\b/i.test(withoutDrawingStyle) ||
    /\bbottom[-_ ]roundness\b|\b(?:round(?:ed|er|ness|ing)?|curv(?:ed|ature)|u[- ]shaped|flat(?:ter)?|shallow|deep)\b[^.\n]{0,45}\b(?:bottom|base|lower (?:body|contour|edge|silhouette))\b|\b(?:bottom|lower (?:body|contour|edge|silhouette))\b[^.\n]{0,45}\b(?:round(?:ed|er|ness|ing)?|curv(?:ed|ature)|u[- ]shaped|flat(?:ter)?)\b/i.test(withoutDrawingStyle);
}
const featureBlock = /\n?<!-- creature-feature-defaults:start -->[\s\S]*?<!-- creature-feature-defaults:end -->\n?/g;
export function withGlobalCreatureFeatures(guide: string, values: Weights) {
  return `${guide.replace(featureBlock, "\n").trim()}\n\n<!-- creature-feature-defaults:start -->\n## Creature feature defaults — explicitly exported\nThese feature defaults apply to future creature artwork. Per-art feature targets override them.\n${CREATURE_FEATURES.map(({ key }) => creatureFeatureInstruction(key, values[key], values)).join("\n")}\n<!-- creature-feature-defaults:end -->`;
}
