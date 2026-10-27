import type { Weights } from "./types";
import { learnedRuleTextForSource, learnedSourceForMarker, mergeLearnedRules, readLearnedRules } from "./learned-rules.ts";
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
    "Current / inherit keeps standalone natural and built objects comparably prominent against quiet continuous ground. Less → more even object/background contours; more → stronger object/background separation. Trees and rocks are objects, not automatically background. Change contour prominence only.",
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
    "Plain functional doors, chests and furniture by default → deliberately added decorative trim; retain working fittings",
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
    "More organic contours, selective marks and smaller color areas → cleaner controlled contours, quieter marks and broader flatter matte color areas. Surface texture can fine-tune marks independently; PNG output unchanged",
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

// Move the current absolute weight by the requested step, one unit by default.
export function adjustWeight(target: number, direction: -1 | 1, step = WEIGHT_STEP) {
  const next = roundWeight(target + direction * step);
  return Number.isFinite(next) ? next : target;
}

export function describeWeightChange(baseline: number, target: number) {
  const delta = roundWeight(target - baseline);
  if (!delta) return "unchanged";
  const signed = (value: number) => `${value > 0 ? "+" : ""}${value}`;
  return `${signed(delta)} weight unit${Math.abs(delta) === 1 ? "" : "s"}`;
}

