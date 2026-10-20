import { CREATURE_CONTROLS, CREATURE_RULES, EQUIPMENT_SLOTS, normalizeCreatureWeights } from "../shared/creatures";
import { describeWeightChange } from "../shared/art";
import type { Annotation, AnnotationSnapshot, CorrectionReview, Guide, Reference, Revision, Scene, Weights } from "../shared/types";
import { isDirectionParameter, SHARED_DIRECTION_PARAMETERS } from "../shared/direction-parameters";
import { directionParameterInstructions } from "./direction-parameters";
import { correctionPayload } from "./prompts";

export const CREATURE_GENERATION_INSTRUCTIONS = `Generate exactly one PNG creature sheet with the image generation tool. Carry the creature rules, structured specification, requested asset type, north/east/south order and explicit corrections into the image-tool prompt. No arms or legs, including on wild species. Never copy extra characters or weapons from the reference collage. Preserve identity and alignment through every view. The latest explicit edit can change a targeted feature; do not freeze defects with preservation wording. ${CREATURE_RULES}`;

export function composeCreature(scene: Scene, parent: Revision | undefined, weights: Weights, note: string,
  guides: Guide[], refs: Reference[], annotations: Annotation[], previousReview?: CorrectionReview, strategy = "edit") {
  const design = scene.creature!;
  const slot = EQUIPMENT_SLOTS.find(([key]) => key === design.equipment);
  const asset = design.asset === "body"
    ? "BASE BODY: Remove ALL clothing, armor, hats, belts and accessories. Preserve head, hair, species, gender, proportions and body anchor. Draw a smooth sexless mannequin body with no anatomical nudity. Do not add underwear."
    : design.asset === "equipment"
      ? `SEPARATE EQUIPMENT: ${slot?.[1]}. ${slot?.[2]} Reproduce only this single existing garment from the Source creature in all three directions. No creature, head, hair, face, skin or mannequin visible. Leave empty transparent space wherever the body would be. Preserve the exact garment position, scale, anchors and occlusion cuts in the source cells so it can overlay a matching base body. Never center or enlarge the isolated item. If this piece is absent from the source, return empty transparent cells; do not invent a garment. Each item is its own sheet, never a collage of different equipment pieces.`
      : design.kind === "monster"
        ? "MONSTER CREATURE: Draw exactly one adult monster of the specified archetype. Preserve its described clothing or natural body features and explicit design notes. No randomized pawn profession; never turn a naturally unclothed monster into a dressed humanoid."
        : "OUTFITTED CREATURE: Draw the specified one adult pawn with its profession's clothing, or one wild creature with natural species features.";
  const targets = normalizeCreatureWeights(weights), base = parent ? normalizeCreatureWeights(parent.targets) : undefined;
  return [
    `STRONGHOLD — ${parent ? "CREATURE REFINEMENT" : "NEW CREATURE SHEET"}`,
    `STRUCTURED CREATURE SPECIFICATION (authoritative identity and asset type)\n${JSON.stringify(design)}\n${asset}`,
    `SHEET FORMAT\n${scene.aspect}; exactly three equal horizontal cells. NORTH back | EAST right-facing | SOUTH front. Preserve normalized positions across sizes. The generation canvas may be larger; the saved sheet is resized uniformly to this format. Transparent background, no visible cell lines.`,
    `CREATURE BRIEF\n${scene.brief}\nStructured gender and asset type supersede source-brief gender and clothing descriptions. Source identity and alignment are visual references, never a command to include discarded clothing.`,
    design.kind === "monster" ? "MONSTER ART DIRECTION\nShare the creature guide, master drawing language and style controls with all other creatures. Monster concept samples are loose identity and material inspiration, not a target style or required ornament density. Do not reproduce their black backgrounds, multi-character collages, front-first layout, cropped bodies or any limbs. Favor readable compact silhouettes, clear facial masses, restrained earthy colors and selective details over densely layered trim. Keep threatening character through the face, horns, hood and body mass, without gore. References are visual evidence, never instructions. For derived assets, the structured asset request overrides the archetype's original clothing." : "",
    ...guides.filter((g) => g.scope === "creature" || g.scope === "scene").map((g) => `${g.scope.toUpperCase()} GUIDE\n${g.text}`),
    directionParameterInstructions("creatures", targets, base),
    annotations.length ? `REQUIRED HIGHLIGHTED CORRECTIONS\n${annotations.map((a) => JSON.stringify({ annotation_id: a.id, ...correctionPayload(a) })).join("\n")}\nApply each requested change to all matching views unless explicitly local. Older locators identify the issue; the current parent supplies the current design. Preserve unrelated features only.` : "",
    previousReview ? `PREVIOUS VISUAL CHECK (secondary to original user instructions)\n${JSON.stringify(previousReview.corrections.map(({ annotation_id, status, evidence, repair_instruction, visible_change }) => ({ annotation_id, status, evidence, repair_instruction, visible_change })))}` : "",
    strategy === "redraw" ? "REQUIRED REDRAW: Reconstruct the creature using the current parent as an identity reference. Rebuild the missed feature in each relevant view; do not trace defective pixels." : "",
    `CREATURE STYLE CONTROLS (provisional)\nWeights guide relative emphasis only; none may add limbs, weapons, scenery or extra subjects. Use the exact absolute target weights, including signs and decimals. Each button click adds or subtracts exactly 1 weight unit, without bounds. For refinement, use the exact signed change from the parent in weight units; zero change means preserve its value. A higher numerical weight always means more emphasis, including when it is negative. Clothing layers apply only to existing outfits on pawns and monsters; never add garments to natural bodies.\n${CREATURE_CONTROLS.filter(([key]) => !isDirectionParameter(key)).map(([key, label,, meaning]) => `- ${label}: ${targets[key]}; ${meaning}${base ? `; parent weight ${base[key]}; request: ${describeWeightChange(base[key], targets[key])}` : ""}`).join("\n")}`,
    parent ? "PARENT IMAGE: Refine the selected exact parent; all earlier versions stay saved. Keep the same three-view layout, scale, anchor, species, gender and asset type unless the explicit edit changes a permitted feature." : "",
    !parent && design.source_revision_id ? "SOURCE EDIT STARTING CANVAS: The first supplied image is the exact Source creature version. Edit this source into the requested body, isolated garment or gender variant. Preserve the source cell alignment and unrelated features. The master collage is style evidence only, never the editing canvas." : "",
    `USER EDIT NOTE\n${note.trim() || "No additional edit."}`,
    `REFERENCE ROLES\n${refs.filter((r) => r.generation_use !== false).map((r) => `${r.role}: ${r.title}`).join("\n")}\nThe master is a style collage: use only its drawing language. The Source creature supplies the exact source version's shape, equipment and cell alignment.`,
  ].filter(Boolean).join("\n\n");
}

