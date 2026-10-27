import { CONTROLS, DEFAULT_WEIGHTS, normalizeWeights } from "../shared/art";
import { CREATURE_CHOICE_CONTROLS, CREATURE_CONTROLS, CREATURE_WEIGHTS, isCreatureChoice, normalizeCreatureWeights, type StudioModule } from "../shared/creatures";
import { CONTROL_SEMANTICS, TWO_FACE_WALL_CONTROL_SEMANTICS, controlSemantic, controlStrength } from "../shared/control-semantics";
import { CREATURE_DIRECTION_PARAMETERS, isInheritedControl, LIGHTING_DIRECTIONS, SCENE_DIRECTION_PARAMETERS, SHARED_DIRECTION_PARAMETERS } from "../shared/direction-parameters";
import type { Weights } from "../shared/types";
import { CREATURE_FEATURES, creatureFeatureInstruction, isCreatureFeature } from "../shared/creature-features";

type ControlRow = readonly [string, string, number, string?];
type ControlInstructionsOptions = {
  keys?: readonly string[];
  title?: string;
  scope?: string;
  twoFaceWalls?: boolean;
  /** Included current or carried requests, after submit/defer choices are resolved. */
  submittedKeys?: readonly string[];
};

function rowsFor(module: StudioModule): readonly ControlRow[] {
  return (module === "creatures" ? CREATURE_CONTROLS : CONTROLS) as readonly ControlRow[];
}
function defaultsFor(module: StudioModule) {
  return module === "creatures" ? CREATURE_WEIGHTS : DEFAULT_WEIGHTS;
}
function optionalParameters(module: StudioModule) {
  return module === "creatures" ? [...SHARED_DIRECTION_PARAMETERS, ...CREATURE_DIRECTION_PARAMETERS] : SCENE_DIRECTION_PARAMETERS;
}
function optionalInstruction(key: string, label: string, value: number, parent: number | undefined, twoFaceWalls = false) {
  const wallSemantic = twoFaceWalls ? TWO_FACE_WALL_CONTROL_SEMANTICS[key] : undefined;
  const parameter = optionalParametersForKey(key);
  const semantic = CONTROL_SEMANTICS[key];
  const less = wallSemantic?.less || parameter?.less || semantic?.less || "less emphasis";
  const more = wallSemantic?.more || parameter?.more || semantic?.more || "more emphasis";
  const scope = wallSemantic?.scope || parameter?.scope || semantic?.scope || "Apply only to this named drawing property.";
  const replaces = wallSemantic ? undefined : parameter?.replaces;

  if (value === 0) {
    if (parent === undefined || parent === 0) return "";
    const inherit = ["ground_detail", "ground_variation", "water_detail", "line_cleanliness", "matte_transitions"].includes(key)
      ? "Preserve the Parent's visible treatment except where a submitted coordinated SVG treatment changes the overlapping property; Current / inherit withdraws this fine override."
      : "Preserve the Parent's visible treatment;";
    return `- ${label}: withdraw this explicit adjustment and use Current / inherit. ${inherit} zero does not mean to undo or reverse an earlier image change. ${scope}`;
  }
  if (parent !== undefined && value === parent) return "";

  const delta = value - (parent ?? 0);
  const strength = controlStrength(key, delta);
  const direction = delta > 0 ? "increase" : "decrease";
  const toward = delta > 0 ? more : less;
  const parentPhrase = parent === undefined ? "the Current / inherit treatment" : "the Parent";
  const finalPosition = value > 0
    ? "the more-emphasized side of Current / inherit"
    : "the less-emphasized side of Current / inherit";
  return `- ${label}: make a ${strength} ${direction} relative to ${parentPhrase}, toward ${toward}; the selected treatment remains on ${finalPosition}.${replaces ? ` This replaces only ${replaces}.` : ""} ${scope}`;
}

function optionalParametersForKey(key: string) {
  return [...SCENE_DIRECTION_PARAMETERS, ...SHARED_DIRECTION_PARAMETERS, ...CREATURE_DIRECTION_PARAMETERS].find((parameter) => parameter.key === key);
}

function creatureChoiceInstruction(key: string, value: number, parent: number | undefined) {
  const choice = CREATURE_CHOICE_CONTROLS.find((item) => item.key === key);
  if (!choice) return "";
  const index = Math.max(0, Math.min(choice.options.length - 1, Math.round(value)));
  if (parent !== undefined && index === parent) return "";
  if (index === 0) return parent === undefined ? "" : `- ${choice.label}: withdraw the explicit eye-treatment choice and inherit the current guide and Parent treatment; keep the same eye identity and view alignment.`;
  const wording = [
    "solid dark filled eye shapes, with no pupil highlight or emitted light",
    "outlined eyes with a clearly readable iris and pupil; matte, with no emitted light",
    "dark hollow eye sockets, without a pupil or glow",
    "solid pale opaque eyes, with no emitted light or halo",
    "subtly luminous eyes with a contained soft inner light; keep light inside the eyes with no halo, bloom, cast light or illumination on the face",
  ][index - 1];
  return `- ${choice.label}: use ${wording}. Apply only to the existing eyes, consistently in every applicable view; preserve their size, species and expression.`;
}

