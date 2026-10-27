import { RANDOM_SCENE_SETTINGS } from "./art";
import { CREATURE_FORMATS, MONSTERS, PAWN_RACES, PROFESSIONS, WILD_CREATURES, resolveCreature, type CreatureDesign, type CreatureInput, type CreatureKind } from "./creatures";
import type { Library } from "./types";

export interface RandomOption {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  weight: number;
  inspiration?: string;
}
export const CREATURE_POOL_KEYS = ["families", "genders", "pawn", "wild", "monster", "professions"] as const;
export type CreaturePoolKey = typeof CREATURE_POOL_KEYS[number];
export interface RandomOptions {
  version: 1;
  scenes: { options: RandomOption[]; selection: "balanced" | "weighted"; aspect: string; notes: string };
  creatures: Record<CreaturePoolKey, RandomOption[]> & { aspect: string; notes: string };
}
const option = (id: string, name: string, description = ""): RandomOption => ({ id, name, description, enabled: true, weight: 1 });
export function defaultRandomOptions(): RandomOptions {
  return {
    version: 1,
    scenes: { selection: "balanced", aspect: "1536x1024", notes: "", options: RANDOM_SCENE_SETTINGS.map((setting, index) => {
      return { ...option(`scene-${index}`, setting.biome, setting.brief), ...(setting.inspiration ? { inspiration: setting.inspiration } : {}) };
    }) },
    creatures: {
      aspect: CREATURE_FORMATS[0], notes: "",
      families: [option("pawn", "Humanoid pawn"), option("wild", "Wild creature"), option("monster", "Monster")],
      genders: [option("male", "Male"), option("female", "Female")],
      pawn: PAWN_RACES.map(([id, name, description]) => option(id, name, description)),
      wild: WILD_CREATURES.map(([id, name, description]) => option(id, name, description)),
      monster: MONSTERS.map(([id, name, description]) => option(id, name, description)),
      professions: PROFESSIONS.map(([id, name, , description]) => option(id, name, description)),
    },
  };
}
export const SCENE_FORMATS = ["1536x1024", "1024x1024", "1024x1536"] as const;
function text(value: unknown, label: string, max: number, required = false) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw Error(`${label} ${required ? "is required and" : ""} must be at most ${max} characters.`);
  return value.trim();
}
function pool(value: unknown, label: string, fixedIds?: readonly string[]): RandomOption[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 300) throw Error(`${label}: keep between 1 and 300 options.`);
  const ids = new Set<string>(), names = new Set<string>();
  const result = value.map((row) => {
    if (!row || typeof row !== "object") throw Error(`Invalid ${label} option.`);
    const id = text(row.id, "Option ID", 100, true), name = text(row.name, `${label} name`, 120, true);
    if (!/^[a-zA-Z0-9_-]+$/.test(id) || ids.has(id) || names.has(name.toLowerCase())) throw Error(`${label}: use unique option names and IDs.`);
    if (fixedIds && !fixedIds.includes(id)) throw Error(`${label}: unsupported option.`);
    if (typeof row.enabled !== "boolean" || !Number.isInteger(row.weight) || row.weight < 1 || row.weight > 100) throw Error(`${label}: frequency must be a whole number from 1 to 100.`);
    ids.add(id); names.add(name.toLowerCase());
    return { id, name, description: text(row.description, `${label} description`, 4000), enabled: row.enabled, weight: row.weight,
      ...(row.inspiration !== undefined ? { inspiration: text(row.inspiration, "Inspiration", 120) } : {}) };
  });
  if (fixedIds && fixedIds.some((id) => !ids.has(id))) throw Error(`${label}: keep all built-in choices; disable unwanted choices instead.`);
  return result;
}
export function validateRandomOptions(value: unknown): RandomOptions {
  const input = value as RandomOptions;
  if (!input || input.version !== 1 || !input.scenes || !input.creatures) throw Error("Invalid randomizer options.");
  const scenes = input.scenes, creatures = input.creatures;
  if (!["balanced", "weighted"].includes(scenes.selection) || !(SCENE_FORMATS as readonly string[]).includes(scenes.aspect) || !(CREATURE_FORMATS as readonly string[]).includes(creatures.aspect)) throw Error("Choose a supported randomizer format and selection mode.");
  const result: RandomOptions = {
    version: 1,
    scenes: { options: pool(scenes.options, "Scene settings"), selection: scenes.selection, aspect: scenes.aspect, notes: text(scenes.notes, "Scene notes", 4000) },
    creatures: { aspect: creatures.aspect, notes: text(creatures.notes, "Creature notes", 4000),
      ...Object.fromEntries(CREATURE_POOL_KEYS.map((key) => [key, pool(creatures[key], key, key === "families" ? ["pawn", "wild", "monster"] : key === "genders" ? ["male", "female"] : undefined)])) } as RandomOptions["creatures"],
  };
  for (const [label, rows] of [["Scene settings", result.scenes.options], ["Creature families", result.creatures.families], ["Genders", result.creatures.genders]] as const)
    if (!rows.some((row) => row.enabled)) throw Error(`Enable at least one option in ${label}.`);
  for (const family of result.creatures.families.filter((row) => row.enabled)) {
    if (!result.creatures[family.id as CreatureKind].some((row) => row.enabled)) throw Error(`Enable at least one ${family.name} option, or disable that family.`);
    if (family.id === "pawn" && !result.creatures.professions.some((row) => row.enabled)) throw Error("Enable at least one profession, or disable humanoid pawns.");
  }
  return result;
}
export function loadRandomOptions(value: unknown): RandomOptions {
  if (value === undefined) return defaultRandomOptions();
  return validateRandomOptions(value);
}
export function pickOption(rows: readonly RandomOption[], random = Math.random, scale: (row: RandomOption) => number = () => 1): RandomOption {
  const enabled = rows.filter((row) => row.enabled);
  if (!enabled.length) throw Error("Enable at least one option before rolling.");
  const weights = enabled.map((row) => row.weight * scale(row));
  let remaining = Math.max(0, Math.min(1, random())) * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < enabled.length; i++) {
    remaining -= weights[i];
    if (remaining < 0) return enabled[i];
  }
  return enabled[enabled.length - 1];
}
export function pickSceneOption(library: Pick<Library, "scenes" | "revisions">, settings: RandomOptions["scenes"], random = Math.random) {
  const settingsByScene = new Map(library.scenes.map((scene) => {
    const name = scene.biome || (scene.random_scene ? settings.options.find((row) => scene.title.startsWith(`Random scene · ${row.name} ·`))?.name : undefined);
    return [scene.id, scene.random_setting_id || settings.options.find((row) => row.name === name)?.id];
  }));
  const drawings = new Map<string, number>();
  for (const revision of library.revisions) {
    const setting = settingsByScene.get(revision.scene_id);
    if (setting) drawings.set(setting, (drawings.get(setting) || 0) + 1);
  }
  return pickOption(settings.options, random, (row) => settings.selection === "balanced" ? 1 / (1 + (drawings.get(row.id) || 0)) : 1);
}
export function randomSceneBrief(row: RandomOption, notes = "") {
  return [
    `A dark medieval fantasy ${row.name.toLowerCase()} environment from a paused colony simulator.`,
    row.description,
    "Build one coherent playable location. Use the current global environment art guide for drawing style, materials, lighting, camera and grid placement; any named inspiration informs subject matter only. Choose props for clear gameplay interactions, keep separate objects in distinct snapped footprints and connect their usable sides with clear walking routes. Leave quiet open ground and gaps between compact plant groups, including at the image perimeter. Buildings, when present, are single-level roofless cutaways with visible entrances and plain functional furniture. Keep this scene subject fixed through refinements unless the user changes it; apply requested corrections without preserving the targeted defect.",
    notes.trim(),
  ].filter(Boolean).join(" ");
}
export function resolveRandomCreature(input: CreatureInput, settings: RandomOptions["creatures"], random = Math.random): CreatureDesign {
  const kind = input.kind || pickOption(settings.families, random).id as CreatureKind;
  if (!["pawn", "wild", "monster"].includes(kind)) throw Error("Choose a creature family.");
  const roster = settings[kind];
  const species = input.species || pickOption(roster, random).id;
  const gender = input.gender || pickOption(settings.genders, random).id as "male" | "female";
  const profession = kind === "pawn" ? input.profession || pickOption(settings.professions, random).id : input.profession;
  const design = resolveCreature({ ...input, kind, species, gender, profession }, random, {
    roster: roster.map((row) => [row.id, row.name, row.description]),
    professions: settings.professions.map((row) => [row.id, row.name, "Custom", row.description]),
  });
  const speciesOption = roster.find((row) => row.id === design.species)!, professionOption = settings.professions.find((row) => row.id === design.profession);
  return { ...design, identity: { name: speciesOption.name, description: speciesOption.description,
    profession_name: professionOption?.name || "", profession_description: professionOption?.description || "" } };
}
