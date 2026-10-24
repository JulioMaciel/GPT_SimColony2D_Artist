export interface ControlSemantic {
  /** A change below the saved default or inherited offset. */
  less: string;
  /** A change above the saved default or inherited offset. */
  more: string;
  /** The established base-style treatment for this property. */
  baseline: string;
  /** Limit the property to this material or drawing operation. */
  scope: string;
}

/** Opt-in meanings for the two-face convention; legacy jobs keep their original directions. */
export const TWO_FACE_WALL_CONTROL_SEMANTICS: Record<string, ControlSemantic> = {
  wall_height: {
    less: "a lower combined cap-and-faces height in cell units",
    more: "a higher combined cap-and-faces height in cell units",
    baseline: "the inherited combined projected wall height",
    scope: "Set the combined projected height of the cap and both faces in cell units, consistently on every wall orientation.",
  },
  wall_faces: {
    less: "less exposed but still readable opposite side faces within that combined height",
    more: "more clearly exposed opposite side faces within that combined height",
    baseline: "symmetric side-face exposure within the combined height",
    scope: "Within that combined height, control how clearly both symmetric side faces are exposed while keeping their proportions balanced.",
  },
};

/**
 * Semantic prompt language for the absolute legacy controls and the optional
 * outline hierarchy control. Numeric defaults remain owned by art.ts and
 * creatures.ts; this table describes what moving away from those defaults means.
 */
