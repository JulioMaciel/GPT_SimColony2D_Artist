import type { Scene, Weights } from "./types";
import { CREATURE_PARAMETER_CONTROLS } from "./direction-parameters.ts";
import { CREATURE_FEATURE_CONTROLS, isCreatureFeature, normalizeCreatureFeatureValue } from "./creature-features.ts";

export type StudioModule = "scenes" | "creatures";
export type CreatureKind = "pawn" | "wild" | "monster";
export type CreatureGender = "male" | "female";
export type CreatureAsset = "outfitted" | "body" | "equipment";
export interface CreatureDesign {
  kind: CreatureKind;
  species: string;
  gender: CreatureGender;
  profession: string;
  age: "adult";
  asset: CreatureAsset;
  /** "all" is a complete clothing sheet; individual keys belong to older saved assets. */
  equipment?: string;
  source_scene_id?: string;
  source_revision_id?: string;
  /** Freeze customized identity text so later pool edits cannot change saved creatures. */
  identity?: { name: string; description: string; profession_name: string; profession_description: string };
}
export interface CreatureInput {
  title?: string;
  notes?: string;
  kind?: CreatureKind;
  species?: string;
  gender?: CreatureGender;
  profession?: string;
  aspect?: string;
  random?: boolean;
}

// Broad fantasy archetypes; identity comes from silhouette, palette and materials.
export const PAWN_RACES = [
  ["human", "Human", "Rounded human head, varied hair and skin tones; adaptable medieval clothing."],
  ["high-elf", "High elf", "Long pointed ears, narrow face, swept hair and restrained elegant trim."],
  ["wood-elf", "Wood elf", "Leaf-shaped ears, earthy coloring, braided hair and woodland cloth."],
  ["dwarf", "Dwarf", "Broad face, heavy brows, compact barrel body and optional substantial beard."],
  ["halfling", "Halfling", "Small rounded silhouette, curly hair, warm face and practical homespun layers."],
  ["gnome", "Gnome", "Small narrow body, prominent nose and ears, expressive brows and intricate cloth."],
  ["orc", "Orc", "Broad jaw, small lower tusks, olive skin and a sturdy compact body."],
  ["goblin", "Goblin", "Large pointed ears, sharp nose, green skin and a small tapered body."],
  ["beastfolk", "Beastfolk", "Feline muzzle, upright ears, tawny fur, mane-like hair and a pawn-shaped torso."],
  ["lizardfolk", "Lizardfolk", "Scaled head, short muzzle, small crest, earthy scales and a tapered torso."],
] as const;

