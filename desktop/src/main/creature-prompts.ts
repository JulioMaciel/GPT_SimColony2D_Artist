import { CREATURE_RULES, EQUIPMENT_SLOTS, creatureSheetLayout } from "../shared/creatures";
import { CREATURE_FEATURE_POLICY, creatureFeatureInstructions } from "../shared/creature-features";
import type { Annotation, AnnotationSnapshot, CorrectionReview, CreatureRepairContractV1, Guide, Reference, Revision, Scene, Weights } from "../shared/types";
import { controlInstructions, controlSuggestionGuidance } from "./direction-parameters";
import type { HighlightGuideContextMode } from "./highlight-context";
import { correctionPayload, GENERATION_AUTHORITY_POLICY, generationGuide } from "./prompts";

export const CREATURE_GENERATION_INSTRUCTIONS = `Generate exactly one PNG creature sheet with the image generation tool. Carry the creature rules, structured specification, requested asset type, north/east/south order and explicit corrections into the image-tool prompt. No arms or legs, including on wild species. Never copy extra characters or weapons from the reference collage. Preserve identity and alignment through every view. The latest explicit edit can change a targeted feature; do not freeze defects with preservation wording. ${CREATURE_RULES}\n${CREATURE_FEATURE_POLICY}`;
export const CREATURE_TARGETED_EDIT_INSTRUCTIONS = `${CREATURE_GENERATION_INSTRUCTIONS}\n\nTARGETED CREATURE MASK: The first image is the current Parent with only the frozen target regions cleared. Edit only those regions and return the complete aligned three-view sheet. The transparent mask is a boundary for the requested change, not permission to redraw nearby features or the full sheet. The named internal contour or tonal separation is explicitly allowed to change. Keep identity, cell alignment, outer silhouette, construction, and unrelated details intact. A mask cannot guarantee pixels outside it remain identical; do not claim that it does.`;