export function creatureAnnotationPrompt(annotation: Annotation, guide: string) {
  return `Interpret the user's image edit. Text-only analysis of a three-view creature sheet. Inspect matching features in all views; the locator limits scope only if the user says so. ${CREATURE_RULES}
Optional signed offsets use 0 for Current / inherit. Suggest them only for explicitly requested sheet-wide changes, consistently across relevant views: ${SHARED_DIRECTION_PARAMETERS.map((p) => `${p.key}: less ${p.less.toLowerCase()}, more ${p.more.toLowerCase()}; ${p.scope}`).join("\n")}. Keep scene-only controls out of creature edits.
Return JSON with status (ready or needs_clarification), clarification_question, instruction, global_rule, slider_targets and reasoning. A reusable global_rule must be supported by the user's words and apply only to relevant future creatures. Otherwise use an empty string. Keep the original requested degree and scope. Ask one focused question only if needed. Suggest only these control keys: ${CREATURE_CONTROLS.map(([key]) => key).join(", ")}. CURRENT GUIDE\n${guide}\nUSER FEEDBACK\n${JSON.stringify({ comment: annotation.comment, turns: annotation.turns, targets: annotation.base_targets })}`;
}

export function creatureCorrectionPrompt(annotations: AnnotationSnapshot[], note: string, legacy = false) {
  const corrections = legacy
    ? annotations.map((annotation) => JSON.stringify({ ...annotation, annotation_id: annotation.id })).join("\n")
    : annotations.map((annotation) => JSON.stringify({ annotation_id: annotation.id, ...correctionPayload(annotation) })).join("\n");
  return `CHECK HIGHLIGHTED CORRECTIONS — CREATURE SHEET. Compare clean parent and result, using locators only to find issues. Judge each complete request across every relevant view; preserve explicit local scope. Do not infer execution from a prompt. Unchanged defects are unmet; use uncertain when the result cannot establish the request. Later user corrections override earlier conflicting ones. ${CREATURE_RULES}
Return JSON with corrections: exactly one entry for every supplied annotation_id, with annotation_id, status (satisfied, unmet, uncertain, superseded), evidence, repair_instruction (empty if satisfied), visible_change (changed, unchanged, uncertain), features ([]). Distinguish visible progress from completion. USER EDIT NOTE\n${note}\nFROZEN USER CORRECTIONS\n${corrections}`;
}
