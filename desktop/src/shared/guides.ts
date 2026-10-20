import type { Library } from "./types";

export function latestGlobalGuide(library: Pick<Library, "guides">, scope: "global" | "creature" = "global") {
  return [...library.guides].reverse().find((guide) =>
    guide.scope === scope && !guide.scene_id && guide.status === "applied");
}

// Use the frozen guide ID and a completed generated image, never timestamps or imports.
export function sceneHasLatestGlobalGuide(
  library: Pick<Library, "guides" | "revisions">,
  sceneId: string,
  scope: "global" | "creature" = "global",
) {
  const guide = latestGlobalGuide(library, scope);
  return !!guide && library.revisions.some((revision) =>
    revision.scene_id === sceneId && revision.model_source === "openai_api_response" &&
    revision.guide_ids.includes(guide.id));
}