export const WILD_CREATURES = [
  ["wolf", "Grey wolf", "Tapered canine muzzle, pointed ears, grey coat and a compact fur body."],
  ["dire-wolf", "Dire wolf", "Broad lupine skull, heavy neck ruff and charcoal fur."],
  ["fox", "Red fox", "Narrow muzzle, large triangular ears and russet-and-cream fur."],
  ["bear", "Brown bear", "Rounded ears, broad snout, heavy brown fur and a bulky oval body."],
  ["cave-bear", "Cave bear", "Massive brow, small ears, dark shaggy pelt and a heavy body mass."],
  ["boar", "Wild boar", "Blunt snout, short curved tusks and a bristled brown back ridge."],
  ["stag", "Red stag", "Long deer muzzle, branching antlers, pointed ears and chestnut coat."],
  ["elk", "Great elk", "Broad antlers, long face, pale neck ruff and a heavy compact body."],
  ["goat", "Mountain goat", "Backward horns, narrow face, short beard and shaggy pale coat."],
  ["horse", "Wild horse", "Long equine head, upright ears, dark mane and a compact chestnut body."],
  ["aurochs", "Aurochs", "Heavy bovine head, sweeping horns and a dark shoulder hump."],
  ["sheep", "Woolly ram", "Spiral horns, blunt muzzle and a round cream wool mass."],
  ["rabbit", "Hare", "Long upright ears, small muzzle and a soft brown oval body."],
  ["badger", "Badger", "Black-and-white striped face, small ears and a dense grey coat."],
  ["rat", "Giant rat", "Round ears, pointed muzzle, whiskers and a hunched brown body."],
  ["bat", "Cave bat", "Large ears, small face and a compact body; folded wing shapes merge into the body."],
  ["raven", "Raven", "Heavy black beak, glossy-matte dark feather masses and folded wings within the body."],
  ["owl", "Great owl", "Round facial disc, small hooked beak, ear tufts and layered brown feathers."],
  ["eagle", "Mountain eagle", "Hooked beak, pale brow, ochre feathers and folded wings within the body."],
  ["vulture", "Vulture", "Bare angular head, hooked beak, pale neck ruff and dark folded feathers."],
  ["toad", "Giant toad", "Wide mouth, high-set eyes and a squat mottled olive body."],
  ["snake", "Adder", "Broad triangular head and a compact coiled body with muted diamond markings."],
  ["crocodile", "Marsh crocodile", "Long toothed snout, raised eyes and a compact armored body ridge."],
  ["tortoise", "Ancient tortoise", "Blunt beaked head and a domed weathered shell."],
  ["salamander", "Fire salamander", "Broad smooth head, black-and-ochre skin and a compact rounded body; no flames."],
  ["drake", "Drake", "Horned reptile head, heavy neck scales and folded leathery wing masses."],
  ["wyvern", "Wyvern", "Long narrow dragon muzzle, backward horns and a compact folded-wing silhouette."],
  ["griffin", "Griffin", "Eagle beak and brow, tawny neck ruff and folded feather masses."],
  ["hippogriff", "Hippogriff", "Equine ears blended with an avian beak and a feathered brown body."],
  ["owlbear", "Owlbear", "Owl facial disc and beak above a bulky shaggy bear-shaped body."],
  ["basilisk", "Basilisk", "Broad reptile head, stone-colored scales, short crown spines and alert eyes."],
  ["cockatrice", "Cockatrice", "Chicken-like beak and comb with a scaled neck and folded ragged feathers."],
  ["manticore", "Manticore", "Broad leonine face, dark mane, small horns and a compact tawny body."],
  ["unicorn", "Unicorn", "Pale equine head, one spiral horn and a softly flowing mane."],
  ["warg", "Warg", "Heavy canine jaw, short ears, coarse black fur and a hunched neck ridge."],
  ["slime", "Slime", "Simple translucent-looking olive blob with a clean outer contour and matte shading."],
  ["mushroom-beast", "Mushroom beast", "Broad mushroom cap above a compact stalk-like body and simple face."],
  ["thorn-beast", "Thorn beast", "Animal-like bark face, short thorn crown and a compact layered woody body."],
  ["stone-beast", "Stone beast", "Broad animal-like stone head and an oval body of a few interlocking rock planes."],
  ["spectral-hound", "Spectral hound", "Canine silhouette with pale grey fur and hollow dark eyes; matte, without glow."],
] as const;

