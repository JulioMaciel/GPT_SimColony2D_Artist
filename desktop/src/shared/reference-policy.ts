import { isCreature } from "./creatures";
import type { Job, Reference, Scene } from "./types";

export const isMasterReference = (reference: Pick<Reference, "role">) => /master/i.test(reference.role);

/** Library attachments eligible for a NEW request, excluding conditional anchors. */
export function referencesForScene(references: Reference[], scene: Scene) {
  const creature = isCreature(scene), environment = !creature && !scene.terrain && !scene.paths && !scene.walls;
  return references.filter((ref) => ref.active !== false && ref.role !== "Style anchor" &&
    (creature || !isMasterReference(ref)) &&
    (ref.scene_id === scene.id || !ref.scene_id && (environment || isMasterReference(ref))));
}

/** Historical evidence must reflect the request, even if current policy changed. */
export function sentDrawingReferences(job: Job | undefined): Reference[] {
  return job?.references.filter((ref) => ref.generation_use !== false) || [];
}

export const LEGACY_CHARACTER_DIRECTION = "Match the master character sheet's shape design, muted color relationships, line hierarchy and modest matte cel shading. Translate its layered garments, belts, clasps and hair groups into readable construction and layered environmental forms. Use the sheet for drawing language only.";
export const ENVIRONMENT_REFERENCE_DIRECTION = "Use the environment art guide and the selected scene references for readable environmental forms, muted color relationships, line hierarchy and modest matte cel shading. Character master sheets belong to the creature module and are not scene references.";

/** Replace only the known old seed wording, preserving all other user preferences. */
export function environmentReferenceDirection(text: string) {
  return text.replaceAll(LEGACY_CHARACTER_DIRECTION, ENVIRONMENT_REFERENCE_DIRECTION);
}