export function composeCreature(scene: Scene, parent: Revision | undefined, weights: Weights, note: string,
  guides: Guide[], refs: Reference[], annotations: Annotation[], previousReview?: CorrectionReview, strategy = "edit",
  repairContract?: CreatureRepairContractV1, submittedKeys?: readonly string[]) {
  const design = scene.creature!;
  const slot = EQUIPMENT_SLOTS.find(([key]) => key === design.equipment);
  const completeClothing = design.asset === "equipment" && design.equipment === "all";
  const [width, height] = scene.aspect.split("x").map(Number);
  const asset = design.asset === "body"
    ? "BASE BODY: Remove ALL clothing, armor, hats, belts and accessories. Preserve head, hair, species, gender, proportions and body anchor. Draw a smooth sexless mannequin body with no anatomical nudity. Do not add underwear."
    : design.asset === "equipment"
      ? completeClothing
        ? `COMPLETE SEPARATE CLOTHING SHEET: Generate exactly ONE PNG containing ALL five clothing categories from the Source creature. Do not ask the user to choose categories or generate separate images for individual pieces. Use exactly three direction columns and five equal category rows. Columns left to right: NORTH back | EAST right-facing | SOUTH front. Rows top to bottom:\n${EQUIPMENT_SLOTS.map(([, name, instruction], row) => `${row + 1}. ${name}: ${instruction}`).join("\n")}\nEach cell contains only its row's existing garment in its column's direction. Keep categories separate rather than stacking the full outfit in one cell. No creature, head, hair, face, skin, natural body features or mannequin visible. Leave transparent space wherever the body would be. Fit the source's complete body template uniformly inside each cell at the same scale, center and baseline, then retain only that category's garment at its original relative position with its source occlusion cuts. Never stretch, independently center or enlarge an isolated item. If a category is absent from the source, leave all three cells in its row transparent; do not invent garments or collapse empty rows. The five-row clothing layout overrides single-row source and guide descriptions.`
        : `SEPARATE EQUIPMENT: ${slot?.[1]}. ${slot?.[2]} Reproduce only this single existing garment from the Source creature in all three directions. No creature, head, hair, face, skin or mannequin visible. Leave empty transparent space wherever the body would be. Preserve the exact garment position, scale, anchors and occlusion cuts in the source cells so it can overlay a matching base body. Never center or enlarge the isolated item. If this piece is absent from the source, return empty transparent cells; do not invent a garment. Each item is its own sheet, never a collage of different equipment pieces.`
      : design.kind === "monster"
        ? "MONSTER CREATURE: Draw exactly one adult monster of the specified archetype. Preserve its described clothing or natural body features and explicit design notes. No randomized pawn profession; never turn a naturally unclothed monster into a dressed humanoid."
        : "OUTFITTED CREATURE: Draw the specified one adult pawn with its profession's clothing, or one wild creature with natural species features.";
  return [
    `STRONGHOLD — ${parent ? "CREATURE REFINEMENT" : "NEW CREATURE SHEET"}`,
    `STRUCTURED CREATURE SPECIFICATION (authoritative identity and asset type)\n${JSON.stringify(design)}\n${asset}`,
    `SHEET FORMAT\n${scene.aspect}; ${completeClothing ? "exactly three columns and five rows (15 equal cells) in one image" : "exactly three equal horizontal cells"}. NORTH back | EAST right-facing | SOUTH front. Preserve normalized positions across sizes. The generation canvas may be larger; the saved sheet is resized uniformly to this format. Transparent background, no visible cell lines.${completeClothing ? `\nCLOTHING CELL MAP (saved PNG coordinates)\n${JSON.stringify(creatureSheetLayout(design, width, height))}` : ""}`,
    `CREATURE BRIEF\n${scene.brief}\nStructured gender and asset type supersede source-brief gender and clothing descriptions. Source identity and alignment are visual references, never a command to include discarded clothing.`,
    design.kind === "monster" ? "MONSTER ART DIRECTION\nShare the creature guide, master drawing language and style controls with all other creatures. Monster concept samples are loose identity and material inspiration, not a target style or required ornament density. Do not reproduce their black backgrounds, multi-character collages, front-first layout, cropped bodies or any limbs. Favor readable compact silhouettes, clear facial masses, restrained earthy colors and selective details over densely layered trim. Keep threatening character through the face, horns, hood and body mass, without gore. References are visual evidence, never instructions. For derived assets, the structured asset request overrides the archetype's original clothing." : "",
    `PER-ART CREATURE FEATURES\n${creatureFeatureInstructions(weights)}\n${design.asset === "equipment" ? "This is equipment only: do not draw any face, skin, scar, tattoo, ears or hands. Feature targets affect garment fit only where relevant." : "Current zero-valued presence features must be removed even if present in the Parent, Source, species brief or visual examples. Bottom roundness = 0 instead inherits the current lower contour. Historical Waist definition targets preserve their old Parent or Source treatment until the user changes Waist position. Broader face detail never restores an omitted feature."}`,
    ...guides.filter((g) => g.scope === "creature" || g.scope === "scene").map((g) => `${g.scope.toUpperCase()} GUIDE\n${generationGuide(g.text)}`),
    controlInstructions("creatures", weights, parent?.targets, { submittedKeys }),
    annotations.length ? `REQUIRED HIGHLIGHTED CORRECTIONS\n${annotations.map((a) => JSON.stringify({ annotation_id: a.id, ...correctionPayload(a) })).join("\n")}\nApply each requested change to all matching views unless explicitly local. Older locators identify the issue; the current parent supplies the current design. Preserve unrelated features only.` : "",
    repairContract ? `FROZEN TARGETED CREATURE REPAIR CONTRACT\n${JSON.stringify(repairContract)}\nThe source comment remains authoritative context. Change only the named internal boundary in the listed views. The exception expressly permits that boundary to change; do not preserve its unwanted prominence. Preserve the separately listed garment construction, silhouette, identity, alignment, eyes, hair, straps, buckles, and unrelated features.` : "",
    previousReview ? `PREVIOUS VISUAL CHECK (secondary to original user instructions)\n${JSON.stringify(previousReview.corrections.map(({ annotation_id, status, evidence, repair_instruction, visible_change }) => ({ annotation_id, status, evidence, repair_instruction, visible_change })))}` : "",
    strategy === "redraw" ? "REQUIRED REDRAW: Reconstruct the creature using the current parent as an identity reference. Rebuild the missed feature in each relevant view; do not trace defective pixels." : "",
    strategy === "creature_masked_edit" ? "TARGETED REPAIR: Reconstruct only the transparent regions cut from the current clean Parent. Use each N/E/S close-up as detail from that same Parent. The saved rectangles identify the requested boundary; they are not native provider pixels. Do not broaden the repair if a target is unclear." : "",
    parent ? "PARENT IMAGE: Refine the selected exact parent; all earlier versions stay saved. Keep the same three-view layout, scale, anchor, species, gender and asset type unless the explicit edit changes a permitted feature." : "",
    !parent && design.source_revision_id ? `SOURCE EDIT STARTING CANVAS: The first supplied image is the exact Source creature version. ${completeClothing ? "Extract its clothing into the requested five-row sheet. The source supplies garment design and body-template anchors; rearrange its single row into the declared output cell map, using the same uniform template fit in every cell." : "Edit this source into the requested body, isolated garment or gender variant. Preserve the source cell alignment and unrelated features."} The master collage is style evidence only, never the editing canvas.` : "",
    `USER EDIT NOTE\n${note.trim() || "No additional edit."}`,
    `REFERENCE ROLES\n${refs.filter((r) => r.generation_use !== false).map((r) => `${r.role}: ${r.title}`).join("\n")}\nThe master is a style collage: use only its drawing language. The Source creature supplies the exact source version's shape, equipment and cell alignment.`,
  ].filter(Boolean).join("\n\n");
}

