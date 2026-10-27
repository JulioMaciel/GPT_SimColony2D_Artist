import type { AnnotationSnapshot, Reference } from "./types";

export const WALL_CONVENTION_ID = "two-face-wall/v1";
export const WALL_MODES = [
  { id: "thin-faces", label: "Thin faces", ratio: 3, proportion: "cap about 3× each face" },
  { id: "balanced", label: "Equal planes", ratio: 1, proportion: "cap and each face about equal" },
  { id: "broad-faces", label: "Broad faces", ratio: 2 / 3, proportion: "each face about 1½× the cap" },
] as const;
export type WallMode = (typeof WALL_MODES)[number]["id"];
export interface WallConvention { id: typeof WALL_CONVENTION_ID; mode: WallMode }
/** Fixed tile-sheet form of the broad-face mode. Keep its established prompt bytes and geometry. */
export const WALL_TILE_CONVENTION = {
  id: WALL_CONVENTION_ID, mode: "broad-faces" as const,
  generationInstruction: "Show a narrow continuous top cap, about 32 source pixels wide (8 final pixels), with two clearly visible material side faces inside the wall footprint. This applies to BOTH north-south and east-west runs. Carry the cap and both faces coherently through corners and junctions; close exposed ends with vertical end faces.",
};
export const WALL_CONVENTION_EXCEPTION = 'Wall construction uses the two-face convention shown in the Wall construction target and overrides "one consistent sprite perspective" for walls only; ground, props, roofs and paths stay orthographic top-down.';
export function isWallMode(value: unknown): value is WallMode {
  return WALL_MODES.some((mode) => mode.id === value);
}
export function wallConventionGeometry(convention: WallConvention) {
  const mode = WALL_MODES.find((mode) => mode.id === convention.mode)!;
  return `${convention.id} — ${mode.label}: ${mode.proportion}. Every affected wall run has a separate continuous cap and BOTH opposite masonry faces with readable courses: LEFT and RIGHT for north–south runs, NORTH and SOUTH for east–west runs. Apply only to the orientations and matching-instance scope explicitly requested; this convention does not expand the correction. Keep the faces symmetric in projected width, one shared combined cap-and-faces height relative to cells, and coherent exposed planes through corners, ends and junctions. Outlines, bevels and shadows do not count as faces. Preserve doors, cardinal axes, anchors and footprints. The selected mode governs cap-to-face proportions over the schematic reference and qualitative guide wording; keep its ratio approximate and visually judgeable rather than certifying pixel measurements.`;
}
export function wallConventionText(convention: WallConvention) {
  return `${wallConventionGeometry(convention)}\n${WALL_CONVENTION_EXCEPTION}`;
}

export const WALL_TARGET_ID = "north-south-wall-faces-v1";
export const WALL_FEATURES = ["left_lateral_face", "right_lateral_face", "narrow_top_cap"] as const;
export type WallAxis = "ns" | "ew";
export interface WallTargetSpec { annotation_id: string; axes: WallAxis[]; required_features: string[] }
type WallTargetAnnotation = Pick<AnnotationSnapshot, "id" | "comment" | "turns"> & Partial<Pick<AnnotationSnapshot, "instruction">> & { control_key?: string };
export function hasOpposingWallControlChanges(controls: { control_key: string; from_value: number; to_value: number }[]) {
  const height = controls.find((control) => control.control_key === "wall_height"),
    faces = controls.find((control) => control.control_key === "wall_faces");
  return !!height && !!faces && height.to_value < height.from_value && faces.to_value > faces.from_value;
}
export const HORIZONTAL_WALL_FEATURES = ["north_lateral_face", "south_lateral_face", "horizontal_narrow_top_cap"] as const;
export const CARDINAL_WALL_INSTRUCTION = "Use the cardinal construction reference for every affected wall orientation. NORTH-SOUTH runs require separate LEFT and RIGHT lateral masonry faces and their own narrow top cap. EAST-WEST runs require separate NORTH and SOUTH lateral masonry faces and their own narrow top cap. These are actual wall-height planes with visible courses, not coplanar stripes, dark edges, bevels or shadows. Use one consistent apparent height relative to world cells across matching horizontal and vertical walls. Preserve coherent exposed planes through corners, ends, intersections and door openings; never invent faces through occluding geometry or block a door. Keep the map camera, cardinal axes, anchors and footprints unchanged. Use only the orientation and scope requested; diagram labels, arrows and background never enter the artwork.";
export const WALL_TARGET_INSTRUCTION = "Draw BOTH left and right masonry side faces flanking a narrower central top cap on every affected north–south wall. These are three distinct structural planes inside the wall footprint. Each side face has visible surface area and masonry courses; an outline, bevel or ground shadow does not count. Keep the grid anchors and cardinal orientation. Rebuild the plane division instead of preserving the current full-width block tops. Match the diagram's geometry, using the scene's existing materials and drawing style; do not copy diagram text, arrows or background.";