// Monster identity uses the same drawing language as the rest of Creatures.
// Clothing belongs to the archetype; a random pawn profession must not replace it.
export const MONSTERS = [
  ["revenant", "Revenant", "Weathered skull face, pale loose hair, aged iron helmet and a simple worn leather-and-fur torso."],
  ["ghoul", "Ghoul", "Gaunt pale head, pointed ears, sunken eyes and a ragged charcoal collar over a compact leathery torso."],
  ["skeleton-warrior", "Skeleton warrior", "Simple bone skull, hollow eye sockets and a compact torso under a battered iron helmet and faded mail tabard; no exposed limb bones."],
  ["zombie", "Zombie", "Dull olive-grey skin, clouded eyes, uneven teeth and a worn brown tunic; communicate undeath without gore."],
  ["lich", "Lich", "Pale angular face, hollow eyes, swept silver hair and a dark robe with a few bone clasps; keep the face and robe silhouette readable."],
  ["wraith", "Crowned wraith", "Empty dark hood beneath a narrow aged-metal crown, a few chains and a compact layered charcoal shroud; no visible body or glow."],
  ["vampire", "Vampire", "Pale adult face, small fangs, swept dark hair and a high-collared wine-and-charcoal mantle with one muted metal clasp."],
  ["death-knight", "Death knight", "Skull-like face beneath a plain closed-back iron crown-helmet, broad dark torso armor and a short torn mantle."],
  ["orc-marauder", "Orc marauder", "Broad olive face, short tusks, a coarse dark hair ridge and worn iron-and-leather torso armor with restrained shoulder plates."],
  ["cave-goblin", "Cave goblin", "Large pointed ears, bald speckled grey-green head, broad dark eyes and a simple diagonal hide wrap around a small tapered torso."],
  ["troll", "Troll", "Heavy moss-green head, blunt tusks, amber eyes and a bulky rounded hide body with a few large stone-like warts; no clothing."],
  ["ogre", "Ogre", "Oversized heavy brow, blunt nose, small ears and a broad ochre-grey body under a plain rough hide vest."],
  ["horned-demon", "Horned demon", "Swept ridged horns, rust-red face, angular ears and a compact dark hooded robe with a few bone fastenings; no flames."],
  ["imp", "Imp", "Small adult rust-red face, short curved horns, pointed ears and a ragged brown hood and tunic; compact and sly, with no childlike proportions."],
  ["beast-demon", "Beast demon", "Long goat-like skull face, two curled ram horns, dark heavy mane and a compact shaggy torso with a worn leather mantle."],
  ["forest-spirit", "Forest spirit", "Carved bark face, short branch antlers, quiet green eyes and layered leaf-and-wood body masses; natural foliage, no garments or glow."],
  ["treant", "Treant", "Broad weathered wood face, branching antler crown, dark knot eyes and a compact layered moss-and-leaf torso; no clothing."],
  ["masked-horror", "Masked horror", "Long aged-brass face mask, small backward crown horns and a tattered charcoal feather mantle with two plain round clasps."],
  ["gargoyle", "Gargoyle", "Short swept stone horns, broad bat-like ears, blunt snout and a squat grey stone torso; folded wing masses stay within the body outline."],
  ["fungal-horror", "Fungal horror", "Split ochre mushroom crown, recessed dark face and a compact woody stalk torso with a few broad shelf fungi; no clothing or spores in the air."],
] as const;

export const MONSTER_CONCEPT_SAMPLES = [
  { file: "monster-undead-woodland.png", title: "Undead and woodland concepts", species: ["revenant", "ghoul", "forest-spirit", "masked-horror"] },
  { file: "monster-marauder-wraith.png", title: "Marauder and wraith concepts", species: ["orc-marauder", "wraith", "death-knight"] },
  { file: "monster-lich-demons.png", title: "Lich and infernal concepts", species: ["lich", "vampire", "horned-demon", "imp", "beast-demon"] },
  { file: "monster-undead-forest.png", title: "Undead, goblin, troll and treant concepts", species: ["skeleton-warrior", "zombie", "cave-goblin", "troll", "ogre", "treant"] },
];

export function creatureRoster(kind?: CreatureKind): readonly (readonly [string, string, string])[] {
  return kind === "monster" ? MONSTERS : kind === "wild" ? WILD_CREATURES : PAWN_RACES;
}

export const PROFESSIONS = [
  ["guard", "Town guard", "Combat", "Padded gambeson, simple mail collar, plain cap and leather belt."],
  ["knight", "Knight", "Combat", "Layered plate torso, heraldic cloth and a simple open helmet."],
  ["ranger", "Ranger", "Combat", "Hooded green cloak, leather jerkin and travel belt; no quiver."],
  ["scout", "Scout", "Combat", "Light leather vest, short earth-toned cloak and a practical belt."],
  ["battlemage", "Battlemage", "Combat", "Layered dark robes, reinforced collar and restrained arcane embroidery."],
  ["cleric", "Cleric", "Combat", "Heavy cream robes, small unlettered medallion and a broad cloth collar."],
  ["rogue", "Rogue", "Combat", "Close dark hood, leather tunic and a simple utility belt."],
  ["barbarian", "Barbarian", "Combat", "Fur mantle, rough leather torso covering and a broad belt."],
  ["farmer", "Farmer", "Village", "Homespun tunic, straw hat and a plain work belt."],
  ["blacksmith", "Blacksmith", "Village", "Soot-dark tunic, thick leather apron and a plain belt."],
  ["herbalist", "Herbalist", "Village", "Muted green robe, small cloth hood and herb-colored trim."],
  ["merchant", "Merchant", "Village", "Layered wool tunic, soft cap and a tidy belt pouch."],
  ["innkeeper", "Innkeeper", "Village", "Warm brown waistcoat, plain shirt and linen apron."],
  ["scholar", "Scholar", "Village", "Simple long robe, soft cap and a narrow embroidered collar."],
  ["miner", "Miner", "Village", "Dusty work tunic, plain leather cap and reinforced apron."],
  ["tailor", "Tailor", "Village", "Well-cut cloth tunic, short vest and a neat belt."],
  ["baker", "Baker", "Village", "Cream linen cap, flour-dusted tunic and a short apron."],
  ["noble", "Noble", "Village", "Rich muted wool, decorative collar and restrained metal fastenings."],
] as const;