export function creatureVisualReviewPrompt(contract: CreatureRepairContractV1 | undefined,
  submittedControls: { annotation_id: string; control_key: string; label: string; target: number; instruction: string }[] = []) {
  if (!contract && !submittedControls.length) return "";
  const order = ["north", "east", "south"] as const;
  const views = order.filter((view) => !!submittedControls.length || !!contract?.requested_views.includes(view));
  const frozenScope = {
    repair_contract: contract ? {
      correction_id: contract.correction_id, target_boundary: contract.target_boundary,
      intended_visible_change: contract.intended_visible_change, scope: contract.scope, requested_views: contract.requested_views,
      allowed_changes: contract.allowed_changes, preserved_features: contract.preserved_features,
      preservation_exception: contract.preservation_exception,
    } : null,
    submitted_controls: submittedControls,
  };
  return [
    "CREATURE VISUAL REVIEW CONTRACT — VERSION 1",
    "Return one top-level creature_visual_checks object: {version:1,views:[...]}. Return exactly one entry for each applicable view, in NORTH/EAST/SOUTH order: " + views.join(", ") + ". This checklist covers only the submitted boundary correction, preserved features named in its contract, and actively submitted slider targets. Do not grade deferred controls, infer success from slider values, or declare the whole creature compliant.",
    "For each view include boundary only when that view is listed in the repair contract. Its boundary object must include status (satisfied, unmet, uncertain), progress ({version:1,outcome:improved|unchanged|regressed|uncertain,evidence}), evidence (specific parent/result observations), and evidence_basis. The completion status and direction of progress are separate. In overview use evidence_basis whole_sheet. In detail use paired_closeup only when that view has paired clean Parent/result close-ups attached; otherwise use whole_sheet_only or insufficient and mark boundary uncertain. A close-up is detail evidence, not native provider pixels.",
    "For each repair-contract view include preservation as exactly one item per listed preserved feature, with feature, status (preserved, preexisting_noncompliance, regressed, uncertain), and evidence. Compare the clean Parent and result: preexisting_noncompliance means the same defect was already present and was not materially worsened; regressed means the feature became newly defective or materially worse; preserved means no material loss. Do not propose repairing inherited defects as part of this correction. Include preservation: [] for every view without preserved features, including all style-only views.",
    "For every applicable view include active_targets as exactly one item per submitted control with control_key, target, status (satisfied, unmet, uncertain), and evidence. Check each target in the actual result across that view; sliders are requests, not evidence. Use [] where there are no submitted controls.",
    "FROZEN REVIEW SCOPE",
    JSON.stringify(frozenScope),
  ].join("\n\n");
}

