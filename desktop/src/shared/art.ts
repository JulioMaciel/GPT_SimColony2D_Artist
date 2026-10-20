import type { Weights } from "./types";
import { SCENE_PARAMETER_CONTROLS, normalizeLightingDirection } from "./direction-parameters.ts";
export const MAIN_MODEL = "gpt-6-luna";
export const IMAGE_MODEL = "gpt-image-2.5-sunburst";
export const CONTROLS = [
  [
    "saturation",
    "Palette saturation",
    30,
    "Muted colors → richer earthy colors",
  ],
  [
    "structure",
    "Structural detail",
    65,
    "Broad forms → more construction detail",
  ],
  [
    "texture",
    "Surface texture",
    20,
    "Quiet surfaces → more grain and small marks",
  ],
  [
    "regularity",
    "Layout regularity",
    55,
    "Irregular cell patterns → orderly spacing; always grid-aligned",
  ],
  [
    "density",
    "Prop density",
    40,
    "Open ground → more objects; keep paths connected",
  ],
  ["brightness", "Ambient brightness", 35, "Darker → more visible midtones"],
  [
    "variation",
    "Hand-drawn variation",
    35,
    "Straight contours → organic silhouettes within grid footprints",
  ],
  [
    "outlines",
    "Outline emphasis",
    60,
    "Lighter contours → stronger outer contours",
  ],
  [
    "outline_hierarchy",
    "Outline hierarchy",
    0,
    "Current / inherit adds no drawing instruction. Less → more even contour prominence; more → clearer gameplay-object contours against quieter background foliage and terrain. Preserve crisp edges, material colors and the existing art direction; no fixed pixel widths or mandatory outline colors.",
  ],
  [
    "shading",
    "Shading depth",
    40,
    "Flatter color planes → stronger stepped shadows",
  ],
  ["warmth", "Palette warmth", 50, "Cooler → warmer earthy hues"],
  [
    "material_contrast",
    "Material contrast",
    55,
    "Subtle → clear boundaries between materials",
  ],
  [
    "wear",
    "Wear & damage",
    20,
    "Intact → selective chips, cracks and worn edges",
  ],
  [
    "hardware",
    "Small hardware",
    40,
    "Fewer → more hinges, bolts and metal fittings",
  ],
  [
    "ornament",
    "Decorative trim",
    25,
    "Plain surfaces → more decorative bands and trim",
  ],
  [
    "foliage",
    "Foliage layering",
    50,
    "Simple leaf masses → layered leaf clusters",
  ],
  [
    "tile_pattern",
    "Tile patterns",
    40,
    "Constructed paving only: quiet slabs → clearer masonry seams; never reveal the world grid on soil or grass",
  ],
  [
    "prop_variation",
    "Repeated-prop variety",
    35,
    "Identical props → varied details with matching footprints",
  ],
  ["shadow_softness", "Shadow softness", 35, "Crisp → softer shadow edges"],
  [
    "svg_style",
    "SVG drawing style",
    35,
    "Hand-inked irregular edges → cleaner vector-like paths, simplified geometric color planes and consistent contours; a drawing treatment, with PNG output unchanged",
  ],
  [
    "gradient_colors",
    "Gradient colors",
    20,
    "Flat stepped color fills → subtle matte color transitions within existing forms; preserve clear silhouettes and avoid blur, gloss, glow or new lighting",
  ],
  ...SCENE_PARAMETER_CONTROLS,
] as const;
export const DEFAULT_WEIGHTS: Weights = Object.fromEntries(
  [...CONTROLS.map(([key, , value]) => [key, value]), ["lighting_direction", 0]],
);
export function normalizeWeights(values: Weights = {}): Weights {
  return Object.fromEntries(
    [...CONTROLS.map(([key, , value]) => [
      key,
      Number.isFinite(values[key]) ? roundWeight(values[key]) : value,
    ]), ["lighting_direction", normalizeLightingDirection(values.lighting_direction)]],
  );
}
export const WEIGHT_STEP = 1;

export function roundWeight(value: number) {
  return Number(value.toFixed(6)) || 0;
}

// Each click moves the current absolute weight by one unit in either direction.
export function adjustWeight(target: number, direction: -1 | 1) {
  const next = roundWeight(target + direction * WEIGHT_STEP);
  return Number.isFinite(next) ? next : target;
}

export function describeWeightChange(baseline: number, target: number) {
  const delta = roundWeight(target - baseline);
  if (!delta) return "unchanged";
  const signed = (value: number) => `${value > 0 ? "+" : ""}${value}`;
  return `${signed(delta)} weight unit${Math.abs(delta) === 1 ? "" : "s"}`;
}

