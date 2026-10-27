export const SHARED_DIRECTION_PARAMETERS = [
  { key: "interior_lines", label: "Interior-line emphasis",
    less: "Fainter interior seams", more: "More prominent interior seams",
    scope: "Adjust the strength of existing joints, garment divisions and material lines, keeping their construction and count. Outer contours and surface texture stay independent.",
    replaces: "fine or selective interior-line prominence" },
  { key: "accent_colors", label: "Accent-color amount",
    less: "Smaller areas of accent color", more: "Broader areas of existing accent colors",
    scope: "Change accent-color coverage on existing forms using the current material and master palette. Keep hue balance and saturation independent; add no decorations, garments, blossoms, fruit or other objects.",
    replaces: "restrained or occasional accent-color coverage" },
] as const;

export const CREATURE_DIRECTION_PARAMETERS = [
  { key: "line_cleanliness", label: "Line cleanliness", less: "more organic, slightly varied ink contours", more: "smoother, more uniform contours",
    scope: "Adjust contour smoothness only, independently of outline thickness and interior-line emphasis. Preserve silhouettes, joints, construction, feature shapes and cell alignment; keep artwork crisp and hand-rendered.",
    replaces: "fixed slight hand-inked contour variation" },
  { key: "matte_transitions", label: "Matte color transitions", less: "flatter fills with clearer cel steps", more: "smoother, restrained matte transitions within existing forms",
    scope: "Adjust transitions within existing matte color fills only. Preserve silhouette edges, material colors, shading depth, feature shapes and even ambient light; no gloss, blur, glow, bloom or extra light sources.",
    replaces: "fixed broad fills with modest stepped matte shading" },
] as const;

export const GEOMETRY_DIRECTION_PARAMETERS = [
  { key: "wall_height", label: "Wall apparent height", less: "Lower wall faces", more: "Taller wall faces",
    scope: "Use one shared apparent height relative to world cells for every matching wall, interpreted consistently in both horizontal and vertical runs. Keep the cap-to-side-face balance set by Wall side-face exposure, both required opposite faces, corners, doors, footprints and the fixed camera; do not independently stretch one wall orientation.", replaces: "fixed low-profile wall height" },
  { key: "natural_boundaries", label: "Natural-boundary squareness", less: "More natural contours within occupied cells", more: "More clearly stepped cell boundaries",
    scope: "Adjust outlines of existing perimeter cliffs, mountains, natural rock walls, riverbanks and shorelines within their occupied world cells. This boundary-specific shape adjustment takes precedence over generic contour-preservation wording only within that scope. Preserve existing geological continuity and separate rock identities; changing squareness alone must not fuse separate rocks or split a continuous formation into boulders. Keep the same grid origin, cell size, cardinal orientation, apparent height, camera and footprints everywhere, including image edges. Never rotate perimeter features, expose terrain grid seams or add boundary objects.", replaces: "the inherited degree of stepped natural-boundary contours" },
  { key: "ground_detail", label: "Ground detail density", less: "Fewer small ground marks", more: "More selective small ground marks",
    scope: "Adjust small drawn marks on natural ground only, independently of broad Ground tonal variation and texture on buildings or props. Preserve crispness and readable open ground; add no physical clutter, decorative props, moss objects, puddles or grid seams. Ground-specific detail takes precedence over general Surface texture on natural ground.", replaces: "fixed sparse natural-ground surface marks" },
  { key: "water_depth", label: "Water depth readability", less: "Subtler shallow-to-deep separation", more: "Clearer shallow-to-deep separation",
    scope: "Use matte shallow-shore and deeper-interior tones in the existing water color family. Adjust visual depth cues only; preserve water level, banks, footprint and ripple amount. No reflections, gloss, glow, invented submerged objects or new water; broad depth bands are not surface noise.", replaces: "restrained water depth-color variation" },
  { key: "terrain_overlays", label: "Terrain overlay amount", less: "Fewer secondary ground-cover patches", more: "More secondary ground-cover patches",
    scope: "Adjust number and coverage of visual patches using ground-cover materials already present. Keep primary terrain types, gameplay footprints and biome fixed. Enforce a clear base-to-cover layer order; secondary covers never overwrite paths, doors, constructed paving or floors. Keep this independent of within-material tonal variation and fine marks.", replaces: "the inherited amount of overlapping ground-cover treatment" },
  { key: "wall_faces", label: "Wall side-face exposure", less: "Broader top cap with narrower visible side faces", more: "Narrower top cap with wider visible side faces",
    scope: "Repartition visible surface area between the top cap and BOTH opposite masonry side faces in every wall orientation. Both actual side faces must remain visible. Change their projected widths independently of masonry tones, shading, texture, outlines and contact shadows; extra contrast alone does not change exposure. Preserve overall wall width, shared apparent height, run length, footprints, corners, intersections, doors, grid and camera.", replaces: "fixed narrow-cap proportions and restrained lateral-wall-face exposure" },
  { key: "prop_isolation", label: "Prop isolation", less: "Less visual padding inside prop footprints", more: "Clearer visual padding inside prop footprints",
    scope: "Adjust clear space around each existing prop inside its assigned footprint, consistently for repeated assets. Preserve object identity, count, anchors, gameplay scale and connected paths; never merge objects or force larger props into one-cell dimensions. No selection markers, halos, added tiles or rearrangement of neighboring objects.", replaces: "the inherited visual padding around individual props" },
  { key: "tree_crown", label: "Tree crown exposure", less: "More visible trunk within the fixed view", more: "More crown and less visible trunk",
    scope: "Adjust crown-versus-trunk exposure for existing trees while keeping the established mostly overhead sprite camera, tree scale, species, grid anchors and footprints. Apply consistently to matching trees, including perimeter trees. Do not tilt the tree camera or replace foliage layering with blur.", replaces: "the inherited tree crown-to-trunk visibility balance" },
  { key: "lighting_directionality", label: "Lighting directionality", less: "More even ambient form shading", more: "More coherent directional form shading",
    scope: "Adjust face-orientation bias in matte form shading across existing structures using one shared light direction. Keep the base ambient level, material colors, geometry and contact shadows independent. No new light sources, local light pools, cast illumination, long shadows, glow or bloom. This specific face-shading bias supersedes fixed even-form-shading wording while preserving even base ambient illumination.", replaces: "fixed ambient-only form-shading directionality" },
] as const;