// Inspiration labels describe subject matter only; the current global guide governs the artwork.
export const RANDOM_SCENE_VARIATIONS = [
  {
    biome: "Bogside Herbalist Hamlet",
    inspiration: "The Witcher",
    brief: "A peat-bog hamlet centered on a single-level roofless timber herbalist cottage and its working herb yard. Cardinal plank walkways connect the visible cottage door, a drying rack, a preparation bench and separate wicker supply baskets. Shallow peat pools have restrained natural banks; short reed beds and a few compact willow trees leave clear gaps around the yard. Use muted olive plants, dark peat and weathered warm wood, with plain functional fittings on the cottage furniture.",
  },
  {
    biome: "Orchard Border Village",
    inspiration: "The Witcher",
    brief: "A war-worn border village organized around a small apple harvest and cider yard. A single-level roofless half-timber cottage, a working cider press and separate harvest baskets border a clear muddy cart lane; a repairable handcart occupies its own space beside the route. Low cardinal fieldstone walls divide sparse orchard rows, with compact tree crowns and gaps between their footprints. Keep apples subdued, timber fittings plain and damage selective, so the harvest and repair activities remain easy to read.",
  },
  {
    biome: "Rainworn Trade Quarter",
    inspiration: "The Witcher",
    brief: "A wet riverside trading quarter centered on a small cargo-loading court and single-level roofless brick-and-timber warehouses. Cardinal stone lanes connect visible warehouse doors, separate cargo crates, a weighing bench and mooring posts on a plain timber landing. The natural riverbank bends gently within its occupied cells; squared edges belong only to constructed quay sections. Keep puddles sparse, water matte blue-green and storage furniture unornamented, with clear walking space between the loading stations.",
  },
  {
    biome: "Windswept Island Sanctuary",
    inspiration: "The Witcher",
    brief: "A rugged island sanctuary with a single-level roofless timber hall, a standing-stone ritual court and a small supply landing. Clear cardinal paths connect the hall door, a plain offering table, a storage chest and the mooring posts. Low dry-stone walls follow the construction grid; coastal rock boundaries form continuous low geological masses with broad top facets and restrained irregular contours. Leave separate loose shore rocks distinct and heather in sparse muted patches around naturally bending water edges.",
  },
  {
    biome: "Abandoned Vineyard Estate",
    inspiration: "The Witcher",
    brief: "An abandoned vineyard estate centered on a single-level roofless pale-limestone pressing room and a connected service courtyard. A wine press, separate storage casks and a plain workbench establish the production area; a stone water trough serves the vine beds. Cardinal garden paths divide short orderly vine rows, with each harvest plant contained in its own cell and no overlapping row above. Keep ochre soil continuous and quiet, foliage muted and furniture plain, with enough open space to move between each station.",
  },
  {
    biome: "Pinewood Logging Camp",
    inspiration: "Skyrim",
    brief: "A cold pinewood logging camp with a single-level roofless heavy-timber lodge and a working mill yard beside a narrow stream. A cardinal packed-earth hauling route connects the visible lodge door, a saw frame, a woodcutting block and a compact timber stockpile, each with a separate usable footprint. Keep conifers compact, spaced and viewed from above; draw natural stream bends inside occupied cells. Use readable timber joints and functional fittings, with stored logs serving production rather than scattered fallen-timber decoration.",
  },
  {
    biome: "Snowbound Barrow Approach",
    inspiration: "Skyrim",
    brief: "A snowbound barrow approach with a low continuous burial mound and a clearly visible stone entrance. A cardinal paved route connects a small ritual court, a plain offering slab and a few sealed burial urns that serve as searchable containers. Snow lies in broad muted patches around compact, separated pines; keep the mound and nearby rock tops more prominent than their short side faces. Use simple structural doorway blocks and restrained wear, leaving the entrance and walking route unobstructed.",
  },
  {
    biome: "Geothermal Tundra Shrine",
    inspiration: "Skyrim",
    brief: "An open tundra shrine beside shallow mineral pools with restrained natural bank contours and quiet pale mineral deposits. Cardinal stone causeways connect a simple standing-stone ritual enclosure to a single-level roofless timber shelter, a plain offering table and a small fuel store. Keep yellow grasses in a few separated muted clumps and the pool surfaces mostly smooth, without steam effects or emitted light obscuring their edges. Each usable object retains its own footprint and clear access from the causeways.",
  },
  {
    biome: "Ancient Brassworks Vault",
    inspiration: "Skyrim",
    brief: "An underground brassworks vault shown as connected single-level roofless stone chambers. Broad cardinal paving links a visible sealed gate, a repair bench, a spare-parts chest and one inactive gear assembly, with separate footprints and clear maintenance access. Tarnished brass pipes follow straight wall runs and turn at right angles; low masonry retains a narrow cap and two short readable faces. Use quiet charcoal stone and dull brass, plain working fasteners and broad mechanical forms without ornamental machinery or luminous effects.",
  },
  {
    biome: "Frostbound Mountain Monastery",
    inspiration: "Skyrim",
    brief: "A frostbound mountain monastery shown as a single-level roofless stone cloister, a practice court and a small provision room. Cardinal flagstone paths connect visible doors, a plain ritual altar, separate wooden benches and storage crates; keep room to use each station. Snow-dusted natural rock walls form continuous low masses with broad top facets and irregular outer contours inside their footprints. Sparse juniper groups leave open gaps, and the monastery furniture uses plain joints and working fittings.",
  },
  {
    biome: "Overgrown Sacred Grove",
    inspiration: "Baldur's Gate 3",
    brief: "A secluded sacred grove centered on a low rectangular stone ritual court and a single-level roofless herb-tending alcove. Clear cardinal earthen paths connect a plain healing basin, a preparation bench, medicinal planting beds and separate woven supply baskets. Use a few compact overhead tree crowns and distinct leaf groups, with roots contained within each tree's footprint and clear gaps around the court. Keep the basin and furniture functional and unornamented, with muted greens and quiet continuous soil between the plantings.",
  },
  {
    biome: "Deep Mushroom Crossing",
    inspiration: "Baldur's Gate 3",
    brief: "A subterranean supply crossing over a shallow dark stream with naturally bending banks. A cardinal stone bridge connects an abandoned sorting camp, separate supply crates and a clearly visible ruined gate. Continuous low cave-rock boundaries use broad overhead facets; compact shelf-fungus groups and muted violet harvest mushrooms occupy distinct footprints with walking gaps. Keep the bridge approaches clear, the gate construction plain and the fungi matte, using local color without bioluminescence or reflected glow.",
  },
  {
    biome: "Shadowcursed Tollhouse",
    inspiration: "Baldur's Gate 3",
    brief: "An abandoned tollhouse beside a damaged cardinal road through sparse dead woodland. Show the building as a single-level roofless counting room with a visible entrance, a plain counting desk, a coin chest and a gate mechanism, each separately usable. Keep a connected route through the gate and room; salvageable masonry stays in one compact pile outside that route. Gray reeds and compact dead trees leave gaps around the road, with a desaturated but readable palette and no supernatural lighting effects.",
  },
  {
    biome: "Rivergate Merchant Ward",
    inspiration: "Baldur's Gate 3",
    brief: "A fortified riverside merchant ward with single-level roofless stone shops, a gate court and a public water well. Cardinal cobbled lanes connect visible shop doors, plain sales counters, separate produce baskets and a small apothecary garden. Low river-wall runs show narrow caps and short lateral faces; beyond constructed quay sections, the waterbank has restrained natural bends. Use burgundy only on a few folded stall cloths, fit each crop within one planting cell and keep the trading lanes open.",
  },
  {
    biome: "Forgotten Temple Cistern",
    inspiration: "Baldur's Gate 3",
    brief: "A forgotten temple cistern shown as connected single-level roofless stone chambers around shallow constructed water basins. Broad cardinal causeways connect a plain ritual platform, a sealed storage chest and a working pump alcove; keep each station accessible. Low masonry and basin rims have readable cap and side planes, while a compact salvage pile accounts for broken stone. Use restrained amethyst-colored stone accents within paving, matte blue-green water and unornamented chest fittings, without reflections or localized light pools.",
  },
  {
    biome: "Desecrated Cathedral Close",
    inspiration: "Diablo",
    brief: "A ruined cathedral precinct shown as a single-level roofless nave, low burial-garden walls and visible doorways with restrained pointed-arch frames. Clear cardinal flagstone routes connect a cracked usable font, a plain altar, storage chests and searchable sealed stone tombs. Keep any votive stands clear of the altar and walking routes, with flames contributing no surrounding illumination. Use sparse compact dead cypresses, one intentional masonry salvage pile and plain functional furniture in readable charcoal and weathered wood.",
  },
  {
    biome: "Plague-Stricken Town Square",
    inspiration: "Diablo",
    brief: "An abandoned plague-stricken town square organized around a dry water fountain and a medicine distribution point. Single-level roofless timber-and-stone shops have visible boarded doorways; plain market counters, separate medicine crates and repairable handcarts retain individual footprints. Cardinal lanes leave a connected passage through functional quarantine barricades to each supply station. Establish neglect through a few damaged boards and subdued colors, keeping paving readable and omitting bodies, scattered decorative wreckage and atmospheric haze.",
  },
  {
    biome: "Bloodthorn Badlands Shrine",
    inspiration: "Diablo",
    brief: "A desolate red-earth shrine enclosed on two sides by continuous low sandstone formations with connected broad facets and restrained irregular outer contours. Quiet cardinal paths connect a plain ritual slab, an empty usable iron cage, a supply chest and a ruined gate, leaving access around each object. Dusty burgundy thorn shrubs form a few compact separated groups; any loose stones remain distinct from the enclosing rock mass. Keep the site unoccupied, its furniture unornamented and the ground broadly colored with sparse surface marks.",
  },
  {
    biome: "Cinderbound Infernal Forge",
    inspiration: "Diablo",
    brief: "An abandoned infernal forge built from black basalt and blackened iron around an extinguished furnace. Broad cardinal stone walkways connect a heavy anvil, a plain tool bench, an ore bin and a chain winch, each with clear working space and a separate footprint. Cooled slag channels and continuous low basalt boundaries have broad facets and restrained natural contours. Use readable charcoal midtones, dull rust-red mineral accents and quiet ash, with no molten glow, smoke veil or decorative chains unrelated to the machinery.",
  },
  {
    biome: "Buried Desert Necropolis",
    inspiration: "Diablo",
    brief: "A half-buried sandstone necropolis shown as single-level roofless tomb chambers and paved excavation courts. Cardinal paths connect visible burial doors, searchable sealed sarcophagi, separate funerary storage urns and a dry well. Windblown sand forms broad quiet deposits around the paving without concealing entrances or reading as a square ground pattern. Keep palms compact and widely spaced, masonry low with readable caps and short faces, and burial furniture plain enough to show its construction and gameplay role.",
  },
] as const;
export const RANDOM_SCENE_SETTINGS: readonly { biome: string; brief: string; inspiration?: string }[] = [
  {
    biome: "Forest",
    brief: "A temperate woodland charcoal camp centered on a single-level roofless forester's hut and a small production clearing. Cardinal packed-earth paths connect the visible hut door, an unlit charcoal kiln, a woodcutting block and a separate timber store. Compact oak trees and a few fern groups occupy spaced footprints around quiet mossy soil, leaving open ground at the image edges. Keep wood joints, stored fuel and plain working fittings legible without adding scattered decorative branches.",
  },
  {
    biome: "Jungle",
    brief: "A humid jungle medicine outpost with a single-level roofless stone workroom and a small herb-processing yard. Cardinal walkways connect its visible door, a plain preparation bench, a water cistern and separate supply baskets. Compact broadleaf trees and a few distinct fern groups leave clear gaps; roots remain within their tree footprints. Use subdued deep greens, warm timber and quiet damp soil, with a shallow naturally edged pool and sparse puddles rather than dense vegetation or glossy wet surfaces.",
  },
  {
    biome: "Tundra",
    brief: "A cold tundra provision stop with a single-level roofless stone-and-timber storehouse beside an open sled-loading yard. Cardinal worn paths connect the visible storehouse door, a plain repair bench, separate provision crates and a parked freight sled. Low shrubs and muted straw-colored grasses form sparse groups among broad frost patches. Keep natural rock boundaries low and continuous with broad top facets, and preserve readable ground and access to every station without a solid ring of perimeter rocks or trees.",
  },
  {
    biome: "Marsh",
    brief: "A marsh reed-harvesting station with a single-level roofless timber store and a connected drying yard. Cardinal plank walks link a visible door, a reed-drying rack, separate supply baskets and mooring posts. Shallow dark pools have naturally bending banks within their occupied cells; short reed beds and compact willow trees leave generous walking gaps. Use quiet peat, muted olive plants and matte blue-green water, keeping each harvested reed bundle a deliberate stockpile rather than decorative clutter.",
  },
  {
    biome: "Desert",
    brief: "A desert caravan water stop organized around a working stone well and a single-level roofless adobe supply room. Cardinal packed-sand lanes connect the visible door, a plain trade counter, separate water jars and storage crates, with open space for loading. Compact date palms occupy spaced footprints and a few thorn shrubs mark the edge of the yard. Use muted ochre sand in broad continuous areas, weathered warm wood and clear adobe midtones, with simple functional fittings and no decorative fabric canopy hiding the work area.",
  },
  {
    biome: "Mountain",
    brief: "A mountain quarry camp with a single-level roofless stone tool shed and a small stone-sorting yard. A cardinal hauling route connects the visible shed door, a plain workbench, a hand winch and separate dressed-stone stockpiles. The quarry boundary is a continuous low geological mass with broad overhead facets and a restrained irregular contour inside its occupied cells. Sparse compact pines and quiet gravel leave open gaps; keep loose rubble distinct, intentional and outside the connected working route.",
  },
  {
    biome: "Coastal",
    brief: "A coastal fishing store beside a sheltered inlet, shown as a single-level roofless timber room and a small net-mending yard. Cardinal paths link the visible door, a plain repair bench, separate fish-storage baskets and a timber landing with mooring posts. The shoreline bends naturally within its occupied cells; low coastal formations remain continuous, with a few distinct loose shore rocks. Keep water smooth and muted, vegetation sparse and the landing clear enough to read as a usable loading point.",
  },
  {
    biome: "Haunted Moor",
    brief: "An abandoned moorland waystation with a single-level roofless stone shelter and an old supply court. Cardinal worn paths connect the visible shelter door, a plain provision chest, a repairable handcart and a shallow stone well. Dark peat pools use restrained natural bank contours; sparse heather and compact leafless trees leave open ground between footprints. Establish the haunted mood through muted gray-olive terrain, selective wear and empty working spaces, with legible midtones and no ghosts, floating objects, fog veil or emitted light.",
  },
  {
    biome: "Cursed Woodland",
    brief: "An abandoned woodland resin camp centered on a single-level roofless timber workroom. A clear cardinal hauling path connects its visible door, a plain preparation bench, sealed resin casks and a woodcutting block, each separately accessible. Use a few compact twisted tree crowns and separated thorn shrubs over quiet dark soil; roots stay inside tree footprints. Suggest the curse through restrained burgundy foliage and selective dead branches, keeping materials matte and the working clearing readable without supernatural effects or crowded perimeter growth.",
  },
  {
    biome: "Ashen Wastes",
    brief: "An ash-covered salvage station with a single-level roofless basalt sorting room and a small open recovery yard. Cardinal stone paths connect the visible door, a plain sorting bench, separate scrap bins and a repairable hauling cart. Continuous low volcanic rock boundaries show broad overhead facets, while salvage piles remain compact usable objects. Use quiet gray ash, readable charcoal stone and dull rust accents; keep the walking routes clear and omit drifting smoke, glowing embers and arbitrary wreckage.",
  },
  {
    biome: "Volcanic Crags",
    brief: "A dormant volcanic ore camp with a single-level roofless basalt tool room and an exposed sorting court. Cardinal stone walkways connect its visible door, a hand winch, a plain tool bench and separate ore bins. Low crag boundaries form continuous geological masses with broad top facets and restrained irregular edges inside their grid footprints; cooled channels remain dark solid material. Use charcoal midtones and dull mineral reds, with sparse scrub and clear access between stations, without lava glow or smoke obscuring the layout.",
  },
  {
    biome: "Glacial Ruins",
    brief: "A frost-covered ruin repurposed as a small recovery camp, shown as a single-level roofless stone hall and a connected salvage court. Cardinal paving links a visible doorway, a plain sorting table, separate recovery crates and an unlit brazier used as a camp fixture. Low icebound rock formations use broad overhead facets and natural outer contours; snow lies in quiet broad patches. Keep cool blue-gray materials matte, damage selective and the route usable, without reflective ice glare, towering cliffs or buried entrances.",
  },
  {
    biome: "Fungal Caverns",
    brief: "A subterranean mushroom-tending station in a single-level roofless stone alcove beside a low continuous cave wall. Cardinal earthen routes connect a plain preparation bench, separate harvest baskets, a water trough and spaced mushroom beds. Keep each harvest cluster within its own planting cell, and use only a few clear fungus types with gaps between their silhouettes. Broad rock facets and muted olive-violet fungi remain matte under even ambient light, with quiet cave soil and no bioluminescence, airborne spores or crowded edges.",
  },
  {
    biome: "Crystal Caverns",
    brief: "A subterranean mineral survey station with a single-level roofless stone store and an open sorting area. Cardinal paved routes connect the visible door, a plain assay bench, separate sample bins and a handcart. Continuous low cave-rock boundaries carry a few compact crystal outcrops with broad crisp facets inside distinct footprints. Use restrained slate, dull amethyst and muted blue mineral colors without emission, glassy reflections or rainbow gradients; keep the outcrops sparse and every station reachable.",
  },
  {
    biome: "Sunken Ruins",
    brief: "A partly flooded stone settlement repurposed as a salvage outpost, with single-level roofless rooms and shallow pools between surviving courts. Cardinal raised walkways connect visible doorways, a plain sorting bench, separate recovery crates and a working pump. Constructed basin rims stay squared, while water against natural ground follows restrained irregular banks within occupied cells. Use muted blue-green water and charcoal masonry, with low readable wall faces, sparse reeds and a continuous dry route through the usable rooms.",
  },
  {
    biome: "Storm Coast",
    brief: "A storm-worn coastal repair station with a single-level roofless stone storehouse and a protected loading court. Cardinal lanes connect the visible door, a plain repair bench, separate cargo crates and a timber landing with functional mooring posts. Continuous low coastal rock masses shelter naturally bending water edges, with sparse salt grasses and a few distinct loose rocks. Suggest recent bad weather through selective damage and small warranted puddles, keeping water matte and the whole working area readable without rain streaks, spray or dramatic lighting.",
  },
  {
    biome: "Blighted Farmland",
    brief: "A failing farmstead centered on a single-level roofless timber granary and a seed-sorting yard. Cardinal dirt lanes connect the visible granary door, a plain workbench, separate seed bins and a repairable handcart. Short orderly crop rows alternate with quiet bare soil; every harvest plant stays within one cell without covering the crop above. Muted yellow-olive leaves and a few damaged fence sections suggest blight, while low cardinal field walls, sparse edge shrubs and clear working space preserve gameplay readability.",
  },
  {
    biome: "Graveyard Vale",
    brief: "A sheltered burial ground with a single-level roofless caretaker's room, low stone enclosure walls and an accessible grave-maintenance yard. Cardinal flagstone paths connect the visible door, a plain tool bench, separate supply crates and searchable stone burial containers. Keep grave markers simple and unlettered, trees compact and widely spaced, and masonry salvage in one intentional pile. Use subdued gray stone and olive ground with quiet surface marks, preserving a connected route around every grave and working station.",
  },
  {
    biome: "Ruined Highlands",
    brief: "A highland watchpost ruin adapted as a small stone-repair camp, shown as a single-level roofless guardroom and an open service court. Cardinal worn paving connects the visible door, a plain mason's bench, a hand winch and separate dressed-stone stores. Continuous low highland rock formations have broad top facets and restrained irregular outer contours, with sparse heather and compact juniper in separated footprints. Keep damage selective, timber fixtures functional and the court open enough to move salvage between stations.",
  },
  {
    biome: "Catacombs",
    brief: "An underground burial complex shown as connected single-level roofless stone rooms and cardinal corridors. Clear paving links visible burial doors, searchable sealed sarcophagi, a plain maintenance bench and separate supply chests in a service alcove. Low masonry runs retain a narrow continuous cap and two short readable lateral faces without hiding the adjacent floor. Use quiet charcoal stone, dull iron fittings and restrained wear, keeping the chambers functional and legible without bones, ornamental clutter or pools of torchlight.",
  },
  ...RANDOM_SCENE_VARIATIONS,
];
// Preserve this catalog order: saved randomizer IDs and drawing-history balance use it.
export const SETTINGS = RANDOM_SCENE_SETTINGS.map((setting) => setting.biome);
export function mergeLearning(
  base: string,
  content: string,
  marker = "STYLE PRACTICE LEARNINGS",
  _heading = "Score-inferred drawing-style preferences",
) {
  const source = learnedSourceForMarker(marker);
  if (!source) return base;
  const hasLegacySource = base.includes(`<!-- BEGIN ${marker} -->`);
  if (!content.trim() && !hasLegacySource && !base.includes(`<!-- BEGIN LEARNED DRAWING PREFERENCES -->`)) return base;
  const accepted = content.split(/\r?\n/).flatMap((line) => /^\s*[-*]\s+/.test(line)
    ? [line.replace(/^\s*[-*]\s+/, "").trim()] : []).filter(Boolean);
  return mergeLearnedRules(base, accepted, { source });
}
export function withoutLearning(base: string, marker: string) {
  const source = learnedSourceForMarker(marker);
  if (source) return mergeLearnedRules(base, [], { source });
  return base;
}
export function learnedSection(base: string, marker = "STYLE PRACTICE LEARNINGS") {
  const source = learnedSourceForMarker(marker);
  if (!source) return "";
  return learnedRuleTextForSource(readLearnedRules(base), source).split(/\r?\n/).filter(Boolean).map((rule) => `- ${rule}`).join("\n");
}