// These references inform scene content; the locked studio art direction still governs rendering.
export const RANDOM_SCENE_VARIATIONS = [
  {
    biome: "Bogside Herbalist Hamlet",
    inspiration: "The Witcher",
    brief: "A peat-bog hamlet with reed beds, shallow dark pools, a roofless timber herbalist cottage and connected plank walkways. Use drying-herb racks, wicker baskets and a small wayside shrine as the focal props.",
  },
  {
    biome: "Orchard Border Village",
    inspiration: "The Witcher",
    brief: "A war-worn border village among muted apple orchards, with a roofless half-timber cottage, low fieldstone fences and a muddy cart lane. A cider press, harvest baskets and a broken cart establish the abandoned rural setting.",
  },
  {
    biome: "Rainworn Trade Quarter",
    inspiration: "The Witcher",
    brief: "A rain-soaked riverside trading quarter with brick-and-timber warehouse cutaways, narrow stone lanes and a stepped canal bank. Group cargo crates, mooring posts and folded market awnings around one small loading court.",
  },
  {
    biome: "Windswept Island Sanctuary",
    inspiration: "The Witcher",
    brief: "A rugged island sanctuary on a heather-covered shore, with a roofless timber hall, dry-stone enclosures and a weathered standing-stone shrine. Connect the shrine and a small boat landing with clear paths between individual shoreline rocks.",
  },
  {
    biome: "Abandoned Vineyard Estate",
    inspiration: "The Witcher",
    brief: "An abandoned vineyard with orderly vine rows, a roofless pale-limestone estate courtyard and subdued ochre soil. Place a wine press, casks and a neglected stone fountain around connected garden paths; keep the mood somber and the foliage muted.",
  },
  {
    biome: "Pinewood Logging Camp",
    inspiration: "Skyrim",
    brief: "A cold pine-forest logging camp beside a narrow stream, with a roofless heavy-timber lodge and a timber mill yard. Stacked cut logs, a saw frame and woodcutting blocks border a clear packed-earth hauling path.",
  },
  {
    biome: "Snowbound Barrow Approach",
    inspiration: "Skyrim",
    brief: "A snowbound burial-mound entrance framed by weathered stone pillars and low snow-covered pines. Connect a small offering court to the barrow doorway with worn paving, using sealed burial urns and unlettered carved stones as sparse focal details.",
  },
  {
    biome: "Geothermal Tundra Shrine",
    inspiration: "Skyrim",
    brief: "An open tundra shrine among shallow mineral pools, pale mineral crusts and muted yellow grasses. Low stone causeways link a simple standing-stone enclosure and an abandoned timber shelter; use offering bowls and stacked firewood sparingly.",
  },
  {
    biome: "Ancient Brassworks Vault",
    inspiration: "Skyrim",
    brief: "An underground vault of squared stone chambers, tarnished brass pipework and inactive mechanical assemblies. Connect a compact workshop and a sealed gate with broad walkable paving, using a few gear housings, workbenches and metal storage chests.",
  },
  {
    biome: "Frostbound Mountain Monastery",
    inspiration: "Skyrim",
    brief: "A frostbound mountain monastery represented by a single-level roofless stone cloister, a sheltered practice court and snow-dusted rock formations. Connect a plain altar, wooden benches and stacked provisions with worn flagstone paths through sparse juniper.",
  },
  {
    biome: "Overgrown Sacred Grove",
    inspiration: "Baldur's Gate 3",
    brief: "A secluded sacred grove with broad-rooted trees, a low circular stone sanctuary and a roofless herb-tending alcove. Clear earthen paths link a carved stone basin, medicinal planting beds and a few woven supply baskets among layered foliage.",
  },
  {
    biome: "Deep Mushroom Crossing",
    inspiration: "Baldur's Gate 3",
    brief: "A subterranean crossing over a shallow dark stream, with giant shelf fungi, mineral columns and muted violet mushroom beds. A cardinally aligned stone bridge connects a small abandoned supply camp to a ruined gateway; fungi use matte local color without emitted light.",
  },
  {
    biome: "Shadowcursed Tollhouse",
    inspiration: "Baldur's Gate 3",
    brief: "An abandoned tollhouse cutaway beside a broken road through dead woodland and gray reed beds. Keep a connected route through the gate and counting room, with a coin chest, overturned desks and a few compact masonry fragments in a desaturated palette.",
  },
  {
    biome: "Rivergate Merchant Ward",
    inspiration: "Baldur's Gate 3",
    brief: "A fortified riverside merchant ward with roofless stone shopfronts, a gate court and a small public well. Orthogonal cobbled lanes connect restrained burgundy market awnings, produce baskets and an enclosed apothecary garden beside the river wall.",
  },
  {
    biome: "Forgotten Temple Cistern",
    inspiration: "Baldur's Gate 3",
    brief: "A forgotten temple cistern with dark stone chambers, shallow still-water basins and broken colonnade sections. Broad paved causeways connect a plain ritual platform, sealed reliquary chests and a pump alcove; use restrained amethyst stone inlays as material accents.",
  },
  {
    biome: "Desecrated Cathedral Close",
    inspiration: "Diablo",
    brief: "A ruined cathedral precinct with a roofless nave, pointed-arch gateways and a walled burial garden. Clear flagstone paths connect a cracked font, iron votive stands and sealed stone tombs among sparse dead cypress trees and compact rubble.",
  },
  {
    biome: "Plague-Stricken Town Square",
    inspiration: "Diablo",
    brief: "An abandoned plague-stricken town square with boarded timber-and-stone shop cutaways and a dry central fountain. Leave a connected passage through quarantine barricades, with shuttered market stalls, medicine crates and abandoned handcarts as the main props.",
  },
  {
    biome: "Bloodthorn Badlands Shrine",
    inspiration: "Diablo",
    brief: "A desolate red-earth badlands shrine enclosed by separate dark sandstone rocks and dusty burgundy thorn shrubs. Connect a weathered sacrificial stone, empty iron cages and a ruined gate with quiet dusty paths; keep the ritual site unoccupied.",
  },
  {
    biome: "Cinderbound Infernal Forge",
    inspiration: "Diablo",
    brief: "An infernal forge ruin built from black basalt and blackened iron amid ash and cooled slag channels. Broad stone walkways link an extinguished furnace, a heavy anvil and a few chain winches; use dull rust-red mineral accents with readable charcoal midtones.",
  },
  {
    biome: "Buried Desert Necropolis",
    inspiration: "Diablo",
    brief: "A half-buried sandstone necropolis with roofless tomb chambers, heavy burial gateways and windblown sand encroaching on paved courts. Connected paths pass sealed sarcophagi, grouped funerary urns and a dry oasis well with sparse withered palms.",
  },
] as const;
export const SETTINGS = [
  "Forest",
  "Jungle",
  "Tundra",
  "Marsh",
  "Desert",
  "Mountain",
  "Coastal",
  "Haunted Moor",
  "Cursed Woodland",
  "Ashen Wastes",
  "Volcanic Crags",
  "Glacial Ruins",
  "Fungal Caverns",
  "Crystal Caverns",
  "Sunken Ruins",
  "Storm Coast",
  "Blighted Farmland",
  "Graveyard Vale",
  "Ruined Highlands",
  "Catacombs",
  ...RANDOM_SCENE_VARIATIONS.map((variation) => variation.biome),
];
export function mergeLearning(
  base: string,
  content: string,
  marker = "STYLE PRACTICE LEARNINGS",
  heading = "Score-inferred drawing-style preferences",
) {
  if (learnedSection(base, marker) === content.trim() &&
      base.includes(`<!-- BEGIN ${marker} -->`) &&
      base.split(`<!-- BEGIN ${marker} -->`).length === 2) return base;
  const begin = `<!-- BEGIN ${marker} -->`,
    end = `<!-- END ${marker} -->`;
  base = withoutLearning(base, marker);
  return content.trim()
    ? `${base.trim()}\n\n${begin}\n## ${heading}\n${content.trim()}\n${end}`
    : base;
}
export function withoutLearning(base: string, marker: string) {
  const original = base;
  const begin = `<!-- BEGIN ${marker} -->`, end = `<!-- END ${marker} -->`;
  let start = base.indexOf(begin), finish = base.indexOf(end, start);
  while (start >= 0 && finish >= 0) {
    base = base.slice(0, start) + base.slice(finish + end.length);
    start = base.indexOf(begin);
    finish = base.indexOf(end, start);
  }
  return base === original ? original : base.trim();
}
export function learnedSection(base: string, marker = "STYLE PRACTICE LEARNINGS") {
  const begin = `<!-- BEGIN ${marker} -->`, end = `<!-- END ${marker} -->`;
  const start = base.indexOf(begin), finish = base.indexOf(end, start);
  return start >= 0 && finish >= 0
    ? base.slice(start + begin.length, finish).replace(/^\s*##[^\n]*\n/, "").trim()
    : "";
}