export const EQUIPMENT_SLOTS = [
  ["headwear", "Headwear", "Only the hat, hood or helmet; exclude hair, face, neck and other garments."],
  ["torso", "Torso clothing / armor", "Only the main tunic, robe or torso armor; exclude headwear, cloak, apron and belt."],
  ["cloak", "Cloak / mantle", "Only the cloak or fur mantle; exclude headwear, torso clothing, apron and belt."],
  ["apron", "Apron / outer vest", "Only the apron or outer vest; exclude the underlying tunic, cloak, headwear and belt."],
  ["belt", "Belt / pouches", "Only the belt and its attached pouches; exclude all other garments."],
] as const;
export const EQUIPMENT_SHEET_FORMAT = "960x1440";
export function creatureSheetLayout(design: CreatureDesign, width: number, height: number) {
  const directions = ["north", "east", "south"] as const;
  const complete = design.asset === "equipment" && design.equipment === "all";
  const rows = complete ? EQUIPMENT_SLOTS.map(([equipment]) => equipment) : [design.equipment];
  return {
    directions,
    ...(complete ? { columns: 3, rows: rows.length, equipment_rows: rows } : {}),
    cells: rows.flatMap((equipment, row) => directions.map((direction, column) => ({ direction,
      ...(complete ? { equipment } : {}),
      x: column * width / 3, y: row * height / rows.length, width: width / 3, height: height / rows.length,
    }))),
    anchor_convention: complete
      ? "Fit the same source body template uniformly inside every cell, with shared scale, center and baseline; only the row's garment is visible. Artwork alignment requires visual verification."
      : "Shared body center and baseline in each equal cell; artwork alignment requires visual verification.",
  };
}
export const CREATURE_FORMATS = ["768x512", "1536x1024"] as const;
export const CREATURE_CHOICE_CONTROLS = [
  { key: "eye_treatment", label: "Eye treatment", default: 0,
    options: ["Current / inherit", "Solid dark shapes", "Outlined with pupils", "Hollow sockets", "Pale, no glow", "Contained glow"] as const },
] as const;
export function isCreatureChoice(key: string): key is (typeof CREATURE_CHOICE_CONTROLS)[number]["key"] {
  return CREATURE_CHOICE_CONTROLS.some((choice) => choice.key === key);
}
export const CREATURE_CONTROLS = [
  ["silhouette", "Silhouette simplicity", 65, "Layered shapes → fewer, bolder body masses"],
  ["head_size", "Head size", 35, "Smaller head → larger head; body height stays fixed"],
  ["body_height", "Body height", 35, "Shorter body → taller body; head size stays fixed"],
  ["face", "Face detail", 35, "Simple facial marks → clearer brows, muzzle and expression"],
  ["expression_intensity", "Expression intensity", 35, "Softer expression → more defined, stern expression"],
  ["facial_angularity", "Facial angularity", 30, "Rounded planes → sharper, more angular facial planes"],
  ["eye_treatment", "Eye treatment", 0, "Current / inherit → solid dark, outlined, hollow, pale or softly luminous eyes"],
  ["svg_style", "SVG drawing style", 35, "More organic contours, selective marks and smaller color areas → cleaner contours, quieter marks and broader flat matte areas; fine controls remain independent"],
  ["outlines", "Outline emphasis", 60, "Lighter ink → stronger outer contour"],
  ["shading", "Shading depth", 40, "Flat fills → deeper matte cel shading"],
  ["saturation", "Palette saturation", 30, "Muted color → richer earthy color"],
  ["texture", "Surface texture", 20, "Quiet surfaces → selective fur, scale and cloth marks"],
  ["covering_structure", "Natural covering structure", 35, "Broad hair, fur, feather and leaf masses → clearer layered groups"],
  ["natural_markings", "Natural markings", 20, "Sparse pattern → clearer natural spots and mottling"],
  ["creature_wear", "Material wear", 20, "Intact materials → selective frays, chips and weathering"],
  ["layering", "Clothing layers", 40, "Plain outfit → more distinct existing garment layers; clothed pawns and monsters"],
  ["ornament", "Ornament", 25, "Plain surfaces → restrained trim and fastenings"],
  ...CREATURE_PARAMETER_CONTROLS,
  ...CREATURE_FEATURE_CONTROLS,
] as const;
export const CREATURE_WEIGHTS: Weights = Object.fromEntries(CREATURE_CONTROLS.map(([key,, value]) => [key, value]));
export const isCreature = (scene?: Pick<Scene, "module">) => scene?.module === "creatures";
export function normalizeCreatureWeights(values: Weights = {}): Weights {
  const legacyRatio = values.head_body_ratio;
  const legacyWaist = Number.isFinite(values.waist) ? Math.max(0, Math.round(values.waist)) : undefined;
  const normalized: Weights = Object.fromEntries(CREATURE_CONTROLS.map(([key,, value]) => {
    if (isCreatureFeature(key)) {
      const raw = key === "waist_position" && values[key] === undefined
        ? (legacyWaist && legacyWaist > 0 ? 50 : legacyWaist ?? values[key])
        : values[key];
      return [key, normalizeCreatureFeatureValue(key, raw)];
    }
    if (key === "head_size" || key === "body_height") {
      const raw = values[key] !== undefined ? values[key]
        : Number.isFinite(legacyRatio) ? (key === "head_size" ? legacyRatio : 70 - legacyRatio!)
        : value;
      return [key, Number.isFinite(raw) ? Math.max(0, Math.min(100, Number(raw.toFixed(6)))) : value];
    }
    if (isCreatureChoice(key)) return [key, Number.isFinite(values[key])
      ? Math.max(0, Math.min(CREATURE_CHOICE_CONTROLS.find((choice) => choice.key === key)!.options.length - 1, Math.round(values[key])))
      : value];
    return [key, Number.isFinite(values[key]) ? Number(values[key].toFixed(6)) || 0 : value];
  }));
  if (Number.isFinite(values._legacy_waist_definition) && values._legacy_waist_definition! >= 0) {
    normalized._legacy_waist_definition = values._legacy_waist_definition;
  } else if (legacyWaist !== undefined && values.waist_position === undefined) {
    normalized._legacy_waist_definition = legacyWaist;
  }
  return normalized;
}
export const CREATURE_RULES = `CREATURE DRAWING RULES — LOCKED
Draw exactly ONE adult creature identity in THREE views: NORTH (back, facing away), EAST (right-facing profile), SOUTH (front, facing viewer), from left to right. Outfitted creatures and base bodies use one horizontal row with equal cells. COMPLETE CLOTHING SHEET EXCEPTION: equipment="all" uses exactly one PNG with three direction columns and five equal category rows, top to bottom: headwear, torso clothing/armor, cloak/mantle, apron/outer vest, belt/pouches. Isolate each category in its own row with no body; absent categories stay transparent. This asset layout overrides single-row instructions in source briefs or guides. Never copy the multiple subjects or the front-first order from the reference collage. All views must use the SAME source identity, gender, colors, proportions and scale.
Use the shared creature guide and master character sheet as the base drawing language: clean dark contours, earthy colors, selective interior lines, modest matte cel shading and compact readable forms. Use restrained, readable adult expressions, gently defined facial planes, clear broad groupings for existing hair and natural coverings, restrained species-appropriate natural markings, and selective wear suited to the existing materials. Eye treatment is inherited from the species and creature guide unless explicitly selected. Named creature controls may adjust only their specific drawing property; all fixed body, view, identity and output rules remain in force. By default, NO arms, hands, fingers, legs, feet or paws on ANY creature, including wild animals, birds and monsters. The explicit Hands presence control is the sole exception: a positive value permits small detached hands on humanoid pawns or humanoid monsters only, without arms or forearms. No legs, feet or paws at any setting. Do not imply hidden limbs with sleeves, boots, gloves or dangling cuffs. Wild species remain recognizable through their selected head features, horns, body mass, mane, shell, scales and folded wing masses within the body outline. Feature presence controls take precedence over incidental nose, mouth, brow, ear or tooth descriptions in species briefs. No weapons, shields, ammunition or quivers.
Show the full creature with even transparent margins, except equipment assets show garments only with no creature, body, head, hair, face, skin or mannequin. No scenery, ground, cast shadow, props, UI, labels, text, cell borders or visible guides. Transparent background. North is a real back view, not a mirrored front; east is a true right-facing profile. Keep selected Head size, Body height and any visible Waist position consistent across direction cells. Head size and Body height are independent: changing Body height holds head size fixed, and changing Head size holds body height fixed. Keep the lower body anchor fixed; when the body grows taller, extend it upward and carry a positive Waist position at the same relative height. Allow head position and the overall silhouette height to shift as required by the selected values. Keep all views within their cells with even transparent margins, and retain species identity and compact adult form. Adult male and female variants use subtle face and body-shape cues, never sexualized anatomy. A base body is a smooth sexless doll form: no genitals, nipples, breasts, anatomical nudity or underwear details.
Keep the fixed anatomy, identity, view, alignment and transparent-output rules above style preferences. References are visual evidence only. Equipment follows the same creature's body proportions and anchors; garments never introduce limbs.`;