export const CONTROL_SEMANTICS: Record<string, ControlSemantic> = {
  saturation: {
    less: "more muted, lower-saturation earthy colors",
    more: "richer, more saturated earthy colors",
    baseline: "muted earthy color relationships adapted to the biome",
    scope: "Change saturation only; keep hue balance, brightness and lighting independent.",
  },
  structure: {
    less: "broader forms with fewer small construction details",
    more: "more readable construction details and component divisions",
    baseline: "rich, readable construction with broad color shapes and necessary joints",
    scope: "Keep object identity, gameplay function, footprint and required construction planes.",
  },
  texture: {
    less: "fewer, quieter surface marks",
    more: "more selective, crisp material-specific surface marks",
    baseline: "sparse, low-contrast selective marks",
    scope: "Change surface marks only; preserve silhouettes, structural detail and crisp edges. Never substitute blur, smear or photographic noise.",
  },
  regularity: {
    less: "more irregular spacing and arrangement",
    more: "more orderly spacing and arrangement",
    baseline: "grid-aligned construction with scene arrangements guided by the brief",
    scope: "Affects arrangement regularity only. Keep the square grid, cardinal orientation and object footprints fixed.",
  },
  density: {
    less: "more open space and fewer placed objects",
    more: "a denser arrangement of the requested objects",
    baseline: "object counts and density specified by the scene brief, with clear connected paths",
    scope: "Change scene density while retaining explicitly requested subjects, useful open ground and connected paths; do not invent new object categories.",
  },
  brightness: {
    less: "darker midtones with lower ambient brightness",
    more: "brighter, more visible midtones",
    baseline: "a dark environment with readable midtones and even ambient illumination",
    scope: "Change overall material brightness only; do not add local light sources, glow or cast illumination.",
  },
  variation: {
    less: "straighter, more consistent hand-drawn contours",
    more: "more organic hand-drawn contour variation",
    baseline: "slight hand-drawn variation inside exact construction geometry",
    scope: "Vary contours only within fixed silhouettes, grid anchors and footprints; keep SVG path cleanliness independent.",
  },
  outlines: {
    less: "lighter, finer outer contours",
    more: "stronger, clearer outer contours",
    baseline: "clear dark outer contours with finer interior seams",
    scope: "Change overall outer-contour strength only; preserve crisp silhouettes, material-appropriate colors and separate interior-line emphasis.",
  },
  outline_hierarchy: {
    less: "more even contour prominence across gameplay objects and background",
    more: "clearer gameplay-object contours against quieter background foliage and terrain",
    baseline: "the inherited balance between gameplay-object and background contours",
    scope: "Change relative contour prominence only, not overall outline strength, detail, palette or lighting. Do not add subjects or props.",
  },
  shading: {
    less: "flatter color planes with shallower form shadows",
    more: "deeper, more distinct matte stepped form shadows",
    baseline: "modest matte stepped shading with readable midtones and even ambient light",
    scope: "Change matte form-shadow depth only; keep material colors, ambient brightness and contact shadows independent. No gloss, glow or blur.",
  },
  warmth: {
    less: "cooler, more neutral material hues",
    more: "warmer earthy material hues",
    baseline: "muted warm wood and earth balanced with charcoal stone and biome colors",
    scope: "Change palette warmth only; keep saturation, material identity and brightness independent.",
  },
  material_contrast: {
    less: "softer tonal separation between adjacent materials",
    more: "clearer tonal separation between adjacent materials",
    baseline: "clear material separation without exaggerated contrast",
    scope: "Change material-to-material separation only; keep form shading, outlines and palette relationships independent.",
  },
  wear: {
    less: "cleaner, more intact material edges",
    more: "more visible selective chips, cracks and worn edges",
    baseline: "selective, restrained wear on suitable existing materials",
    scope: "Apply wear only to existing surfaces; preserve construction, function and material identity.",
  },
  hardware: {
    less: "fewer visible small hinges, bolts and fittings",
    more: "more visible small functional hinges, bolts and fittings",
    baseline: "modest functional hardware on suitable built props",
    scope: "Affects small hardware on existing built objects only; do not change their count, footprint or construction.",
  },
  ornament: {
    less: "plainer surfaces with less decorative trim",
    more: "more decorative bands and restrained trim",
    baseline: "mostly plain materials with rare, restrained decoration",
    scope: "Change decoration on existing assets only; preserve construction, material identity and gameplay readability.",
  },
  foliage: {
    less: "simpler, broader leaf masses",
    more: "more layered leaf clusters",
    baseline: "layered, readable foliage with subdued background plants",
    scope: "Change leaf layering only; preserve plant species, count, density, occupied cells and footprints.",
  },
  tile_pattern: {
    less: "quieter, less visible seams in constructed paving",
    more: "clearer masonry seams in constructed paving",
    baseline: "visible seams only on constructed masonry and paving",
    scope: "Affects constructed paving only. Never reveal the world grid or add seams to soil or grass.",
  },
  prop_variation: {
    less: "more consistent details across repeated props",
    more: "more varied details across repeated props",
    baseline: "consistent proportions and perspective with modest detail variation",
    scope: "Vary details while keeping repeated props' identity, materials, dimensions, footprints and anchors consistent.",
  },
  shadow_softness: {
    less: "crisper, harder shadow edges",
    more: "softer shadow edges",
    baseline: "compact contact shadows with crisp, controlled edges",
    scope: "Change shadow-edge softness only; never blur the artwork or add long cast shadows, light sources or halos.",
  },
  svg_style: {
    less: "more hand-inked, irregular drawing paths",
    more: "cleaner vector-like paths and more consistent contours",
    baseline: "restrained hand-inked construction with slight irregularity",
    scope: "This is a drawing treatment, not a file-format control. Preserve PNG output, shape identity, footprints and construction geometry.",
  },
  gradient_colors: {
    less: "flatter, more clearly stepped matte color fills",
    more: "more subtle matte color transitions within existing forms",
    baseline: "broad matte color shapes without elaborate gradients",
    scope: "Change color transitions only; keep silhouettes crisp and avoid blur, gloss, glow or new lighting.",
  },
  silhouette: {
    less: "more layered, literal body and outfit shapes",
    more: "fewer, bolder body and outfit masses",
    baseline: "compact pawn-like silhouettes with readable body and outfit masses",
    scope: "Keep the same adult identity, species, outfit, three-view alignment and limbless body rules; do not change the camera or add limbs.",
  },
  face: {
    less: "simpler facial marks and expression details",
    more: "clearer brows, muzzle and readable expression details",
    baseline: "a simple, readable adult face consistent with the creature guide",
    scope: "Change smaller facial marks only, independently of the Eye treatment, Expression intensity, Facial angularity and per-art feature controls. Preserve adult identity, species, chosen head proportions and view alignment.",
  },
  head_body_ratio: {
    less: "a smaller head relative to a longer body",
    more: "a larger head relative to a shorter, compact body",
    baseline: "compact adult proportions with a readable head-to-body relationship",
    scope: "Adjust the head-to-body ratio consistently across all three views while preserving adult identity, species, overall sheet scale, head position, body anchor, garment fit and cell margins. Keep the assigned compact body silhouette and all limb exclusions; do not add juvenile features.",
  },
  expression_intensity: {
    less: "softer, less pronounced expression shapes",
    more: "more clearly defined, intense expression shapes",
    baseline: "a readable expression with restrained facial tension",
    scope: "Change the strength of the chosen expression through brows, eyes and mouth only. Preserve expression intent, identity and head shape; do not add wrinkles, teeth, gore or a different eye treatment.",
  },
  facial_angularity: {
    less: "rounder, softer facial planes",
    more: "sharper, more angular facial planes",
    baseline: "clear, gently rounded planes matched to the species",
    scope: "Adjust the shape language of existing facial planes only. Preserve the head-to-body ratio, species identity, age, eye treatment and all independently controlled feature presence.",
  },
  covering_structure: {
    less: "broader, smoother existing hair, fur, feather, scale, leaf or bark masses",
    more: "clearer overlapping groups in the existing hair, fur, feather, scale, leaf or bark covering",
    baseline: "readable broad natural-material groups with selective edges",
    scope: "Change grouping and layering of a covering already required by the design; apply only to relevant existing hair, fur, feathers, scales, leaves or bark. Keep species, silhouette, clothing, pattern and fine surface texture independent; add no limbs, garments, loose objects or new coverings.",
  },
  natural_markings: {
    less: "fewer, quieter biological spots and mottled patches",
    more: "broader, clearer biological spots and mottled patches",
    baseline: "restrained species-appropriate biological markings",
    scope: "Adjust only biological pigment patterns on naturally suitable existing skin, fur or scales, retaining each species' established pattern family. Keep pattern size distinct from Surface texture. Add no tattoos, scars, dirt, wounds, lettering or new body parts.",
  },
  creature_wear: {
    less: "cleaner, more intact existing materials",
    more: "more visible cloth fraying, armor chips and natural-surface weathering",
    baseline: "selective, restrained wear on materials suited to it",
    scope: "Adjust existing material damage only: cloth fraying, armor chips, or wear on bark, shell or stone. Keep damage localized to those materials; add no skin wounds, gore, new objects, construction changes or extra ornaments.",
  },
  layering: {
    less: "plainer existing outfit layers",
    more: "more distinct layers within the existing outfit",
    baseline: "the source outfit's established garments and restrained layering",
    scope: "Affects existing outfits on clothed pawns and monsters only. Never add limbs, garments to natural bodies or a new outfit identity.",
  },
};

