import type { Annotation, Library } from "./types";

// Follow only this branch: sibling versions and other scenes are not edit history.
export function branchAnnotations(
  library: Pick<Library, "revisions" | "annotations">,
  sceneId: string,
  revisionId: string,
): Annotation[] {
  const revisions = new Map(library.revisions.map((revision) => [revision.id, revision]));
  const branch = new Set<string>();
  let current = revisionId;
  while (current && !branch.has(current)) {
    const revision = revisions.get(current);
    if (!revision || revision.scene_id !== sceneId) break;
    branch.add(current);
    current = revision.parent_id;
  }
  const order = [...branch].reverse();
  return library.annotations
    .filter((annotation) => annotation.scene_id === sceneId &&
      branch.has(annotation.revision_id) && annotation.status !== "dismissed")
    .sort((a, b) => order.indexOf(a.revision_id) - order.indexOf(b.revision_id) ||
      a.created_at.localeCompare(b.created_at));
}

export const includesAnnotation = (annotation: Annotation) =>
  annotation.status !== "dismissed" && annotation.excluded_from_refinement !== true;

export function annotationInstructionSource(annotation: Pick<Annotation, "instruction_source">): "generated" | "user_edited" {
  return annotation.instruction_source ?? "generated";
}

export function annotationIdentity(annotation: Pick<Annotation, "revision_id" | "image_hash" | "points" | "comment"> & Partial<Pick<Annotation, "turns" | "regions">>) {
  return JSON.stringify([annotation.revision_id, annotation.image_hash, annotation.points,
    annotation.comment.trim(), (annotation.turns || []).filter((turn) => turn.role === "user").map((turn) => turn.text), annotation.regions || null]);
}

/** Keep history intact; prefer the analyzed copy of an equivalent included request. */
export function uniqueAnnotations(annotations: Annotation[]) {
  const unique = new Map<string, Annotation>();
  for (const annotation of annotations) {
    const identity = annotationIdentity(annotation), previous = unique.get(identity);
    if (!previous || !["ready", "applied"].includes(previous.status) && ["ready", "applied"].includes(annotation.status))
      unique.set(identity, annotation);
  }
  return [...unique.values()];
}