function choose<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.max(0, Math.floor(random() * items.length)))];
}
export function resolveCreature(input: CreatureInput, random = Math.random, catalog?: {
  roster: readonly (readonly [string, string, string])[];
  professions: readonly (readonly [string, string, string, string])[];
}): CreatureDesign {
  const kind = input.kind || choose(["pawn", "wild", "monster"] as const, random);
  if (!["pawn", "wild", "monster"].includes(kind)) throw Error("Choose a pawn, wild creature or monster.");
  const roster = catalog?.roster || creatureRoster(kind);
  const species = input.species || choose(roster, random)[0];
  if (!roster.some(([key]) => key === species)) throw Error("Choose a species from the selected creature family.");
  const gender = input.gender || choose(["male", "female"] as const, random);
  if (!["male", "female"].includes(gender)) throw Error("Choose male or female.");
  const professions = catalog?.professions || PROFESSIONS;
  const profession = kind === "pawn" ? input.profession || choose(professions, random)[0] : "";
  if (input.profession && kind !== "pawn") throw Error("Only humanoid pawns use professions; monsters keep their archetype's clothing and natural features.");
  if (profession && !professions.some(([key]) => key === profession)) throw Error("Choose a listed profession.");
  return { kind, species, gender, profession, age: "adult", asset: "outfitted" };
}
export function creatureName(design: CreatureDesign) {
  return design.identity?.name || creatureRoster(design.kind).find(([key]) => key === design.species)?.[1] || design.species;
}
export function creatureBrief(design: CreatureDesign) {
  const species = design.identity ? [design.species, design.identity.name, design.identity.description] : creatureRoster(design.kind).find(([key]) => key === design.species);
  const profession = design.identity && design.profession ? [design.profession, design.identity.profession_name, "Custom", design.identity.profession_description] : PROFESSIONS.find(([key]) => key === design.profession);
  const outfit = design.kind === "monster"
    ? " Monster archetype: retain its described clothing and natural features, with any explicit design notes. No pawn profession or unrequested garments. Simplify small ornaments into readable shapes; use the shared creature drawing style."
    : profession ? ` Profession: ${profession[1]}. ${profession[3]}` : " Unclothed wild creature with natural species features.";
  return `One adult ${design.gender} ${species?.[1] || design.species}. ${species?.[2] || ""}${outfit} Identity remains fixed through refinement. Three views: north, east, south. No arms, legs or weapons; detached hands require a positive Hands control.`;
}