export const SCENE_DIRECTION_PARAMETERS = [
  ...SHARED_DIRECTION_PARAMETERS,
  { key: "contact_shadows", label: "Contact-shadow strength",
    less: "Lighter grounding shadows", more: "Darker grounding shadows",
    scope: "Adjust darkness only where existing objects meet the ground. Keep contact shadows compact, ambient lighting even and edges governed by Shadow softness; add no long cast shadows, light sources, glow or halos.",
    replaces: "small contact-shadow intensity" },
  { key: "ground_variation", label: "Ground tonal variation",
    less: "More uniform natural ground", more: "Broader muted tonal patches",
    scope: "Vary broad tones within existing soil or grass, independently of fine texture and boundaries between materials. Preserve continuous ground, terrain types, paths and invisible grid; no tiled patches, checkerboards, new moss, puddles or surface objects.",
    replaces: "subtle, quiet within-material terrain color variation" },
  { key: "rock_facets", label: "Rock facet complexity",
    less: "Fewer, larger rock planes", more: "More, smaller rock planes",
    scope: "Adjust crisp plane subdivisions within existing natural rocks, cliffs and continuous natural rock-wall formations only. Preserve rock-object count, separation and geological continuity; subdivisions are facets, not extra rock objects or seams between boulders. Keep silhouettes, snapped footprints and camera fixed; preserve masonry joints and wall faces. This rock-specific subdivision setting takes precedence over general shape abstraction or structural detail for rock interiors.",
    replaces: "a few broad natural-rock facets" },
  { key: "water_detail", label: "Water surface detail",
    less: "Calmer, smoother water", more: "More visible matte ripples",
    scope: "Adjust subtle ripple marks on existing water only, independently of other surface texture. Preserve water boundaries, level and color family; no reflections, gloss, glow, foam objects or newly added water.",
    replaces: "mostly smooth water with a few subtle ripples" },
  { key: "foliage_variety", label: "Foliage variety",
    less: "Fewer repeated plant types", more: "More distinct suitable plant types",
    scope: "Change the mix of biome-appropriate non-crop plant types within already occupied vegetation cells and clusters. Preserve plant count, density, gaps, footprints, paths and explicitly requested species or crop identities. Keep leaf layering independent; no additional vegetation or perimeter crowding.",
    replaces: "fewer foliage types in existing plant groupings" },
  { key: "shape_abstraction", label: "Shape abstraction",
    less: "More literal component shapes", more: "Fewer, bolder shape masses",
    scope: "Adjust the shape language of existing assets within the same footprints while retaining object identity, gameplay function, construction topology, meaningful joints and required wall planes. Keep texture, line strength and vector cleanliness independent; never merge separate gameplay objects or change the camera.",
    replaces: "the inherited degree of shape simplification" },
  ...GEOMETRY_DIRECTION_PARAMETERS,
] as const;

export type DirectionParameterKey = (typeof SCENE_DIRECTION_PARAMETERS)[number]["key"] | (typeof CREATURE_DIRECTION_PARAMETERS)[number]["key"];
type DirectionParameter = (typeof SCENE_DIRECTION_PARAMETERS)[number] | (typeof CREATURE_DIRECTION_PARAMETERS)[number];
const parameterControl = (parameter: DirectionParameter) =>
  [parameter.key, parameter.label, 0, `Current / inherit: preserve the established guide or parent treatment. Less: ${parameter.less}. More: ${parameter.more}. Scope: ${parameter.scope}`] as const;
export const SCENE_PARAMETER_CONTROLS = SCENE_DIRECTION_PARAMETERS.map(parameterControl);
export const CREATURE_PARAMETER_CONTROLS = [...SHARED_DIRECTION_PARAMETERS, ...CREATURE_DIRECTION_PARAMETERS].map(parameterControl);

export function isDirectionParameter(key: string): key is DirectionParameterKey {
  return SCENE_DIRECTION_PARAMETERS.some((parameter) => parameter.key === key) ||
    CREATURE_DIRECTION_PARAMETERS.some((parameter) => parameter.key === key);
}
export function isInheritedControl(key: string) {
  return key === "outline_hierarchy" || isDirectionParameter(key);
}
export function inheritedValueLabel(value: number) {
  return value === 0 ? "Current / inherit" : `${value > 0 ? "+" : ""}${value}`;
}

export const LIGHTING_DIRECTIONS = ["Current / inherit", "North", "North-east", "East", "South-east", "South", "South-west", "West", "North-west"] as const;
export function normalizeLightingDirection(value: number) {
  return Number.isInteger(value) && value >= 0 && value < LIGHTING_DIRECTIONS.length ? value : 0;
}
