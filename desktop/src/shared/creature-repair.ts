import type { AnnotationSnapshot, CreatureRepairContractV1, CreatureView } from "./types";

export const CREATURE_VIEW_ORDER: CreatureView[] = ["north", "east", "south"];

function explicitlyLimitedViews(text: string): CreatureView[] | undefined {
  const term = "(?:north|back|east|profile|south|front|side(?:[-\\s]+view)?)";
  const list = `${term}(?:\\s*(?:,|/|and|or)\\s*(?:the\\s+)?${term})*`;
  const leading = text.match(new RegExp(`\\bonly\\s+(?:(?:in|on|at)\\s+)?(?:the\\s+)?(${list})(?:[-\\s]+(views?))?\\b`, "i"));
  const trailing = text.match(new RegExp(`\\b(${list})(?:[-\\s]+(views?))?\\s+only\\b`, "i"));
  const match = leading || trailing;
  if (match) {
    const phrase = match[1], hasViewsSuffix = !!match[2] || /\bview\b/i.test(phrase);
    const terms = phrase.match(/\b(north|back|east|profile|south|front|side)\b/gi) || [];
    const views = new Set<CreatureView>();
    for (const word of terms) {
      if (word.toLowerCase() === "side" && !hasViewsSuffix)
        throw Error("The correction limits the view to a side, but does not identify profile/east. Name the intended view before using a targeted repair.");
      if (/north|back/i.test(word)) views.add("north");
      else if (/east|profile|side/i.test(word)) views.add("east");
      else if (/south|front/i.test(word)) views.add("south");
    }
    if (views.size) return CREATURE_VIEW_ORDER.filter((view) => views.has(view));
  }
  if (/\bonly\s+(?:(?:the|this|that|one|single|marked|highlighted)\s+)*(?:view|side)\b|\b(?:view|side)\s+only\b/i.test(text))
    throw Error("The correction limits the view, but the requested creature view is unclear. Name north/back, east/profile, or south/front before using a targeted repair.");
  return undefined;
}

export function createCreatureRepairContract(
  annotation: AnnotationSnapshot,
  userNote: string,
  parent: { id: string; sha256: string },
): CreatureRepairContractV1 {
  const note = userNote.trim();
  const scopeText = [annotation.comment, annotation.instruction,
    ...(annotation.turns || []).filter((turn) => turn.role === "user").map((turn) => turn.text), note].join("\n");
  const explicitViews = explicitlyLimitedViews(scopeText);
  const interpreted = annotation.instruction.trim() || annotation.comment.trim();
  if (!interpreted) throw Error("Add a clear correction instruction before using a targeted creature repair.");
  return {
    version: 1,
    correction_id: annotation.id,
    source_revision_id: annotation.revision_id,
    source_image_sha256: annotation.image_hash || "",
    parent_revision_id: parent.id,
    parent_sha256: parent.sha256,
    original_comment: annotation.comment,
    interpreted_instruction: annotation.instruction,
    user_note: note,
    target_boundary: interpreted,
    intended_visible_change: note || interpreted,
    scope: explicitViews ? "explicit_views" : "all_views",
    requested_views: explicitViews || [...CREATURE_VIEW_ORDER],
    allowed_changes: ["The named internal contour, edge emphasis, or tonal separation may change."],
    preserved_features: [
      "creature identity, species, gender, proportions, and three-view alignment",
      "outer silhouette and garment construction",
      "eyes, hair, straps, buckles, and other unrelated details",
      "all pixels outside the localized edit regions, where the image model permits",
    ],
    preservation_exception: "The requested internal torso/arm boundary or tonal separation is intentionally allowed to change; do not preserve that defect merely because it appears in the Parent.",
  };
}
