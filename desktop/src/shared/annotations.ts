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