export function wallTargetSpec(annotation: WallTargetAnnotation, note = ""): WallTargetSpec | undefined {
  // Control prose includes preservation constraints (for example, rock facets
  // preserve wall faces). Those mentions never turn a material control into a wall edit.
  const controlKey = annotation.control_key || (annotation.id.startsWith("control-") ? annotation.id.slice(8) : "");
  if (controlKey && !["wall_height", "wall_faces"].includes(controlKey)) return undefined;
  const statements = [annotation.comment, ...(annotation.turns || []).filter((t) => t.role === "user").map((t) => t.text), note];
  const userText = statements.slice(0, -1).join("\n");
  // Original human requests define scope; reviewer interpretations cannot opt in.
  if (!/\bwalls?\b/i.test(userText) || !/\bside|lateral|\bface|\bplane|\bdepth/i.test(userText)) return undefined;
  const scopeText = `${userText}\n${note}`;
  const namedOrientation = /\bvertical\b|\bhorizontal\b|north[\s–—-]*south|east[\s–—-]*west/i.test(scopeText);
  const pairedFaces = /\bboth\b|\bopposite\b|\bfaces\b|\bsides\b/i.test(scopeText);
  // Unoriented singular-face feedback remains an ordinary correction. It does
  // not authorize expanding the edit to both faces of every wall orientation.
  if (!namedOrientation && !pairedFaces) return undefined;
  let enabled = true;
  let axes: WallAxis[] = ["ns", "ew"];
  for (const statement of statements) {
    const ns = /\bvertical\b|north[\s–—-]*south/i.test(statement);
    const ew = /\bhorizontal\b|east[\s–—-]*west/i.test(statement);
    if (ns || ew) axes = [...(ns ? ["ns" as const] : []), ...(ew ? ["ew" as const] : [])];
    if (/\b(?:all|any|both)\s+(?:wall\s+)?(?:orientations|directions)|\ball\s+walls\b/i.test(statement)) axes = ["ns", "ew"];
    if (/\b(?:one|single)\s+(?:lateral\s+)?(?:side|face)|\bonly\s+(?:the\s+)?(?:left|right|north|south)\s+(?:side|face)\b/i.test(statement)) enabled = false;
    if (/\bboth\s+(?:lateral\s+)?(?:sides|faces)|\bleft\s+(?:and|&)\s+right\b|\bnorth\s+(?:and|&)\s+south\s+(?:side|face)/i.test(statement)) enabled = true;
    if (/\b(?:remove|delete)\b[^.\n]*\bwalls?\b|\b(?:keep|preserve)\b[^.\n]*\bwall\s+(?:geometry|sides?|faces?)\b[^.\n]*\b(?:unchanged|as is)\b|\b(?:do not|don't)\s+(?:change|redraw)\b[^.\n]*\bwalls?\b/i.test(statement)) enabled = false;
  }
  if (!enabled) return undefined;
  const required_features: string[] = [...(axes.includes("ns") ? WALL_FEATURES : []), ...(axes.includes("ew") ? HORIZONTAL_WALL_FEATURES : [])];
  if (axes.length === 2) required_features.push("orientation_height_consistency");
  if (axes.length === 2 || /\bcorner|\bintersection|\bjunction/i.test(userText)) required_features.push("corner_junction_continuity");
  return { annotation_id: annotation.id, axes, required_features };
}

export function usesWallSideTarget(annotation: WallTargetAnnotation, note = "") {
  return !!wallTargetSpec(annotation, note);
}

export function wallTargetInstruction(references: Reference[]) {
  const convention = references.find((ref) => ref.role === "Wall construction target" && ref.wall_convention)?.wall_convention;
  if (convention) return wallConventionText(convention);
  return references.some((ref) => ref.role === "Wall construction target" && ref.wall_targets?.length)
    ? CARDINAL_WALL_INSTRUCTION : WALL_TARGET_INSTRUCTION;
}

export function visualTargetRequirements(references: Reference[]) {
  const targets = new Map<string, { annotation_id: string; required_features: string[]; instruction?: string }>();
  for (const ref of references.filter((ref) => ref.role === "Wall construction target")) {
    const specifications = ref.wall_targets || (ref.target_annotation_ids || []).map((annotation_id) => ({ annotation_id, required_features: ref.required_features || [] }));
    for (const spec of specifications) {
      const previous = targets.get(spec.annotation_id);
      targets.set(spec.annotation_id, { annotation_id: spec.annotation_id,
        required_features: [...new Set([...(previous?.required_features || []), ...spec.required_features])],
        ...(ref.wall_convention ? { instruction: wallConventionText(ref.wall_convention) } : ref.wall_targets ? { instruction: CARDINAL_WALL_INSTRUCTION } : previous?.instruction ? { instruction: previous.instruction } : {}),
      });
    }
  }
  return [...targets.values()];
}
