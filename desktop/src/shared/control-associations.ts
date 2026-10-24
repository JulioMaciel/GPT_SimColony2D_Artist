import type { AnnotationSnapshot, ControlAssociationKind, ControlAssociationSnapshot } from "./types";
import { usesWallSideTarget } from "./wall-target";

type AssociationAnnotation = Pick<AnnotationSnapshot, "id" | "comment" | "turns"> & {
  slider_targets?: Record<string, number>;
};

// These are explicit user-language associations, not a general guess that a
// local correction authorizes changing a sheet-wide style control.
const DIRECT_ASSOCIATION_PHRASES: Record<string, string[]> = {
  interior_lines: ["interior line", "separation between", "torso and arm", "arm region", "garment division", "seam", "joint"],
  texture: ["surface texture", "surface marks", "fur marks", "scale marks", "cloth marks"],
  ornament: ["ornament", "decorative trim", "fastening", "decorative band"],
  accent_colors: ["accent color", "accent colour", "accent colors", "accent colours", "palette accents"],
};

function phraseMatches(text: string, phrase: string) {
  const normalized = phrase.trim().toLocaleLowerCase().replace(/[\s-]+/g, " ");
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, "i")
    .test(text.toLocaleLowerCase().replace(/[\s-]+/g, " "));
}

function userCorrectionText(annotation: AssociationAnnotation) {
  return [annotation.comment, ...(annotation.turns || []).filter((turn) => turn.role === "user").map((turn) => turn.text)]
    .filter(Boolean).join("\n");
}

export function associateControlWithCorrections(
  controlKey: string,
  annotations: AssociationAnnotation[],
  note = "",
  selectedValue?: number,
): ControlAssociationSnapshot {
  const directIds = annotations.filter((annotation) => {
    if (["wall_height", "wall_faces"].includes(controlKey))
      return usesWallSideTarget(annotation, note);
    const text = `${userCorrectionText(annotation)}\n${note}`;
    return (DIRECT_ASSOCIATION_PHRASES[controlKey] || []).some((phrase) => phraseMatches(text, phrase));
  }).map((annotation) => annotation.id);
  if (directIds.length) {
    const label = controlKey === "interior_lines" ? "Interior-line emphasis"
      : controlKey === "wall_height" ? "Wall apparent height"
      : controlKey === "wall_faces" ? "Wall side-face exposure" : controlKey;
    return { control_key: controlKey, relationship: "direct", annotation_ids: directIds,
      reason: `${label} directly addresses a property named by the correction.` };
  }

  const suggestedIds = annotations.filter((annotation) => Number.isFinite(annotation.slider_targets?.[controlKey]) &&
    (selectedValue === undefined || annotation.slider_targets?.[controlKey] === selectedValue))
    .map((annotation) => annotation.id);
  if (suggestedIds.length) return { control_key: controlKey, relationship: "suggested", annotation_ids: suggestedIds,
    reason: "A saved correction analysis suggested this control; include it only if you want the sheet-wide change to run." };

  const relationship: ControlAssociationKind = "unrelated";
  return { control_key: controlKey, relationship, annotation_ids: [],
    reason: "No direct correction link; this selected style change stays pending unless you include it." };
}

export function defaultControlChoice(hasCorrections: boolean, association: ControlAssociationSnapshot): "submit" | "defer" {
  if (!hasCorrections) return "submit";
  // Wall geometry already has a narrow, annotation-scoped relationship rule.
  // Sheet-wide drawing controls always need an individual user choice.
  return association.relationship === "direct" && ["wall_height", "wall_faces"].includes(association.control_key)
    ? "submit" : "defer";
}