function standardInstruction(key: string, label: string, value: number, baseline: number, parent: number | undefined, module: StudioModule) {
  const semantic = controlSemantic(key, module);
  if (!semantic) return "";
  if (parent === undefined && value === baseline) return "";
  if (parent !== undefined && value === parent) return "";

  const toward = value < baseline ? semantic.less : semantic.more;
  const scope = semantic.scope;

  if (parent === undefined) {
    return `- ${label}: use a ${controlStrength(key, value - baseline)} adjustment toward ${toward} compared with the documented base style (${semantic.baseline}). ${scope}`;
  }
  const delta = value - parent;
  const movement = delta > 0 ? "increase" : "decrease";
  const strength = controlStrength(key, delta);
  const finalRelation = value === baseline
    ? `return to the documented base-style level (${semantic.baseline})`
    : value < baseline
      ? `finish below the documented base-style level (${semantic.baseline}) with ${semantic.less}`
      : `finish above the documented base-style level (${semantic.baseline}) with ${semantic.more}`;
  return `- ${label}: make a ${strength} ${movement} relative to the Parent, toward ${delta > 0 ? semantic.more : semantic.less}; ${finalRelation}. ${scope}`;
}

/** Compile saved numeric controls into property-scoped directions for image requests. */
export function controlInstructions(
  module: StudioModule,
  values: Weights,
  parent?: Weights,
  options: ControlInstructionsOptions = {},
) {
  const normalize = module === "creatures" ? normalizeCreatureWeights : normalizeWeights;
  const targets = normalize(values), before = parent ? normalize(parent) : undefined;
  const defaults = defaultsFor(module);
  const allowed = options.keys ? new Set(options.keys) : undefined;
  const lines = rowsFor(module).flatMap(([key, label]) => {
    if (allowed && !allowed.has(key)) return [];
    const target = targets[key];
    const prior = before?.[key];
    if (module === "creatures" && key === "bottom_roundness") {
      if (target === (prior ?? defaults[key])) return [];
      return [creatureFeatureInstruction(key, target, targets)];
    }
    if (module === "creatures" && isCreatureChoice(key)) {
      const instruction = creatureChoiceInstruction(key, target, before ? prior : undefined);
      return instruction ? [instruction] : [];
    }
    const instruction = isInheritedControl(key)
      ? optionalInstruction(key, label, target, before ? prior : undefined, options.twoFaceWalls)
      : standardInstruction(key, label, target, defaults[key], before ? prior : undefined, module);
    return instruction ? [instruction] : [];
  });
  const submitted = new Set(options.submittedKeys ?? rowsFor(module).flatMap(([key]) =>
    targets[key] !== (before?.[key] ?? defaults[key]) ? [key] : []));
  const svg = (!allowed || allowed.has("svg_style")) && submitted.has("svg_style");
  if (svg) {
    const fineKeys = module === "creatures" ? ["texture", "line_cleanliness", "matte_transitions"] : ["texture", "ground_detail", "gradient_colors", "variation", "ground_variation", "water_detail"];
    const fine = rowsFor(module).filter(([key]) => fineKeys.includes(key) &&
      submitted.has(key) && (!isInheritedControl(key) || targets[key] !== 0) && (!allowed || allowed.has(key))).map(([, label]) => label);
    lines.push(`- SVG treatment precedence: coordinate contours, surface marks and matte color areas. ${fine.length
      ? `Specifically submitted fine adjustments (${fine.join(", ")}) take precedence only for their named property and material; retain the other SVG effects.`
      : "No specific fine adjustment was submitted; unchanged or deferred fine-control values do not cancel the coordinated treatment."} ${module === "scenes" ? "Ground-specific marks take precedence over general Surface texture on natural ground. " : ""}Do not move sibling numeric targets.`);
    // Carried requests may retain older frozen instructions even when their target is unchanged.
    if (module === "creatures" && before && targets.svg_style === before.svg_style)
      lines.push(`- Creature SVG material guidance for the carried direction: ${controlSemantic("svg_style", module)!.scope}`);
  }
  const lighting = module === "scenes" && targets.lighting_directionality > 0 &&
    (!allowed || allowed.has("lighting_directionality")) && targets.lighting_direction !== 0 &&
    (!before || targets.lighting_directionality !== before.lighting_directionality || targets.lighting_direction !== before.lighting_direction)
    ? `\n- Shared form-shading direction: from ${LIGHTING_DIRECTIONS[targets.lighting_direction]}. Use it consistently on structures; it is not a new light source.`
    : "";
  if (!lines.length && !lighting) return "";

  const title = options.title || "ART-DIRECTION CONTROL INTENT";
  const scope = options.scope ? ` Apply these changes only to ${options.scope}.` : "";
  const fixedRules = module === "creatures"
    ? "Never override camera, creature identity, fixed exclusions against arms, legs, feet and paws, asset type, directional views, shared sheet alignment, lower body anchor or transparency. Head size and Body height change only under their named independent controls; preserve cell margins and repeat each selected value across views."
    : "Never override camera, cardinal orientation, square grid, footprints, required wall planes, connected paths, identity, asset type, anchors or transparency.";
  const preservation = svg
    ? "For a refinement, compare changed standard controls with the Parent. Preserve unchanged properties except the contour treatment, surface marks and matte color-area simplification coordinated by the submitted SVG drawing style change; specific submitted fine adjustments refine only their own scope."
    : "For a refinement, compare changed standard controls with the Parent and preserve every unchanged control's visible treatment.";
  const base = `A selected control direction overrides conflicting guide wording only for its named property and scope; every unlisted guide rule stays in force. For a new image, a standard control's saved default means the documented base-style treatment. ${preservation} Optional controls use Current / inherit at zero; when an active Parent adjustment is reset to zero, inherit its visible treatment instead of trying to reverse it. Latest user notes and corrections still take precedence. ${fixedRules} Strength words are provisional per-control descriptions, not visual percentages.${scope}`;
  return `${title}\n${base}\n${lines.join("\n")}${lighting}`;
}

