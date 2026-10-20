import type { AnnotationSnapshot, Reference } from "./types";

export const WALL_TARGET_ID = "north-south-wall-faces-v1";
export const WALL_FEATURES = ["left_lateral_face", "right_lateral_face", "narrow_top_cap"] as const;
export type WallAxis = "ns" | "ew";
export interface WallTargetSpec { annotation_id: string; axes: WallAxis[]; required_features: string[] }
export const HORIZONTAL_WALL_FEATURES = ["north_lateral_face", "south_lateral_face", "horizontal_narrow_top_cap"] as const;
export const CARDINAL_WALL_INSTRUCTION = "Use the cardinal construction reference for every affected wall orientation. NORTH-SOUTH runs require separate LEFT and RIGHT lateral masonry faces and their own narrow top cap. EAST-WEST runs require separate NORTH and SOUTH lateral masonry faces and their own narrow top cap. These are actual wall-height planes with visible courses, not coplanar stripes, dark edges, bevels or shadows. Use one consistent apparent height relative to world cells across matching horizontal and vertical walls. Preserve coherent exposed planes through corners, ends, intersections and door openings; never invent faces through occluding geometry or block a door. Keep the map camera, cardinal axes, anchors and footprints unchanged. Use only the orientation and scope requested; diagram labels, arrows and background never enter the artwork.";
export const WALL_TARGET_INSTRUCTION = "Draw BOTH left and right masonry side faces flanking a narrower central top cap on every affected north–south wall. These are three distinct structural planes inside the wall footprint. Each side face has visible surface area and masonry courses; an outline, bevel or ground shadow does not count. Keep the grid anchors and cardinal orientation. Rebuild the plane division instead of preserving the current full-width block tops. Match the diagram's geometry, using the scene's existing materials and drawing style; do not copy diagram text, arrows or background.";

export function wallTargetSpec(annotation: AnnotationSnapshot, note = ""): WallTargetSpec | undefined {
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

export function usesWallSideTarget(annotation: AnnotationSnapshot, note = "") {
  return !!wallTargetSpec(annotation, note);
}

export function wallTargetInstruction(references: Reference[]) {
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
        ...(ref.wall_targets ? { instruction: CARDINAL_WALL_INSTRUCTION } : previous?.instruction ? { instruction: previous.instruction } : {}),
      });
    }
  }
  return [...targets.values()];
}