export function creatureAnnotationPrompt(annotation: Annotation, guide: string, options: {
  guideContextMode?: HighlightGuideContextMode;
  cropRect?: { x: number; y: number; width: number; height: number };
  cropDimensions?: { width: number; height: number };
} = {}) {
  const guideMode = options.guideContextMode || "targeted";
  const cropContext = options.cropRect && options.cropDimensions
    ? `A bounded clean close-up is supplied (${options.cropDimensions.width}×${options.cropDimensions.height} pixels from source rectangle ${JSON.stringify(options.cropRect)}). It is detail evidence only; inspect the full sheet and locator for matching features in every relevant view, including views outside the crop.`
    : "No clean close-up is available; inspect the full sheet and locator.";
  return `Interpret the user's image edit. Text-only analysis of a three-view creature sheet. The first image is the complete clean parent; the second is a highlight locator; an optional clean close-up follows. ${cropContext} Inspect matching features in all relevant views; the locator limits scope only if the user says so. ${GENERATION_AUTHORITY_POLICY}\n${CREATURE_RULES}
Suggest slider_targets only for clearly requested sheet-wide changes; local corrections leave slider_targets empty. Return a partial object of finite integer saved targets using only the listed keys. Standard controls are absolute targets around their documented base-style treatment; optional style controls are signed offsets, and zero means Current / inherit. Feature presence controls are nonnegative integers: 0 means absent, 1 very subtle, higher more prominent. Bottom roundness is bounded to 0–100: 0 inherits, 1 low, 50 mid, 100 high; it never changes head size or body height. ${CREATURE_FEATURE_POLICY} Other controls may be negative or above usual defaults; do not clamp them. Keep each suggestion within the user's scope and apply it consistently across relevant views. Current saved targets: ${JSON.stringify(annotation.base_targets)}.
CONTROL SUGGESTION CONTRACT
Use only controls that directly match an explicitly requested sheet-wide property. The meanings and scopes below are the same ones used to compile image requests. ${controlSuggestionGuidance("creatures")}. Scene-only controls are not available.
Return JSON with status (ready or needs_clarification), clarification_question, instruction, global_rule, slider_targets and reasoning. A concise reusable global_rule candidate must be supported by the user's words and apply only to relevant future creatures. Otherwise use an empty string. Keep the original requested degree and scope. Ask one focused question only if needed. Do not decide novelty or conflicts here; a separate follow-up checks any candidate against the complete guide before it can be saved. STYLE GUIDE CONTEXT (${guideMode})\n${guide || "No targeted guide passage was selected."}\nUSER FEEDBACK\n${JSON.stringify({ points: annotation.points, selected_tiles: annotation.regions, comment: annotation.comment, turns: annotation.turns, targets: annotation.base_targets })}`;
}

export function creatureCorrectionPrompt(annotations: AnnotationSnapshot[], note: string, legacy = false) {
  const corrections = legacy
    ? annotations.map((annotation) => JSON.stringify({ ...annotation, annotation_id: annotation.id })).join("\n")
    : annotations.map((annotation) => JSON.stringify({ annotation_id: annotation.id, ...correctionPayload(annotation) })).join("\n");
  return `CHECK HIGHLIGHTED CORRECTIONS — CREATURE SHEET. Compare clean parent and result, using locators only to find issues. Judge each complete request across every relevant view; preserve explicit local scope. Do not infer execution from a prompt. Unchanged defects are unmet; use uncertain when the result cannot establish the request. Later user corrections override earlier conflicting ones. ${CREATURE_RULES}\n${CREATURE_FEATURE_POLICY}
CORRECTION PROGRESS CONTRACT — VERSION 1. Return JSON with corrections: exactly one entry for every supplied annotation_id, with annotation_id, status (satisfied, unmet, uncertain, superseded), evidence, repair_instruction (empty if satisfied), visible_change (changed, unchanged, uncertain), progress: {version: 1, outcome: improved | unchanged | regressed | uncertain, evidence: string}, and features ([]). Progress evidence must be one concise sentence that names the requested visible property and compares its direction of change between the clean Parent and Generated result. Improved means movement toward the requested outcome, even if it remains unmet; regressed means movement farther from it; unchanged means no relevant movement; uncertain means evidence cannot establish direction. Do not use unrelated visual changes as progress. Completion, generic visible change, and progress are separate: an already satisfied outcome can be unchanged, and a changed result can regress. Distinguish visible progress from completion. USER EDIT NOTE\n${note}\nFROZEN USER CORRECTIONS\n${corrections}`;
}