/** Kept as a focused helper for callers and tests that need only signed parameters. */
export function directionParameterInstructions(module: StudioModule, values: Weights, parent?: Weights) {
  const keys = ["outline_hierarchy", ...optionalParameters(module).map(({ key }) => key)];
  return controlInstructions(module, values, parent, {
    keys,
    title: "EXPLICIT ART-DIRECTION PARAMETER SCOPE",
  });
}

/** Instructions used by highlight reviewers to return targets in the saved control contract. */
export function controlSuggestionGuidance(module: StudioModule) {
  return rowsFor(module).map(([key, label]) => {
    if (key === "bottom_roundness") return `- ${key} (${label}): integer from 0 to 100; 0 means Current / inherit and preserves the Parent or Source lower contour. Positive values are absolute shape targets: 1 = low, shallow arc; 50 = mid, rounded bowl; 100 = high, deep U-shaped base. Never interpret zero as absent or change body proportions. ${CREATURE_FEATURES.find((feature) => feature.key === key)!.scope}`;
    if (isCreatureFeature(key)) return key === "waist_position"
      ? `- ${key} (${label}): integer from 0 to 100; 0 means no waist or belt, and positive values place the waist from low to high. Never suggest a value outside this range. ${CREATURE_FEATURES.find((feature) => feature.key === key)!.scope}`
      : `- ${key} (${label}): nonnegative integer presence target; 0 omits the feature completely, 1 draws it very subtly, higher values make it more prominent and defined. Never suggest a negative feature value. ${CREATURE_FEATURES.find((feature) => feature.key === key)!.scope}`;
    const choice = module === "creatures" && isCreatureChoice(key) ? CREATURE_CHOICE_CONTROLS.find((item) => item.key === key) : undefined;
    if (choice) return `- ${key} (${label}): integer choice index only: ${choice.options.map((option, index) => `${index} = ${option}`).join("; ")}. Zero inherits the current guide and Parent treatment. Suggest a changed option only when the user explicitly requests an eye treatment.`;
    const parameter = optionalParametersForKey(key);
    const semantic = controlSemantic(key, module);
    if (isInheritedControl(key)) {
      const less = parameter?.less || semantic?.less || "less emphasis";
      const more = parameter?.more || semantic?.more || "more emphasis";
      const scope = parameter?.scope || semantic?.scope || "Apply only to the named property.";
      return `- ${key} (${label}): signed offset; 0 means Current / inherit, negative moves toward ${less}, and positive moves toward ${more}. ${scope}`;
    }
    if (!semantic) return "";
    return `- ${key} (${label}): absolute saved target; the control default is the base-style level (${semantic.baseline}); lower moves toward ${semantic.less}, higher toward ${semantic.more}. ${semantic.scope}`;
  }).filter(Boolean).join("\n");
}