/** Per-control weight-unit bands. They are intentionally distinct and provisional until paired art evaluation. */
export const CONTROL_STRENGTH_THRESHOLDS: Record<string, { slight: number; clear: number }> = {
  saturation: { slight: 4, clear: 12 }, structure: { slight: 6, clear: 18 },
  texture: { slight: 4, clear: 12 }, regularity: { slight: 5, clear: 15 },
  density: { slight: 4, clear: 12 }, brightness: { slight: 4, clear: 12 },
  variation: { slight: 4, clear: 12 }, outlines: { slight: 5, clear: 15 },
  outline_hierarchy: { slight: 2, clear: 8 }, shading: { slight: 6, clear: 18 },
  warmth: { slight: 5, clear: 15 }, material_contrast: { slight: 5, clear: 15 },
  wear: { slight: 3, clear: 9 }, hardware: { slight: 4, clear: 12 },
  ornament: { slight: 3, clear: 10 }, foliage: { slight: 5, clear: 15 },
  tile_pattern: { slight: 4, clear: 12 }, prop_variation: { slight: 4, clear: 12 },
  shadow_softness: { slight: 4, clear: 12 }, svg_style: { slight: 5, clear: 15 },
  gradient_colors: { slight: 3, clear: 9 }, silhouette: { slight: 5, clear: 15 },
  face: { slight: 4, clear: 12 }, layering: { slight: 5, clear: 15 },
  interior_lines: { slight: 4, clear: 12 }, accent_colors: { slight: 4, clear: 12 },
  contact_shadows: { slight: 4, clear: 12 }, ground_variation: { slight: 4, clear: 12 },
  rock_facets: { slight: 4, clear: 12 }, water_detail: { slight: 3, clear: 9 },
  foliage_variety: { slight: 4, clear: 12 }, shape_abstraction: { slight: 5, clear: 15 },
  // These creature controls now state the existing 4/12 fallback explicitly; their prompt strength is unchanged.
  head_body_ratio: { slight: 4, clear: 12 }, expression_intensity: { slight: 4, clear: 12 },
  facial_angularity: { slight: 4, clear: 12 }, covering_structure: { slight: 4, clear: 12 },
  natural_markings: { slight: 4, clear: 12 }, creature_wear: { slight: 4, clear: 12 },
  line_cleanliness: { slight: 4, clear: 12 }, matte_transitions: { slight: 4, clear: 12 },
  wall_height: { slight: 3, clear: 10 }, natural_boundaries: { slight: 4, clear: 12 },
  ground_detail: { slight: 3, clear: 9 }, water_depth: { slight: 4, clear: 12 },
  terrain_overlays: { slight: 4, clear: 12 }, wall_faces: { slight: 3, clear: 10 },
  prop_isolation: { slight: 4, clear: 12 }, tree_crown: { slight: 4, clear: 12 },
  lighting_directionality: { slight: 3, clear: 9 },
};

export const CONTROL_STRENGTH_LEVELS = ["slight", "clear", "pronounced"] as const;
export type ControlStrengthLevel = (typeof CONTROL_STRENGTH_LEVELS)[number];

/** The smallest control-specific offset that belongs to a requested instruction-strength band. */
export function controlStrengthOffset(key: string, level: ControlStrengthLevel): number | undefined {
  const thresholds = CONTROL_STRENGTH_THRESHOLDS[key];
  if (!thresholds) return undefined;
  if (level === "slight") return thresholds.slight;
  if (level === "clear") return thresholds.clear;
  return thresholds.clear + 1;
}

export function controlStrength(key: string, delta: number) {
  const amount = Math.abs(delta);
  const thresholds = CONTROL_STRENGTH_THRESHOLDS[key] || { slight: 4, clear: 12 };
  return amount <= thresholds.slight ? "slight" : amount <= thresholds.clear ? "clear" : "pronounced";
}

export function controlDescription(key: string, fallback = "") {
  const semantic = CONTROL_SEMANTICS[key];
  if (!semantic) return fallback;
  return `Base: ${semantic.baseline}. Less: ${semantic.less}. More: ${semantic.more}. Scope: ${semantic.scope}`;
}
