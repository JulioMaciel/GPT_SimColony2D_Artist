import { DEFAULT_WEIGHTS, describeWeightChange, normalizeWeights } from "../shared/art";
import { CREATURE_WEIGHTS, normalizeCreatureWeights, type StudioModule } from "../shared/creatures";
import { LIGHTING_DIRECTIONS, SCENE_DIRECTION_PARAMETERS, SHARED_DIRECTION_PARAMETERS } from "../shared/direction-parameters";
import type { Weights } from "../shared/types";

const legacyScopes: Record<string, string> = {
  svg_style: "SVG drawing style controls contour/path cleanliness: its explicit setting supersedes hand-inked irregularity qualifiers, while preserving master shape identity and PNG output",
  variation: "Hand-drawn variation controls contour irregularity within fixed footprints; SVG drawing style controls path cleanliness, so reconcile both without changing construction geometry",
  texture: "Surface texture controls the amount of selective drawn marks instead of a fixed sparse-mark amount; keep marks crisp and material-specific, with no photographic grain, blur or noise replacing structure",
  shading: "Shading depth controls matte form-shadow contrast instead of a fixed modest depth; preserve legible midtones, ambient lighting and the matte drawing language",
  gradient_colors: "Gradient colors controls restrained matte transitions within existing forms instead of mandatory flat fills; no gloss, blur, glow or new illumination",
  outlines: "Outline emphasis controls overall outer-contour strength instead of a fixed stronger-outline preference; preserve crisp, readable silhouettes and existing material colors",
};

// Freeze the same scoped authority into the image brief and developer instructions.
// Zero optional offsets add no text; saved guide documents remain unchanged.
export function directionParameterInstructions(module: StudioModule, values: Weights, parent?: Weights) {
  const creature = module === "creatures";
  const normalize = creature ? normalizeCreatureWeights : normalizeWeights;
  const targets = normalize(values), base = parent ? normalize(parent) : undefined;
  const defaults = creature ? CREATURE_WEIGHTS : DEFAULT_WEIGHTS;
  const parameters = creature ? SHARED_DIRECTION_PARAMETERS : SCENE_DIRECTION_PARAMETERS;
  const optional = parameters.filter(({ key }) => targets[key] !== 0);
  const legacy = Object.entries(legacyScopes).filter(([key]) => key in defaults &&
    (targets[key] !== defaults[key] || !!base && targets[key] !== base[key]));
  if (!optional.length && !legacy.length) return "";
  const lines = optional.map((parameter) => {
    const value = targets[parameter.key];
    return `- ${parameter.label}: signed offset ${value}; ${value > 0 ? parameter.more : parameter.less}. Replaces only ${parameter.replaces}. ${parameter.scope}${base ? ` Parent offset ${base[parameter.key]}; change: ${describeWeightChange(base[parameter.key], value)}. An unchanged offset preserves the parent's treatment.` : ""}`;
  });
  if (!creature && targets.lighting_directionality > 0) lines.push(targets.lighting_direction
    ? `- Shared form-shading light direction: from ${LIGHTING_DIRECTIONS[targets.lighting_direction]}. Use the same direction on all structures and orientations; this is not a new light source.`
    : "- Shared form-shading light direction: retain the existing scene's consistent direction; if none is established, use north-west consistently. Do not change camera or add a light source.");
  lines.push(...legacy.map(([key, scope]) => `- ${scope}. Target weight ${targets[key]}${base ? `; parent weight ${base[key]}; change: ${describeWeightChange(base[key], targets[key])}` : ""}.`));
  return `EXPLICIT ART-DIRECTION PARAMETER SCOPE\nThe user explicitly selected the listed drawing adjustments. For these specific properties only, the listed controls take precedence over conflicting fixed style adjectives or quantities in the baseline guide, learned preferences, master-style description and style clauses of the locked rules. The latest user note and highlighted corrections still take precedence. Every unlisted guide rule stays in force. Zero optional offsets mean Current / inherit and request no adjustment; signed offsets express relative emphasis, not measured visual percentages. Preserve the dark medieval master identity, material palette, crispness, readability and all subject exclusions. Never override camera, cardinal orientation, square grid, footprints, required wall planes, connected paths, anatomy, adult identity, asset type, directional views, anchors or transparency. Apply no repeated change when an offset is unchanged. Scene-specific material controls govern their material only and take precedence over general shape/detail controls within that scope.\n${lines.join("\n")}\n${creature ? "CREATURE SCOPE: Apply matching rendering changes consistently across north, east and south, including separate equipment where applicable. Keep species, gender, outfit identity, source garment alignment and natural species colors. Add no scenery, ground, shadows, limbs, weapons, garments or extra subjects." : "SCENE SCOPE: Controls affect existing relevant materials and assets only. Add no absent rocks, water, foliage, accents or gameplay objects; keep biome and explicit scene content. Shape abstraction cannot remove required construction planes or merge gameplay objects."}`;
}
