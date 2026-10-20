import { CONTROLS, DEFAULT_WEIGHTS, normalizeWeights } from "../shared/art";
import { CREATURE_CONTROLS, CREATURE_WEIGHTS, normalizeCreatureWeights, type StudioModule } from "../shared/creatures";
import { CONTROL_SEMANTICS, controlStrength } from "../shared/control-semantics";
import { isInheritedControl, LIGHTING_DIRECTIONS, SCENE_DIRECTION_PARAMETERS, SHARED_DIRECTION_PARAMETERS } from "../shared/direction-parameters";
import type { Weights } from "../shared/types";

type ControlRow = readonly [string, string, number, string?];
type ControlInstructionsOptions = {
  keys?: readonly string[];
  title?: string;
  scope?: string;
};

function rowsFor(module: StudioModule): readonly ControlRow[] {
  return (module === "creatures" ? CREATURE_CONTROLS : CONTROLS) as readonly ControlRow[];
}
function defaultsFor(module: StudioModule) {
  return module === "creatures" ? CREATURE_WEIGHTS : DEFAULT_WEIGHTS;
}
function optionalParameters(module: StudioModule) {
  return module === "creatures" ? SHARED_DIRECTION_PARAMETERS : SCENE_DIRECTION_PARAMETERS;
}
function optionalInstruction(key: string, label: string, value: number, parent: number | undefined) {
  const parameter = optionalParametersForKey(key);
  const semantic = CONTROL_SEMANTICS[key];
  const less = parameter?.less || semantic?.less || "less emphasis";
  const more = parameter?.more || semantic?.more || "more emphasis";
  const scope = parameter?.scope || semantic?.scope || "Apply only to this named drawing property.";
  const replaces = parameter?.replaces;

  if (value === 0) {
    if (parent === undefined || parent === 0) return "";
    return `- ${label}: withdraw this explicit adjustment and use Current / inherit. Preserve the Parent's visible treatment; zero does not mean to undo or reverse an earlier image change. ${scope}`;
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
  return [...SCENE_DIRECTION_PARAMETERS, ...SHARED_DIRECTION_PARAMETERS].find((parameter) => parameter.key === key);
}

function standardInstruction(key: string, label: string, value: number, baseline: number, parent: number | undefined) {
  const semantic = CONTROL_SEMANTICS[key];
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
    const instruction = isInheritedControl(key)
      ? optionalInstruction(key, label, target, before ? prior : undefined)
      : standardInstruction(key, label, target, defaults[key], before ? prior : undefined);
    return instruction ? [instruction] : [];
  });
  if (!lines.length) return "";

  const title = options.title || "ART-DIRECTION CONTROL INTENT";
  const scope = options.scope ? ` Apply these changes only to ${options.scope}.` : "";
  const base = `A selected control direction overrides conflicting guide wording only for its named property and scope; every unlisted guide rule stays in force. For a new image, a standard control's saved default means the documented base-style treatment. For a refinement, compare changed standard controls with the Parent and preserve every unchanged control's visible treatment. Optional controls use Current / inherit at zero; when an active Parent adjustment is reset to zero, inherit its visible treatment instead of trying to reverse it. Latest user notes and corrections still take precedence. Never override camera, cardinal orientation, square grid, footprints, required wall planes, connected paths, anatomy, identity, asset type, directional views, anchors or transparency. Strength words are provisional per-control descriptions, not visual percentages.${scope}`;
  const lighting = module === "scenes" && targets.lighting_directionality > 0 &&
    (!before || targets.lighting_directionality !== before.lighting_directionality || targets.lighting_direction !== before.lighting_direction)
    ? `\n- Shared form-shading direction: from ${LIGHTING_DIRECTIONS[targets.lighting_direction]}. Use it consistently on structures; it is not a new light source.`
    : "";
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
    const parameter = optionalParametersForKey(key);
    const semantic = CONTROL_SEMANTICS[key];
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
