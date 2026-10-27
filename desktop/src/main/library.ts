import fs from "node:fs";
import { MAX_AUTOMATIC_CORRECTIONS } from "../shared/corrections";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { annotationIdentity, branchAnnotations, includesAnnotation, uniqueAnnotations } from "../shared/annotations";
import { highlightBounds, validHighlightRegions } from "../shared/highlight-grid";
import { WALL_TARGET_ID, WALL_FEATURES, wallConventionText, isWallMode, type WallConvention, type WallMode } from "../shared/wall-target";
import { catalogRules, parsePreferenceReviewV2, type FrozenRuleCatalog } from "./rules";
import { pendingControlRequests } from "./control-outcomes";
import { chooseRandomSceneSetting } from "./random-scenes";
import { defaultRandomOptions, randomSceneBrief, resolveRandomCreature, type RandomOptions } from "../shared/random-options";
import { terrainRect, TERRAIN_SIZE } from "./terrain";
import { validPathSourceSize } from "./paths";
import { PATH_LAYOUT, PATH_SHEET_SIZE, PATH_TILE_SIZE, PATH_TILES, PATH_WIDTH } from "../shared/paths";
import { WALL_LAYOUT, WALL_CAP_WIDTH, WALL_TILES, WALL_WIDTH } from "../shared/walls";
import { CREATURE_FORMATS, CREATURE_RULES, EQUIPMENT_SHEET_FORMAT, MONSTER_CONCEPT_SAMPLES, creatureBrief, creatureName, creatureSheetLayout, isCreature, normalizeCreatureWeights, resolveCreature, PROFESSIONS, EQUIPMENT_SLOTS, type CreatureInput } from "../shared/creatures";
import { creatureFeatureValues, withGlobalCreatureFeatures } from "../shared/creature-features";
import type {
  Annotation,
  ControlRequest,
  ControlChoice,
  ControlIntentV1,
  Draft,
  Feedback,
  FrozenPayloadReference,
  Guide,
  Job,
  Library,
  Reference,
  Revision,
  Scene,
  StyleSession,
  Weights,
  PixelRect,
  NormalizedBounds,
  StyleAnchorTopic,
  CreatureRepairContractV1,
} from "../shared/types";
import { MAX_STYLE_ANCHORS, STYLE_ANCHOR_TOPICS } from "../shared/style-anchors";
import { SCENE_SAMPLES, SCENE_SAMPLE_ROLE, validateSceneSampleIds } from "../shared/scene-samples";
import { environmentReferenceDirection } from "../shared/reference-policy";
import {
  DEFAULT_WEIGHTS,
  MAIN_MODEL,
  IMAGE_MODEL,
  normalizeWeights,
  SETTINGS,
} from "../shared/art";
export const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
export const id = () => randomUUID().replaceAll("-", "");
export const hash = (value: Buffer | string) =>
  createHash("sha256").update(value).digest("hex");
export const collections = [
  "scenes",
  "revisions",
  "jobs",
  "guides",
  "feedback",
  "references",
  "annotations",
  "refinement_drafts",
  "style_sessions",
  "learn_sessions",
] as const;
type CollectionName = (typeof collections)[number];
const FROZEN_PAYLOAD_MIN_BYTES = 8 * 1024;
const FROZEN_PAYLOAD_FIELDS: Partial<Record<CollectionName, readonly string[]>> = {
  jobs: ["prompt", "prompt_structure", "generation_instructions", "annotation_snapshots", "correction_review", "correction_review_runs", "repaint_plan", "repaint_plan_runs", "provider_response_runs"],
  revisions: ["prompt", "annotation_snapshots"],
  annotations: ["analysis_runs", "guide_rule_reviews"],
  feedback: ["guide_learning_runs", "guide_rule_reviews"],
  style_sessions: ["guide_learning_runs", "guide_rule_reviews"],
  learn_sessions: ["messages", "requests", "guide_text", "instruction_proposals"],
};
type PayloadState = {
  ref: FrozenPayloadReference;
  collection: CollectionName;
  recordId: string;
  field: string;
  loaded: boolean;
  value?: unknown;
};
const payloadStates = new WeakMap<object, Map<string, PayloadState>>();

function safeRecordSegment(id: string) {
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return id;
  const readable = id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "record";
  return `${readable}-${hash(id).slice(0, 12)}`;
}
function recordDirectory(collection: CollectionName, record: Record<string, unknown>) {
  const id = String(record.id || "");
  if (!id) throw Error("A frozen payload owner has no record ID.");
  const segment = safeRecordSegment(id);
  if (collection === "revisions") {
    const sceneId = String(record.scene_id || "");
    if (!sceneId) throw Error("A frozen image version has no scene ID.");
    return path.join("scenes", safeRecordSegment(sceneId), "versions", segment);
  }
  const folders: Partial<Record<CollectionName, string>> = {
    jobs: "jobs", annotations: "annotations", feedback: "feedback",
    style_sessions: "style-sessions", learn_sessions: "learning",
  };
  const folder = folders[collection];
  if (!folder) throw Error(`Frozen payloads are not supported for ${collection}.`);
  return path.join(folder, segment);
}
function recordPayloadDirectory(collection: CollectionName, record: Record<string, unknown>) {
  return path.join(recordDirectory(collection, record), "payloads");
}
function relativePayloadPath(collection: CollectionName, record: Record<string, unknown>, field: string, digest: string) {
  return path.join(recordPayloadDirectory(collection, record), `${field}-${digest}.json`).replaceAll("\\", "/");
}
function reusableTextPath(collection: CollectionName, record: Record<string, unknown>, field: string) {
  if (field !== "prompt" || !["jobs", "revisions"].includes(collection)) return undefined;
  return path.join(recordDirectory(collection, record), "prompt.txt").replaceAll("\\", "/");
}
function expectedPayloadPath(collection: CollectionName, record: Record<string, unknown>, field: string, ref: FrozenPayloadReference) {
  if (ref.format === "text") {
    const reusable = reusableTextPath(collection, record, field);
    if (!reusable) throw Error(`The saved ${field} payload format is invalid.`);
    return reusable;
  }
  return relativePayloadPath(collection, record, field, ref.sha256);
}
function payloadReference(record: Record<string, unknown>, field: string): FrozenPayloadReference | undefined {
  const refs = record._frozen_payloads;
  if (!refs || typeof refs !== "object" || Array.isArray(refs)) return undefined;
  const ref = (refs as Record<string, unknown>)[field];
  if (!ref || typeof ref !== "object" || Array.isArray(ref)) return undefined;
  const value = ref as Partial<FrozenPayloadReference>;
  return value.version === 1 && (value.format === "json" || value.format === "text") && typeof value.path === "string" &&
    /^[a-f0-9]{64}$/.test(value.sha256 || "") && Number.isSafeInteger(value.bytes) &&
    (value.bytes || 0) >= 0 && (value.bytes || 0) <= 128 * 1024 * 1024
    ? value as FrozenPayloadReference : undefined;
}
function pathInside(root: string, candidate: string) {
  const relative = path.relative(root, candidate);
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
function safePayloadFile(root: string, collection: CollectionName, record: Record<string, unknown>, field: string, ref: FrozenPayloadReference) {
  const expected = expectedPayloadPath(collection, record, field, ref);
  if (ref.path.replaceAll("\\", "/") !== expected)
    throw Error(`The saved ${field} payload path is invalid. Restore the library backup before retrying.`);
  const absoluteRoot = path.resolve(root), target = path.resolve(absoluteRoot, ref.path);
  if (!pathInside(absoluteRoot, target))
    throw Error(`The saved ${field} payload points outside the selected library.`);
  let current = absoluteRoot;
  for (const segment of ref.path.split(/[\\/]/)) {
    current = path.join(current, segment);
    if (!fs.existsSync(current)) throw Error(`The saved ${field} payload is missing. Restore the library backup before retrying.`);
    if (fs.lstatSync(current).isSymbolicLink()) throw Error(`The saved ${field} payload uses an unsafe linked path. Restore the library backup before retrying.`);
  }
  return target;
}
function readPayload(root: string, collection: CollectionName, record: Record<string, unknown>, field: string, ref: FrozenPayloadReference) {
  const file = safePayloadFile(root, collection, record, field, ref);
  let bytes: Buffer;
  try { bytes = fs.readFileSync(file); }
  catch { throw Error(`The saved ${field} payload cannot be read. Restore the library backup before retrying.`); }
  if (bytes.length !== ref.bytes || hash(bytes) !== ref.sha256)
    throw Error(`The saved ${field} payload failed its integrity check. Restore the library backup before retrying.`);
  if (ref.format === "text") return bytes.toString("utf8");
  try { return JSON.parse(bytes.toString("utf8")) as unknown; }
  catch { throw Error(`The saved ${field} payload is not valid JSON. Restore the library backup before retrying.`); }
}
function verifyPayloadFiles(root: string, data: Library) {
  for (const collection of collections) for (const record of data[collection] as Record<string, unknown>[]) {
    const refs = record._frozen_payloads;
    if (!refs || typeof refs !== "object" || Array.isArray(refs)) continue;
    for (const [field, rawRef] of Object.entries(refs)) {
      if (!(FROZEN_PAYLOAD_FIELDS[collection] || []).includes(field))
        throw Error(`The library contains an unsupported frozen payload field (${field}).`);
      const ref = payloadReference(record, field);
      if (!ref) throw Error(`The saved ${field} payload reference is damaged.`);
      const value = readPayload(root, collection, record, field, ref);
      if (collection === "learn_sessions" && ["messages", "requests"].includes(field) && !Array.isArray(value))
        throw Error(`The saved ${field} payload must contain an array.`);
    }
  }
}
function installPayloadLoaders(root: string, data: Library) {
  for (const collection of collections) for (const record of data[collection] as Record<string, unknown>[]) {
    const refs = record._frozen_payloads;
    if (!refs || typeof refs !== "object" || Array.isArray(refs)) continue;
    const states = payloadStates.get(record) || new Map<string, PayloadState>();
    for (const [field, ref] of Object.entries(refs as Record<string, FrozenPayloadReference>)) {
      if (!(FROZEN_PAYLOAD_FIELDS[collection] || []).includes(field)) continue;
      const cachedState = states.get(field);
      const currentDescriptor = Object.getOwnPropertyDescriptor(record, field);
      if (cachedState && currentDescriptor?.get) {
        cachedState.ref = ref;
        states.set(field, cachedState);
        continue;
      }
      const existing = Object.getOwnPropertyDescriptor(record, field);
      const hasCachedValue = !!existing && Object.prototype.hasOwnProperty.call(existing, "value");
      const state: PayloadState = { ref, collection, recordId: String(record.id), field,
        loaded: hasCachedValue, ...(hasCachedValue ? { value: existing!.value } : {}) };
      states.set(field, state);
      Object.defineProperty(record, field, {
        enumerable: true,
        configurable: true,
        get() {
          if (!state.loaded) {
            state.value = readPayload(root, collection, record, field, state.ref);
            state.loaded = true;
          }
          return state.value;
        },
        set(value: unknown) { state.value = value; state.loaded = true; },
      });
    }
    if (states.size) payloadStates.set(record, states);
  }
}
export function loadFrozenPayload<T = unknown>(record: Record<string, unknown>, field: string): T {
  return record[field] as T;
}
function hasStringPayloadOrInlineValue(record: Record<string, unknown>, field: string) {
  if (payloadReference(record, field)) return true;
  const descriptor = Object.getOwnPropertyDescriptor(record, field);
  return !!descriptor && (typeof descriptor.get === "function" || typeof descriptor.value === "string");
}
function hasArrayPayloadOrInlineValue(record: Record<string, unknown>, field: string) {
  if (Object.getOwnPropertyDescriptor(record, field)) return Array.isArray(record[field]);
  const ref = payloadReference(record, field);
  return ref?.format === "json";
}
export interface ImageCodec {
  inspect(bytes: Buffer): { width: number; height: number; thumbnail: Buffer };
  crop?(bytes: Buffer, rect: PixelRect): Buffer;
  mask?(width: number, height: number, regions: PixelRect[]): Buffer;
  clearRegions?(bytes: Buffer, regions: PixelRect[]): Buffer;
  measureMaskDrift?(parent: Buffer, result: Buffer, mask: Buffer, width: number, height: number): {
    target_pixels: number; exterior_pixels: number; exterior_changed_pixels: number; exterior_changed_percent: number;
    boundary_pixels: number; boundary_changed_pixels: number; boundary_changed_percent: number;
  };
  resize?(bytes: Buffer, width: number, height: number): Buffer;
  terrain?(bytes: Buffer): Buffer;
  paths?(bytes: Buffer): Buffer;
  pathTemplate?(): Buffer;
  walls?(bytes: Buffer): Buffer;
  wallTemplate?(): Buffer;
}
export function pngHeader(bytes: Buffer) {
  if (
    bytes.length < 24 ||
    bytes.length > 128 * 1024 * 1024 ||
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw Error("Choose a valid PNG image, no larger than 128 MB.");
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  if (
    !width ||
    !height ||
    width > 16384 ||
    height > 16384 ||
    width * height > 64_000_000
  )
    throw Error("This image is too large to open safely.");
  return { width, height };
}
export function migrate(value: unknown): Library {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("The library metadata is invalid.");
  const data = structuredClone(value) as Library;
  if (![1, 2, 3, 4, 5].includes(data.schema_version))
    throw Error("This library uses an unsupported version.");
  for (const key of collections) {
    if (
      data[key] === undefined &&
      ((data.schema_version < 2 &&
        ["annotations", "refinement_drafts"].includes(key)) ||
        (data.schema_version < 3 && key === "style_sessions") ||
        (data.schema_version < 4 && key === "learn_sessions"))
    )
      data[key] = [];
    if (!Array.isArray(data[key]))
      throw Error(`The library is missing its ${key} records.`);
    const seen = new Set<string>();
    for (const record of data[key]) {
      if (
        !record ||
        typeof record !== "object" ||
        typeof record.id !== "string" ||
        !record.id ||
        seen.has(record.id) ||
        typeof record.created_at !== "string"
      )
        throw Error(`The ${key} records are damaged.`);
      seen.add(record.id);
      const refs = (record as Record<string, unknown>)._frozen_payloads;
      if (refs !== undefined) {
        if (data.schema_version < 5) throw Error("Frozen payload references require library schema version 5.");
        if (!refs || typeof refs !== "object" || Array.isArray(refs))
          throw Error(`The ${key} frozen payload index is damaged.`);
        for (const field of Object.keys(refs)) {
          const ref = payloadReference(record as Record<string, unknown>, field);
          if (!(FROZEN_PAYLOAD_FIELDS[key] || []).includes(field) || !ref ||
            ref.path.replaceAll("\\", "/") !== expectedPayloadPath(key, record as Record<string, unknown>, field, ref))
            throw Error(`The ${key} frozen payload reference is damaged.`);
        }
      }
    }
  }
  data.schema_version = Math.max(data.schema_version, 4);
  validate(data);
  return data;
}
function validate(data: Library) {
  if (data.frozen_payload_storage_version !== undefined && data.frozen_payload_storage_version !== 1)
    throw Error("This library uses an unsupported frozen-payload storage version.");
  if (data.frozen_payload_storage_version === 1 && data.schema_version < 5)
    throw Error("Frozen payload storage requires library schema version 5.");
  const scenes = new Map(data.scenes.map((x) => [x.id, x]));
  const revisions = new Map(data.revisions.map((x) => [x.id, x]));
  const jobs = new Map(data.jobs.map((x) => [x.id, x]));
  const sessions = new Map(data.style_sessions.map((x) => [x.id, x]));
  for (const scene of data.scenes) {
    if (scene.module !== undefined && !["scenes", "creatures"].includes(scene.module)) throw Error("Unknown studio module in a saved record.");
    if (scene.terrain) {
      if (isCreature(scene) || scene.aspect !== "1024x1024" || typeof scene.terrain.description !== "string" ||
        revisions.get(scene.terrain.source_revision_id)?.scene_id !== scene.terrain.source_scene_id ||
        revisions.get(scene.terrain.source_revision_id)?.sha256 !== scene.terrain.source_sha256)
        throw Error("A terrain source is damaged.");
      const source = revisions.get(scene.terrain.source_revision_id)!;
      terrainRect(scene.terrain.points, source.width, source.height);
    }
    if (scene.paths) {
      const source = revisions.get(scene.paths.source_revision_id);
      if (isCreature(scene) || scene.terrain || scene.aspect !== "1024x1024" || scene.paths.layout !== PATH_LAYOUT ||
        typeof scene.paths.description !== "string" || !source || source.scene_id !== scene.paths.source_scene_id ||
        source.sha256 !== scene.paths.source_sha256) throw Error("A path source is damaged.");
      terrainRect(scene.paths.points, source.width, source.height, "path");
    }
    if (scene.walls) {
      const source = revisions.get(scene.walls.source_revision_id);
      if (isCreature(scene) || scene.terrain || scene.paths || scene.aspect !== "1024x1024" || scene.walls.layout !== WALL_LAYOUT ||
        typeof scene.walls.description !== "string" || !source || source.scene_id !== scene.walls.source_scene_id ||
        source.sha256 !== scene.walls.source_sha256) throw Error("A wall source is damaged.");
      terrainRect(scene.walls.points, source.width, source.height, "wall");
    }
    if (isCreature(scene)) {
      const design = scene.creature;
      if (!design || design.age !== "adult" || !["outfitted", "body", "equipment"].includes(design.asset)) throw Error("A creature specification is damaged.");
      if (!["pawn", "wild", "monster"].includes(design.kind) || !["male", "female"].includes(design.gender) ||
        typeof design.species !== "string" || !design.species || typeof design.profession !== "string" ||
        (design.kind === "pawn" && !design.profession) || (design.kind === "wild" && design.asset !== "outfitted")) throw Error("A creature identity is damaged.");
      const identity = design.identity;
      if (identity && (!identity.name?.trim() || [identity.name, identity.description, identity.profession_name, identity.profession_description].some((value) => typeof value !== "string" || value.length > 4000))) throw Error("A customized creature identity is damaged.");
      resolveCreature(design, Math.random, identity ? {
        roster: [[design.species, identity.name, identity.description]],
        professions: [[design.profession, identity.profession_name, "Custom", identity.profession_description]],
      } : undefined);
      if (design.asset === "equipment" && design.equipment !== "all" && !EQUIPMENT_SLOTS.some(([key]) => key === design.equipment)) throw Error("A creature equipment slot is damaged.");
    }
    if (
      typeof scene.title !== "string" ||
      typeof scene.brief !== "string" ||
      !Array.isArray(scene.tags) ||
      !scene.tags.every((x) => typeof x === "string") ||
      !validAspect(scene.aspect) ||
      typeof scene.accepted_revision_id !== "string"
    )
      throw Error("A scene record is damaged.");
    if (
      scene.accepted_revision_id &&
      (revisions.get(scene.accepted_revision_id)?.scene_id !== scene.id ||
        revisions.get(scene.accepted_revision_id)?.status !== "accepted")
    )
      throw Error("A scene points to a missing accepted version.");
  }
  for (const revision of data.revisions) {
    if (
      !scenes.has(revision.scene_id) ||
      !jobs.has(revision.job_id) ||
      !["candidate", "accepted", "rejected"].includes(revision.status) ||
      typeof revision.image_path !== "string" ||
      typeof revision.thumbnail_path !== "string" ||
      (!hasStringPayloadOrInlineValue(revision as unknown as Record<string, unknown>, "prompt")) ||
      !revision.targets ||
      !Array.isArray(revision.guide_ids) ||
      !Array.isArray(revision.reference_ids)
    )
      throw Error("An image version record is damaged.");
    const visited = new Set([revision.id]);
    let parentId = revision.parent_id;
    while (parentId) {
      const parent = revisions.get(parentId);
      if (
        !parent ||
        parent.scene_id !== revision.scene_id ||
        visited.has(parentId)
      )
        throw Error("An image version has an invalid parent.");
      visited.add(parentId);
      parentId = parent.parent_id;
    }
  }
  for (const job of data.jobs)
    if (
      !scenes.has(job.scene_id) ||
      (job.parent_id &&
        revisions.get(job.parent_id)?.scene_id !== job.scene_id) ||
      ![
        "queued",
        "generating",
        "generation_failed",
        "awaiting_import",
        "submitted",
        "imported",
        "archived",
      ].includes(job.state) ||
      !Array.isArray(job.references) ||
      (job.result_revision_id &&
        revisions.get(job.result_revision_id)?.job_id !== job.id)
    )
      throw Error("A request record is damaged.");
  for (const guide of data.guides)
    if (
      typeof guide.text !== "string" ||
      !["global", "environment", "scene", "creature"].includes(guide.scope) ||
      (guide.scope === "scene" && !scenes.has(guide.scene_id))
    )
      throw Error("An art guide record is damaged.");
  for (const ref of data.references)
    if (
      typeof ref.image_path !== "string" ||
      typeof ref.role !== "string" ||
      (ref.scene_id && !scenes.has(ref.scene_id))
    )
      throw Error("A reference record is damaged.");
  for (const item of [
    ...data.feedback,
    ...data.annotations,
    ...data.refinement_drafts,
  ])
    if (
      !scenes.has(item.scene_id) ||
      revisions.get(item.revision_id)?.scene_id !== item.scene_id
    )
      throw Error("A feedback or draft record points to a missing image.");
  for (const session of data.style_sessions)
    if (
      !scenes.has(session.scene_id) ||
      !Array.isArray(session.feedback) ||
      !Array.isArray(session.revision_ids) ||
      session.revision_ids.some(
        (x) => revisions.get(x)?.scene_id !== session.scene_id,
      ) ||
      (session.current_revision_id &&
        !session.revision_ids.includes(session.current_revision_id))
    )
      throw Error("A practice session is damaged.");
  for (const revision of data.revisions)
    if (
      revision.style_session_id &&
      sessions.get(revision.style_session_id)?.scene_id !== revision.scene_id
    )
      throw Error("A practice image has a missing session.");
  for (const session of data.learn_sessions)
    if (
      !hasArrayPayloadOrInlineValue(session as unknown as Record<string, unknown>, "messages") ||
      typeof session.reference_path !== "string" ||
      !hasArrayPayloadOrInlineValue(session as unknown as Record<string, unknown>, "requests")
    )
      throw Error("A reference-learning session is damaged.");
}
export function validAspect(value: string) {
  const match = /^(\d+)x(\d+)$/.exec(value ?? "");
  return !!match && match.slice(1).every((x) => +x >= 64 && +x <= 16384);
}
export function writeNew(file: string, value: Buffer | string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value, { flag: "wx" });
}
const replaceFileWait = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
function replaceFile(temp: string, file: string) {
  const retryDelays = [25, 50, 100, 200, 400];
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(temp, file);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const retryable = process.platform === "win32" && ["EPERM", "EACCES", "EBUSY"].includes(code || "");
      if (!retryable || attempt >= retryDelays.length) {
        if (retryable)
          throw Error(`Windows could not replace ${file} after several attempts. Close any app or sync process that may be using the file, then retry. The target file was not changed.`);
        throw error;
      }
      Atomics.wait(replaceFileWait, 0, 0, retryDelays[attempt]);
    }
  }
}
export function atomicJson(file: string, value: unknown, beforeReplace?: () => void) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${id()}.tmp`;
  try {
    const handle = fs.openSync(temp, "wx");
    try {
      fs.writeFileSync(handle, JSON.stringify(value, null, 2));
      fs.fsyncSync(handle);
    } finally { fs.closeSync(handle); }
    beforeReplace?.();
    replaceFile(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}
function atomicBytes(file: string, value: Buffer, beforeReplace?: () => void) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${id()}.tmp`;
  try {
    const handle = fs.openSync(temp, "wx");
    try { fs.writeFileSync(handle, value); fs.fsyncSync(handle); }
    finally { fs.closeSync(handle); }
    beforeReplace?.();
    replaceFile(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}
export interface LibraryStorageHooks {
  beforePayloadReplace?: (file: string) => void;
  afterPayloadsStaged?: () => void;
  beforeManifestReplace?: () => void;
}
type CompactLibraryResult = {
  data: Library;
  refs: Map<Record<string, unknown>, Record<string, FrozenPayloadReference>>;
  inlineValues: Map<Record<string, unknown>, Map<string, unknown>>;
  cachedValues: Map<Record<string, unknown>, Map<string, unknown>>;
  externalizedBytes: number;
  externalizedCount: number;
};
function createDirectoriesUnderRoot(root: string, relativeDirectory: string) {
  let current = path.resolve(root);
  for (const segment of relativeDirectory.split(/[\\/]/)) {
    if (!segment || segment === "." || segment === "..") throw Error("A frozen payload directory is invalid.");
    current = path.join(current, segment);
    if (fs.existsSync(current)) {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error("A frozen payload directory is unsafe.");
    } else fs.mkdirSync(current);
  }
}
function writePayload(root: string, relative: string, bytes: Buffer, ref: FrozenPayloadReference, hooks?: LibraryStorageHooks) {
  const file = path.resolve(root, relative);
  if (!pathInside(path.resolve(root), file)) throw Error("A frozen payload points outside the selected library.");
  const directory = path.dirname(relative);
  createDirectoriesUnderRoot(root, directory);
  if (fs.existsSync(file)) {
    const stat = fs.lstatSync(file);
    if (stat.isSymbolicLink() || !stat.isFile()) throw Error("An existing frozen payload path is unsafe.");
    const current = fs.readFileSync(file);
    if (current.length !== ref.bytes || hash(current) !== ref.sha256)
      throw Error("An existing frozen payload failed its integrity check. The library was not changed.");
    return;
  }
  const temp = `${file}.${id()}.tmp`;
  try {
    const handle = fs.openSync(temp, "wx");
    try { fs.writeFileSync(handle, bytes); fs.fsyncSync(handle); }
    finally { fs.closeSync(handle); }
    hooks?.beforePayloadReplace?.(file);
    if (fs.existsSync(file)) {
      const current = fs.readFileSync(file);
      if (current.length !== ref.bytes || hash(current) !== ref.sha256)
        throw Error("A competing writer created a different frozen payload.");
      fs.rmSync(temp, { force: true });
    } else replaceFile(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}
function reusableTextReference(root: string, collection: CollectionName, record: Record<string, unknown>, field: string, value: unknown) {
  const relative = reusableTextPath(collection, record, field);
  if (!relative || typeof value !== "string") return undefined;
  const bytes = Buffer.from(value, "utf8");
  const ref: FrozenPayloadReference = { version: 1, format: "text", path: relative, sha256: hash(bytes), bytes: bytes.length };
  const file = path.resolve(root, relative);
  if (!pathInside(path.resolve(root), file) || !fs.existsSync(file)) return undefined;
  try {
    const current = fs.readFileSync(safePayloadFile(root, collection, record, field, ref));
    return current.equals(bytes) ? ref : undefined;
  } catch { return undefined; }
}
function compactLibrary(root: string, data: Library, externalizationEnabled: boolean, hooks?: LibraryStorageHooks): CompactLibraryResult {
  const compact = {} as Library;
  const refs = new Map<Record<string, unknown>, Record<string, FrozenPayloadReference>>();
  const inlineValues = new Map<Record<string, unknown>, Map<string, unknown>>();
  const cachedValues = new Map<Record<string, unknown>, Map<string, unknown>>();
  let externalizedBytes = 0, externalizedCount = 0;
  for (const key of Object.keys(data)) {
    const collection = key as CollectionName;
    if (collections.includes(collection) && Array.isArray(data[collection])) {
      (compact as unknown as Record<string, unknown>)[key] = (data[collection] as unknown as Record<string, unknown>[]).map((record) => {
        const output: Record<string, unknown> = {};
        const currentRefs: Record<string, FrozenPayloadReference> = {};
        const inlined: Map<string, unknown> = new Map();
        const fields = FROZEN_PAYLOAD_FIELDS[collection] || [];
        const states = payloadStates.get(record);
        for (const prop of Object.keys(record)) {
          if (prop === "_frozen_payloads" || fields.includes(prop)) continue;
          output[prop] = structuredClone(record[prop]);
        }
        const oldRefs = record._frozen_payloads && typeof record._frozen_payloads === "object"
          ? record._frozen_payloads as Record<string, FrozenPayloadReference> : {};
        for (const field of fields) {
          const descriptor = Object.getOwnPropertyDescriptor(record, field);
          const state = states?.get(field);
          if (!descriptor && state) continue;
          if (state && !state.loaded) {
            currentRefs[field] = state.ref;
            continue;
          }
          if (!descriptor && oldRefs[field] && !state) {
            currentRefs[field] = oldRefs[field];
            continue;
          }
          const value = state?.loaded ? state.value : descriptor?.value;
          if (value === undefined) continue;
          const bytes = Buffer.from(JSON.stringify(value));
          if (externalizationEnabled && bytes.length >= FROZEN_PAYLOAD_MIN_BYTES) {
            const reusable = reusableTextReference(root, collection, record, field, value);
            const storedBytes = reusable ? Buffer.from(value as string, "utf8") : bytes;
            const digest = hash(storedBytes);
            const ref: FrozenPayloadReference = reusable || {
              version: 1,
              format: "json",
              path: relativePayloadPath(collection, record, field, digest),
              sha256: digest,
              bytes: storedBytes.length,
            };
            if (!reusable) writePayload(root, ref.path, storedBytes, ref, hooks);
            currentRefs[field] = ref;
            const cached = cachedValues.get(record) || new Map<string, unknown>();
            cached.set(field, value);
            cachedValues.set(record, cached);
            externalizedBytes += storedBytes.length;
            externalizedCount++;
          } else {
            const clone = structuredClone(value);
            output[field] = clone;
            inlined.set(field, value);
          }
        }
        if (Object.keys(currentRefs).length) {
          output._frozen_payloads = currentRefs;
          refs.set(record, currentRefs);
        }
        if (inlined.size) inlineValues.set(record, inlined);
        return output;
      }) as never;
    } else (compact as unknown as Record<string, unknown>)[key] = structuredClone((data as unknown as Record<string, unknown>)[key]);
  }
  hooks?.afterPayloadsStaged?.();
  return { data: compact, refs, inlineValues, cachedValues, externalizedBytes, externalizedCount };
}
function cloneLibraryForRollback(data: Library): Library {
  const copy = {} as Library;
  for (const key of Object.keys(data)) {
    const collection = key as CollectionName;
    if (collections.includes(collection) && Array.isArray(data[collection])) {
      (copy as unknown as Record<string, unknown>)[key] = (data[collection] as unknown as Record<string, unknown>[]).map((record) => {
        const out: Record<string, unknown> = {};
        const states = payloadStates.get(record);
        for (const prop of Object.keys(record)) {
          const state = states?.get(prop);
          if (state && !state.loaded) continue;
          const descriptor = Object.getOwnPropertyDescriptor(record, prop);
          const value = state?.loaded ? state.value : descriptor?.value;
          if (value !== undefined) out[prop] = structuredClone(value);
        }
        const refs = record._frozen_payloads;
        if (refs) out._frozen_payloads = structuredClone(refs);
        return out;
      }) as never;
    } else (copy as unknown as Record<string, unknown>)[key] = structuredClone((data as unknown as Record<string, unknown>)[key]);
  }
  return copy;
}
export class LibraryStore {
  data!: Library;
  private fingerprint = "";
  private lockPath: string;
  private storageHooks?: LibraryStorageHooks;
  lastStorageCommit = { externalized_count: 0, externalized_bytes: 0 };
  constructor(
    public root: string,
    private resources: string,
    private codec: ImageCodec,
    storageHooks?: LibraryStorageHooks,
  ) {
    this.root = path.resolve(root);
    this.storageHooks = storageHooks;
    this.lockPath = path.join(this.root, ".electron-library.lock");
    fs.mkdirSync(this.root, { recursive: true });
    if (fs.existsSync(this.lockPath)) {
      let alive = true;
      try {
        const pid = Number(fs.readFileSync(this.lockPath, "utf8"));
        if (!Number.isSafeInteger(pid) || pid < 1) throw Error("Invalid lock");
        process.kill(pid, 0);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ESRCH") alive = false;
      }
      if (alive)
        throw Error("This library is already open in another desktop app.");
      fs.unlinkSync(this.lockPath);
    }
    fs.writeFileSync(this.lockPath, String(process.pid), { flag: "wx" });
    try {
      this.open();
    } catch (error) {
      this.close();
      throw error;
    }
  }
  close() {
    if (
      fs.existsSync(this.lockPath) &&
      fs.readFileSync(this.lockPath, "utf8") === String(process.pid)
    )
      fs.unlinkSync(this.lockPath);
  }
  private open() {
    const manifest = path.join(this.root, "library.json");
    if (fs.existsSync(manifest) || fs.existsSync(manifest + ".bak")) {
      let text = "";
      try {
        text = fs.readFileSync(manifest, "utf8");
        this.data = migrate(JSON.parse(text));
        verifyPayloadFiles(this.root, this.data);
      } catch (error) {
        // Unknown future schemas must never be replaced by an older backup.
        try {
          const parsed = JSON.parse(text);
          if (parsed.schema_version > 5) throw error;
        } catch (problem) {
          if (!(problem instanceof SyntaxError)) throw problem;
        }
        const backup = manifest + ".bak";
        if (!fs.existsSync(backup))
          throw Error(`The library could not be opened and has no recovery backup: ${String((error as Error)?.message || error)}`);
        let recovered: Library;
        try {
          recovered = migrate(JSON.parse(fs.readFileSync(backup, "utf8")));
          verifyPayloadFiles(this.root, recovered);
        } catch (recoveryError) {
          throw Error(`The library and its recovery backup could not be verified. Restore a known-good library copy before retrying. ${String((recoveryError as Error)?.message || recoveryError)}`);
        }
        if (fs.existsSync(manifest))
          fs.copyFileSync(manifest, `${manifest}.damaged-${id()}`);
        atomicJson(manifest, recovered);
        this.data = recovered;
      }
      installPayloadLoaders(this.root, this.data);
      this.fingerprint = hash(fs.readFileSync(manifest));
      if (
        this.data.schema_version !==
        JSON.parse(fs.readFileSync(manifest, "utf8")).schema_version
      )
        this.commit(() => {});
      this.recover();
      // Create new active guide versions; keep historical requests and guide text intact.
      for (const guide of [...this.data.guides]) {
        if (guide.scope === "creature" || guide.scope === "scene" && isCreature(this.scene(guide.scene_id)) ||
          this.guide(guide.scope, guide.scene_id)?.id !== guide.id) continue;
        const text = environmentReferenceDirection(guide.text);
        if (text !== guide.text) this.saveGuide(text, guide.scope, guide.scene_id, {
          reference_scope_policy: "creature-master-only/v1",
          summary: "Removed the legacy character-sheet dependency from scene art direction. Other preferences preserved.",
        });
      }
      for (const guide of this.guides("")) if (!guide.rules)
        this.saveGuide(guide.text, guide.scope, guide.scene_id, { refresh_catalog: true, summary: "Indexed existing preference sources and scope; instruction text preserved." });
      return;
    }
    for (const directory of [
      "scenes",
      "jobs",
      "art",
      "feedback",
      "annotations",
      "style-sessions",
      "learning",
      "references",
    ])
      if (
        fs.existsSync(path.join(this.root, directory)) &&
        fs.readdirSync(path.join(this.root, directory)).length
      )
        throw Error(
          "This folder contains library files but no manifest. Restore library.json before opening it.",
        );
    this.data = {
      schema_version: 5,
      frozen_payload_storage_version: 1,
      created_at: now(),
      seed_complete: true,
      ...Object.fromEntries(collections.map((key) => [key, []])),
    } as unknown as Library;
    const guideText = fs.readFileSync(
      path.join(this.resources, "ART_DIRECTION.md"),
      "utf8",
    );
    this.saveGuide(guideText, "global");
    this.addReference(
      "",
      path.join(this.resources, "references/character-style-sheet.png"),
      "Master style",
    );
  }
  private recover() {
    const interrupted =
      this.data.jobs.some((x) => x.state === "generating") ||
      this.data.annotations.some((x) => x.status === "analyzing" || x.global_guide_learning_status === "updating") ||
      this.data.style_sessions.some((x) =>
        ["generating", "refining", "updating_guide"].includes(x.status),
      ) ||
      this.data.learn_sessions.some((x) => ["thinking", "saving_preferences"].includes(x.status)) ||
      [...this.data.annotations, ...this.data.feedback, ...this.data.style_sessions, ...this.data.learn_sessions].some((owner) =>
        ((owner.guide_rule_reviews || []) as Record<string, unknown>[]).some((review) => review.status === "reviewing")) ||
      this.data.feedback.some((x) => x.guide_learning_status === "updating") ||
      [...this.data.feedback, ...this.data.style_sessions].some((record) =>
        ((record.guide_learning_runs || []) as Record<string, unknown>[]).some((run) => run.status === "reviewing"));
    if (!interrupted) return;
    this.commit((data) => {
      for (const job of data.jobs)
        if (job.state === "generating") {
          job.state = "generation_failed";
          job.saved_result_available = fs.existsSync(path.join(this.root, "jobs", job.id, "generated.png"));
          job.generation_error =
            job.saved_result_available ? "A generated image was saved before the app closed. Recover it without another image request."
              : "The app closed before the request completed. Retry explicitly; the earlier request may have been billed.";
        }
      for (const annotation of data.annotations)
        if (annotation.status === "analyzing") {
          annotation.status = "analysis_failed";
          annotation.analysis_error =
            "The review was interrupted. Your highlight was saved.";
        }
      for (const annotation of data.annotations)
        if (annotation.global_guide_learning_status === "updating") {
          const review = [...((annotation.guide_rule_reviews || []) as Record<string, unknown>[])].reverse().find((item) => item.response_text);
          try {
            const payload = review?.frozen_payload as { catalog?: FrozenRuleCatalog } | undefined;
            const current = this.guide(review?.rule_scope === "creature" ? "creature" : "global");
            const fingerprint = hash(JSON.stringify(current ? { id: current.id, text: current.text, rules: current.rules || [] } : { id: "", text: "", rules: [] }));
            const feedback = { comment: annotation.comment, clarifications: annotation.turns.filter((turn) => turn.role === "user").map((turn) => turn.text) };
            if (review && payload?.catalog && review.base_guide_sha256 === fingerprint &&
              review.source_sha256 === hash(JSON.stringify({ kind: "highlight", sourceId: annotation.id, feedback, proposal: review.proposal }))) {
              const checked = parsePreferenceReviewV2(String(review.response_text), payload.catalog, String(review.proposal), { kind: "highlight", feedback });
              if (["covered", "local"].includes(checked.decision)) {
                Object.assign(review, checked, { status: "completed", recovered_at: now() });
                Object.assign(annotation, { global_rule: "", global_rule_review_decision: checked.decision,
                  global_rule_review_reason: checked.reason, global_guide_learning_status: "completed_no_change", global_guide_learning_error: "" });
                continue;
              }
            }
          } catch { /* An invalid or stale response remains an explicit retry, never a guide change. */ }
          annotation.global_guide_learning_status = "failed";
          annotation.global_guide_learning_error = "The reusable preference check was interrupted. The image correction remains available.";
          for (const review of (annotation.guide_rule_reviews || []) as Record<string, unknown>[])
            if (review.status === "reviewing") Object.assign(review, { status: "failed", error: "The check was interrupted." });
        }
      for (const session of data.style_sessions)
        if (
          ["generating", "refining", "updating_guide"].includes(session.status)
        ) {
          const guide = session.status === "updating_guide";
          session.status = guide ? "guide_update_failed" : "generation_failed";
          session[guide ? "guide_update_error" : "generation_error"] =
            "The request was interrupted. Retry when ready.";
        }
      for (const session of data.learn_sessions)
        if (["thinking", "saving_preferences"].includes(session.status)) {
          session.status = session.status === "saving_preferences" ? "ready" : "failed";
          session.last_error =
            "The request was interrupted. Your conversation and existing guide were saved. Retry explicitly when ready.";
        }
      for (const owner of [...data.annotations, ...data.feedback, ...data.style_sessions, ...data.learn_sessions])
        for (const review of (owner.guide_rule_reviews || []) as Record<string, unknown>[])
          if (review.status === "reviewing") Object.assign(review, { status: "failed", error: "The preference check was interrupted. Retry explicitly when ready." });
      for (const feedback of data.feedback)
        if (feedback.guide_learning_status === "updating") {
          feedback.guide_learning_status = "failed";
          feedback.guide_learning_error = "The guide review was interrupted.";
        }
      for (const record of [...data.feedback, ...data.style_sessions])
        for (const run of (record.guide_learning_runs || []) as Record<string, unknown>[])
          if (run.status === "reviewing") Object.assign(run, {
            status: "failed", error: "The guide review was interrupted.",
          });
    });
  }
  commit<T>(change: (data: Library) => T): T {
    const manifest = path.join(this.root, "library.json");
    if (
      this.fingerprint &&
      (!fs.existsSync(manifest) ||
        hash(fs.readFileSync(manifest)) !== this.fingerprint)
    )
      throw Error(
        "Another application changed this library. Close and reopen this app before continuing.",
      );
    const before = cloneLibraryForRollback(this.data);
    try {
      const result = change(this.data);
      validate(this.data);
      const compact = compactLibrary(this.root, this.data,
        this.data.frozen_payload_storage_version === 1, this.storageHooks);
      if (this.fingerprint && (!fs.existsSync(manifest) || hash(fs.readFileSync(manifest)) !== this.fingerprint))
        throw Error("Another application changed this library while the save was being prepared. Close and reopen this app before continuing.");
      if (fs.existsSync(manifest)) {
        const previous = fs.readFileSync(manifest);
        JSON.parse(previous.toString());
        const backup = manifest + ".bak";
        atomicBytes(backup, previous);
      }
      atomicJson(manifest, compact.data, this.storageHooks?.beforeManifestReplace);
      this.fingerprint = hash(fs.readFileSync(manifest));
      this.lastStorageCommit = { externalized_count: compact.externalizedCount, externalized_bytes: compact.externalizedBytes };
      for (const collection of collections) for (const record of this.data[collection] as Record<string, unknown>[]) {
        const refs = compact.refs.get(record);
        const inline = compact.inlineValues.get(record);
        const states = payloadStates.get(record);
        for (const field of FROZEN_PAYLOAD_FIELDS[collection] || []) {
          if (refs?.[field]) {
            const state = states?.get(field);
            if (state) state.ref = refs[field];
            else {
              const cached = compact.cachedValues.get(record)?.get(field);
              if (cached === undefined) delete record[field];
              else record[field] = cached;
            }
          } else if (inline?.has(field) || states?.has(field)) delete record[field];
          if (inline?.has(field)) record[field] = inline.get(field);
        }
        if (refs) record._frozen_payloads = refs;
        else delete record._frozen_payloads;
      }
      installPayloadLoaders(this.root, this.data);
      return result;
    } catch (error) {
      this.data = before;
      installPayloadLoaders(this.root, this.data);
      throw error;
    }
  }
  migrateFrozenPayloads() {
    if (this.data.frozen_payload_storage_version === 1)
      throw Error("This library already uses frozen-payload storage.");
    const manifest = path.join(this.root, "library.json");
    const preimage = manifest + ".pre-frozen-payload-migration";
    const marker = manifest + ".payload-migration.json";
    if (fs.existsSync(preimage)) throw Error("A frozen-payload migration backup already exists. Keep it intact and choose a new library copy.");
    const original = fs.readFileSync(manifest);
    atomicBytes(preimage, original);
    try {
      this.commit((data) => { data.schema_version = 5; data.frozen_payload_storage_version = 1; });
      atomicJson(marker, { version: 1, before_sha256: hash(original), after_sha256: this.fingerprint,
        created_at: now(), preimage: path.basename(preimage) });
    } catch (error) {
      if (hash(fs.readFileSync(manifest)) === hash(original)) fs.rmSync(preimage, { force: true });
      throw error;
    }
    return {
      manifest_before_bytes: original.length,
      manifest_after_bytes: fs.statSync(manifest).size,
      externalized_count: this.lastStorageCommit.externalized_count,
      externalized_bytes: this.lastStorageCommit.externalized_bytes,
      recovery_copy: path.basename(preimage),
    };
  }
  restoreFrozenPayloadMigration() {
    const manifest = path.join(this.root, "library.json");
    const markerFile = manifest + ".payload-migration.json";
    if (!fs.existsSync(markerFile)) throw Error("This library has no frozen-payload migration recovery record.");
    const marker = JSON.parse(fs.readFileSync(markerFile, "utf8")) as { version?: number; before_sha256?: string; after_sha256?: string; preimage?: string };
    const preimage = path.join(this.root, String(marker.preimage || ""));
    if (marker.version !== 1 || !pathInside(this.root, preimage) || !fs.existsSync(preimage))
      throw Error("The frozen-payload migration recovery copy is missing or damaged.");
    const current = fs.readFileSync(manifest), original = fs.readFileSync(preimage);
    if (hash(current) !== marker.after_sha256 || hash(original) !== marker.before_sha256)
      throw Error("The library changed after migration. Keep the recovery copy and review the newer library before restoring.");
    const recovered = migrate(JSON.parse(original.toString("utf8")));
    verifyPayloadFiles(this.root, recovered);
    atomicBytes(manifest + ".post-frozen-payload-migration", current);
    atomicBytes(manifest, original);
    this.data = recovered;
    installPayloadLoaders(this.root, this.data);
    this.fingerprint = hash(original);
    return { restored_sha256: this.fingerprint, preserved_current: path.basename(manifest + ".post-frozen-payload-migration") };
  }
  find<K extends (typeof collections)[number]>(
    collection: K,
    recordId: string,
  ): Library[K][number] {
    const result = this.data[collection].find((x) => x.id === recordId);
    if (!result)
      throw Error(
        `The selected ${collection.replaceAll("_", " ")} record was not found.`,
      );
    return result as Library[K][number];
  }
  scene(sceneId: string) {
    return this.find("scenes", sceneId);
  }
  revision(revisionId: string) {
    return this.find("revisions", revisionId);
  }
  guide(scope: Guide["scope"] = "global", sceneId = "") {
    return [...this.data.guides]
      .reverse()
      .find(
        (x) =>
          x.scope === scope &&
          (x.scene_id || "") === (scope === "scene" ? sceneId : "") &&
          x.status === "applied",
      );
  }
  guides(sceneId: string) {
    return (sceneId && isCreature(this.scene(sceneId)) ? ["creature", "scene"] as const : ["global", "environment", "scene"] as const)
      .map((scope) => this.guide(scope, sceneId))
      .filter((x): x is Guide => !!x);
  }
  drawingScope(sceneId: string): "global" | "creature" {
    return isCreature(this.scene(sceneId)) ? "creature" : "global";
  }
  normalizeTargets(sceneId: string, targets: Weights) {
    return isCreature(this.scene(sceneId)) ? normalizeCreatureWeights(targets) : normalizeWeights(targets);
  }
  ensureCreatureGuide() {
    if (!this.guide("creature")) this.saveGuide(CREATURE_RULES, "creature");
  }
  promoteCreatureFeatures(sceneId: string, targets: Weights) {
    if (!isCreature(this.scene(sceneId))) throw Error("Choose creature artwork to export feature rules.");
    this.ensureCreatureGuide();
    const values = creatureFeatureValues(targets);
    return this.saveGuide(withGlobalCreatureFeatures(this.guide("creature")!.text, values), "creature", "", {
      source_scene_id: sceneId, creature_feature_defaults: values,
      summary: "Creature features explicitly exported to global Art Direction.",
    });
  }
  saveGuide(
    text: string,
    scope: Guide["scope"],
    sceneId = "",
    source: Record<string, unknown> = {},
  ) {
    if (!text.trim()) throw Error("The art guide cannot be empty.");
    if (!["global", "environment", "scene", "creature"].includes(scope))
      throw Error("Unknown guide scope.");
    if (scope === "scene") this.scene(sceneId);
    else sceneId = "";
    if (scope !== "creature" && !(scope === "scene" && isCreature(this.scene(sceneId))))
      text = environmentReferenceDirection(text);
    const current = this.guide(scope, sceneId);
    if (current?.text === text && !source.restored_from_id && (!source.refresh_catalog || current.rules)) return current;
    const origin = source.source_annotation_id ? { kind: "highlight" as const, id: String(source.source_annotation_id) }
      : source.source_learning_session_id ? { kind: "reference" as const, id: String(source.source_learning_session_id) }
      : source.source_feedback_id || source.source_style_session_id ? { kind: "score" as const, id: String(source.source_feedback_id || source.source_style_session_id) }
      : { kind: current ? "manual" as const : "seed" as const, id: "" };
    const previousRules = current?.rules || (current ? catalogRules(current.text) : []);
    const record: Guide = {
      id: id(),
      created_at: now(),
      text,
      scope,
      scene_id: sceneId,
      status: "applied",
      parent_id: current?.id || "",
      source_feedback_id: "",
      ...source,
      rules: catalogRules(text, previousRules, origin, source.superseded_rules as Record<string, string> | undefined,
        source.rule_scopes as Record<string, string> | undefined),
    };
    const folder = path.join(this.root, "art/versions", record.id);
    writeNew(path.join(folder, "guide.md"), text);
    writeNew(path.join(folder, "guide.json"), JSON.stringify(record, null, 2));
    this.commit((data) => data.guides.push(record));
    return record;
  }
  createScene(input: {
    title: string;
    brief: string;
    tags: string[];
    aspect: string;
    random?: boolean;
    practice?: boolean;
    settingId?: string;
    sceneSampleIds?: string[];
  }, randomOptions = defaultRandomOptions()) {
    const sampleIds = validateSceneSampleIds(input.sceneSampleIds || []);
    if (!validAspect(input.aspect))
      throw Error("Use WIDTHxHEIGHT with each dimension from 64 to 16384.");
    let biome = "";
    if (input.random || input.practice) {
      if (input.practice) {
        const recent = [...this.data.scenes]
          .reverse()
          .filter((x) => x.random_scene || x.style_practice)
          .slice(0, SETTINGS.length - 1)
          .map((x) => x.biome);
        const choices = SETTINGS.filter((x) => !recent.includes(x));
        biome = choices[Math.floor(Math.random() * choices.length)];
      } else {
        const selected = input.settingId ? randomOptions.scenes.options.find((row) => row.id === input.settingId && row.enabled) : undefined;
        if (input.settingId && !selected) throw Error("This scene setting is unavailable. Choose an enabled setting.");
        biome = selected?.name || chooseRandomSceneSetting(this.data, Math.random, randomOptions.scenes);
      }
      input.title = input.practice
        ? `Style practice · ${biome}`
        : `${biome} · ${this.data.scenes.filter((x) => x.random_scene).length + 1}`;
      const selected = (input.practice ? defaultRandomOptions() : randomOptions).scenes.options.find((row) => row.name === biome);
      if (!selected) throw Error("This scene setting is unavailable. Choose an enabled setting.");
      input.brief = randomSceneBrief(selected, input.brief);
      input.tags = [
        input.practice ? "style-practice" : "random-scene",
        biome.toLowerCase().replaceAll(" ", "-"),
        ...(selected.inspiration ? [`inspired-by-${selected.inspiration.toLowerCase().replaceAll("'", "").replaceAll(" ", "-")}`] : []),
      ];
    }
    if (!input.title.trim()) throw Error("Give this scene a name.");
    const scene: Scene = {
      id: id(),
      created_at: now(),
      updated_at: now(),
      title: input.title.trim(),
      brief: input.brief.trim(),
      tags: [...new Set(input.tags.map((x) => x.trim()).filter(Boolean))],
      aspect: input.aspect,
      accepted_revision_id: "",
      random_scene: !!input.random,
      scene_sample_ids: sampleIds,
      ...(input.random ? { random_setting_id: randomOptions.scenes.options.find((row) => row.name === biome)?.id } : {}),
      style_practice: !!input.practice,
      biome,
    };
    this.commit((data) => {
      data.scenes.push(scene);
      if (input.practice)
        data.style_sessions.push({
          id: id(),
          created_at: now(),
          updated_at: now(),
          scene_id: scene.id,
          biome,
          status: "ready",
          base_guide_id: this.guide()?.id || "",
          revision_ids: [],
          feedback: [],
          current_revision_id: "",
          draft_revision_id: "",
          draft_score: 0,
          draft_note: "",
          active_job_id: "",
          generation_error: "",
          guide_revision_id: "",
          guide_update_error: "",
          guide_update_usage: {},
          guide_update_response_id: "",
          guide_update_started_at: "",
          finished_at: "",
        });
    });
    return scene;
  }
  createCreature(input: CreatureInput, randomOptions = defaultRandomOptions()) {
    const design = resolveRandomCreature(input, randomOptions.creatures);
    const aspect = input.aspect || CREATURE_FORMATS[0];
    if (!(CREATURE_FORMATS as readonly string[]).includes(aspect)) throw Error("Choose a supported creature sheet size.");
    this.ensureCreatureGuide();
    const profession = design.identity?.profession_name || PROFESSIONS.find(([key]) => key === design.profession)?.[1];
    const scene: Scene = {
      id: id(), created_at: now(), updated_at: now(), module: "creatures", creature: design,
      title: input.title?.trim() || `${creatureName(design)}${profession ? ` ${profession.toLowerCase()}` : ""} · ${design.gender}`,
      brief: [creatureBrief(design), input.notes?.trim()].filter(Boolean).join("\n"),
      tags: ["creature", design.kind, design.species, design.gender, ...(design.profession ? [design.profession] : [])],
      aspect, accepted_revision_id: "", random_creature: !!input.random,
    };
    this.commit((data) => data.scenes.push(scene));
    return scene;
  }
  deriveCreature(revisionId: string, action: "body" | "equipment" | "opposite") {
    const revision = this.revision(revisionId), source = this.scene(revision.scene_id);
    if (!isCreature(source) || !source.creature) throw Error("Choose a creature version first.");
    if (!["body", "equipment", "opposite"].includes(action)) throw Error("Unknown creature action.");
    if (source.creature.asset === "equipment") throw Error("Choose a body or outfitted creature to create variants.");
    if (action !== "opposite" && source.creature.kind === "wild") throw Error("Base body and clothing extraction are for pawns and monsters.");
    if (action === "equipment" && source.creature.asset !== "outfitted") throw Error("Extract clothing from an outfitted creature.");
    if (hash(this.image(revision.image_path)) !== revision.sha256) throw Error("The source creature image changed outside the library.");
    const design = { ...source.creature, source_scene_id: source.id, source_revision_id: revision.id,
      ...(action === "opposite" ? { gender: source.creature.gender === "male" ? "female" as const : "male" as const }
        : { asset: action, equipment: action === "equipment" ? "all" : undefined }) };
    const suffix = action === "opposite" ? design.gender : action === "body" ? "Base body" : "All clothing";
    const scene: Scene = { ...source, id: id(), created_at: now(), updated_at: now(), creature: design,
      title: `${creatureName(design)} · ${suffix}`, accepted_revision_id: "", random_creature: false,
      aspect: action === "equipment" ? EQUIPMENT_SHEET_FORMAT : source.aspect,
      tags: [...new Set([...source.tags.filter((tag) => !["male", "female", "outfitted", "body", "equipment"].includes(tag)), design.gender, design.asset])],
      brief: `${source.brief}\nDERIVED ASSET: ${suffix}. The structured creature specification overrides the source gender and asset type.`,
    };
    delete scene.electron_initial_draft;
    this.commit((data) => data.scenes.push(scene));
    this.addReference(scene.id, revision.image_path, "Source creature — identity, alignment and clothing");
    return scene;
  }
  sceneSampleReferences(sceneId: string, ids: string[]): Reference[] {
    return validateSceneSampleIds(ids).map((sampleId) => {
      const sample = SCENE_SAMPLES.find((item) => item.id === sampleId)!;
      const imagePath = path.join(this.resources, "references", "scene_samples", sample.file);
      const bytes = this.image(imagePath, 18 * 1024 * 1024);
      const dimensions = pngHeader(bytes);
      if (dimensions.width !== sample.width || dimensions.height !== sample.height)
        throw Error(`Scene sample ${sample.number} has unexpected dimensions. Rebuild the app resources.`);
      return { id: sample.id, sample_id: sample.id, created_at: now(), scene_id: sceneId,
        role: SCENE_SAMPLE_ROLE, title: `${sample.number}. ${sample.title}`, sample_note: sample.note,
        image_path: imagePath, width: sample.width, height: sample.height, sha256: hash(bytes), detail: "high" };
    });
  }
  monsterConceptReferences(sceneId: string): Reference[] {
    const scene = this.scene(sceneId);
    if (scene.creature?.kind !== "monster") return [];
    return MONSTER_CONCEPT_SAMPLES.filter((sample) => sample.species.includes(scene.creature!.species)).map((sample) => ({
      id: sample.file.replace(".png", ""), created_at: now(), scene_id: sceneId,
      role: "Monster concept sample — identity motifs only", title: sample.title,
      image_path: path.join(this.resources, "references", "monsters", sample.file),
    }));
  }
  image(file: string, limit = 128 * 1024 * 1024) {
    if (fs.statSync(file).size > limit)
      throw Error(`The reference is larger than ${limit / 1024 / 1024} MB.`);
    const bytes = fs.readFileSync(file);
    pngHeader(bytes);
    this.codec.inspect(bytes);
    return bytes;
  }
  inspectImage(bytes: Buffer) {
    pngHeader(bytes);
    return this.codec.inspect(bytes);
  }
  resizeImage(bytes: Buffer, width: number, height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1)
      throw Error("The comparison canvas dimensions are invalid.");
    const resized = this.codec.resize?.(bytes, width, height);
    if (!resized) return undefined;
    const size = this.codec.inspect(resized);
    if (size.width !== width || size.height !== height)
      throw Error("The image runtime returned an unexpected comparison size.");
    return resized;
  }
  crop(bytes: Buffer, rect: PixelRect) {
    return this.codec.crop?.(bytes, rect);
  }
  deriveTerrain(revisionId: string, points: import("../shared/types").Point[], guide: Buffer, description: string, regions?: NormalizedBounds[]) {
    return this.deriveSurface("terrain", revisionId, points, guide, description, regions);
  }
  derivePaths(revisionId: string, points: import("../shared/types").Point[], guide: Buffer, description: string, regions?: NormalizedBounds[]) {
    return this.deriveSurface("path", revisionId, points, guide, description, regions);
  }
  deriveWalls(revisionId: string, points: import("../shared/types").Point[], guide: Buffer, description: string, regions?: NormalizedBounds[]) {
    return this.deriveSurface("wall", revisionId, points, guide, description, regions);
  }
  private deriveSurface(kind: "terrain" | "path" | "wall", revisionId: string, points: import("../shared/types").Point[], guide: Buffer, description: string, regions?: NormalizedBounds[]) {
    const revision = this.revision(revisionId), source = this.scene(revision.scene_id);
    if (isCreature(source)) throw Error(`Choose ${kind} from a drawing in Scenes.`);
    if (typeof description !== "string" || description.length > 4000) throw Error(`Keep the ${kind} description within 4000 characters.`);
    const rect = terrainRect(points, revision.width, revision.height, kind);
    if (regions !== undefined && (!validHighlightRegions(regions) || points.length !== 4 ||
      highlightBounds(regions).some((p, i) => Math.abs(p.x - points[i].x) > 1e-9 || Math.abs(p.y - points[i].y) > 1e-9)))
      throw Error("The selected tiles do not match the highlighted region.");
    const bytes = this.image(revision.image_path, 18 * 1024 * 1024);
    if (hash(bytes) !== revision.sha256) throw Error("The source image changed outside the library.");
    pngHeader(guide);
    const locator = this.codec.inspect(guide);
    if (guide.length > 18 * 1024 * 1024 || locator.width !== revision.width || locator.height !== revision.height)
      throw Error(`The ${kind} locator must match the selected image.`);
    const crop = this.crop(bytes, rect);
    if (!crop || (kind === "terrain" ? !this.codec.terrain : kind === "wall" ? !this.codec.walls || !this.codec.wallTemplate : !this.codec.paths || !this.codec.pathTemplate))
      throw Error(`${kind[0].toUpperCase() + kind.slice(1)} extraction is unavailable in this image runtime.`);
    const template = kind === "wall" ? this.codec.wallTemplate!() : kind === "path" ? this.codec.pathTemplate!() : undefined;
    if (template) this.codec.inspect(template);
    const selection = { source_scene_id: source.id, source_revision_id: revision.id, source_sha256: revision.sha256,
      points: structuredClone(points), ...(regions ? { regions: structuredClone(regions) } : {}), crop: rect, description: description.trim() };
    const scene: Scene = {
      id: id(), created_at: now(), updated_at: now(), module: "scenes",
      title: `${source.title} · ${kind === "terrain" ? "Seamless terrain" : kind === "wall" ? "Tiled walls" : "Tiled paths"}`,
      brief: kind === "terrain" ? "A seamless ground material selected from the source drawing, ready to repeat in a 2D game." : `A transparent 4 × 4 ${kind} tilemap sheet with sixteen connected 64 × 64 tiles, using the highlighted ${kind} material.`,
      tags: [...new Set([...source.tags, ...(kind === "terrain" ? ["terrain", "seamless"] : [kind === "wall" ? "walls" : "paths", "tilemap", "64x64"])])],
      aspect: "1024x1024", accepted_revision_id: "",
      ...(kind === "terrain" ? { terrain: selection } : kind === "wall" ? { walls: { ...selection, layout: WALL_LAYOUT } } : { paths: { ...selection, layout: PATH_LAYOUT } }),
    };
    const references: Reference[] = [
      { role: `Selected ${kind} — clean close-up`, data: crop },
      { role: `Selected ${kind} — polygon locator only`, data: guide },
      ...(template ? [{ role: `${kind === "wall" ? "Wall" : "Path"} connection layout — geometry only`, data: template }] : []),
    ].map(({ role, data: image }) => {
      const refId = id(), file = path.join(this.root, "references", refId, "reference.png");
      writeNew(file, image);
      return { id: refId, created_at: now(), scene_id: scene.id, role, title: source.title,
        image_path: file, sha256: hash(image), active: true };
    });
    this.commit((data) => { data.scenes.push(scene); data.references.push(...references); });
    return scene;
  }
  processPathResult(bytes: Buffer) {
    return this.processTilemapResult(bytes, "path");
  }
  processWallResult(bytes: Buffer) {
    return this.processTilemapResult(bytes, "wall");
  }
  private processTilemapResult(bytes: Buffer, kind: "path" | "wall") {
    const size = this.codec.inspect(bytes);
    if (!validPathSourceSize(size.width, size.height))
      throw Error(`The ${kind} sheet must be 1024 × 1024 source pixels or 256 × 256 final pixels. Retry the request or import a matching PNG.`);
    const process = kind === "wall" ? this.codec.walls : this.codec.paths;
    if (!process) throw Error(`${kind === "wall" ? "Wall" : "Path"} tilemap processing is unavailable in this image runtime.`);
    const processed = process.call(this.codec, bytes), result = this.codec.inspect(processed);
    if (result.width !== PATH_SHEET_SIZE || result.height !== PATH_SHEET_SIZE) throw Error(`The processed ${kind} tilemap dimensions are invalid.`);
    return processed;
  }
  wallConstructionReference(sceneId: string, annotationIds: string[], specifications?: import("../shared/wall-target").WallTargetSpec[], convention?: WallConvention): Reference {
    return {
      id: specifications ? "cardinal-wall-faces-v1" : WALL_TARGET_ID, created_at: now(), scene_id: sceneId,
      role: "Wall construction target", title: "Both lateral faces and a narrow top cap — geometry only",
      image_path: path.join(this.resources, "references", specifications ? "cardinal-wall-faces.png" : "north-south-wall-faces.png"),
      target_annotation_ids: annotationIds,
      required_features: specifications ? [...new Set(specifications.flatMap((spec) => spec.required_features))] : [...WALL_FEATURES],
      ...(specifications ? { wall_targets: structuredClone(specifications) } : {}),
      ...(convention ? {
        id: `two-face-wall-${convention.mode}`,
        image_path: path.join(this.resources, "references", `two-face-wall-${convention.mode}.png`),
        title: `Both opposite faces and a continuous cap — geometry only. ${wallConventionText(convention)}`,
        wall_convention: { ...convention },
      } : {}),
    };
  }
  repaintMask(width: number, height: number, regions: PixelRect[]) {
    if (!this.codec.mask) throw Error("Targeted repaint masks are unavailable in this image runtime.");
    return this.codec.mask(width, height, regions);
  }
  repaintCanvas(bytes: Buffer, regions: PixelRect[]) {
    if (!this.codec.clearRegions) throw Error("Temporary repaint canvases are unavailable in this image runtime.");
    return this.codec.clearRegions(bytes, regions);
  }
  measureMaskDrift(parent: Buffer, result: Buffer, mask: Buffer, width: number, height: number) {
    return this.codec.measureMaskDrift?.(parent, result, mask, width, height);
  }
  addReference(sceneId: string, file: string, role: string) {
    if (sceneId) this.scene(sceneId);
    const bytes = this.image(file, 18 * 1024 * 1024),
      image = this.codec.inspect(bytes);
    const recordId = id(),
      destination = path.join(
        this.root,
        "references",
        recordId,
        "reference.png",
      );
    const record: Reference = {
      id: recordId,
      created_at: now(),
      scene_id: sceneId,
      role: role || "Style",
      title: path.basename(file, ".png"),
      name: path.basename(file),
      image_path: destination,
      thumbnail_path: destination,
      sha256: hash(bytes),
      width: image.width,
      height: image.height,
      active: true,
    };
    writeNew(destination, bytes);
    writeNew(
      path.join(path.dirname(destination), "reference.json"),
      JSON.stringify(record, null, 2),
    );
    this.commit((data) => data.references.push(record));
    return record;
  }
  saveStyleAnchor(revisionId: string, bounds: NormalizedBounds, topic: StyleAnchorTopic, name: string, anchorNote = "") {
    const revision = this.revision(revisionId), scene = this.scene(revision.scene_id),
      job = revision.job_id ? this.find("jobs", revision.job_id) : undefined;
    if (!job || job.result_revision_id !== revision.id || job.scene_id !== scene.id ||
      revision.model_source !== "openai_api_response")
      throw Error("Only images generated in this app can become style anchors.");
    const source = this.image(revision.image_path, 18 * 1024 * 1024);
    if (hash(source) !== revision.sha256) throw Error("The saved source image changed outside the library.");
    return this.saveStyleAnchorCrop(source, revision.width, revision.height, {
      source_scene_id: scene.id, source_revision_id: revision.id, source_sha256: revision.sha256,
    }, bounds, topic, name, anchorNote);
  }
  saveLearningStyleAnchor(sessionId: string, bounds: NormalizedBounds, topic: StyleAnchorTopic, name: string, anchorNote = "") {
    const session = this.find("learn_sessions", sessionId),
      source = this.image(session.reference_path, 18 * 1024 * 1024),
      sourceHash = hash(source), image = this.codec.inspect(source);
    if (session.reference_sha256 && sourceHash !== session.reference_sha256)
      throw Error("The saved reference image changed outside the library. Attach it again before saving an anchor.");
    return this.saveStyleAnchorCrop(source, image.width, image.height, {
      source_learning_session_id: session.id, source_sha256: sourceHash,
    }, bounds, topic, name, anchorNote);
  }
  private saveStyleAnchorCrop(source: Buffer, width: number, height: number,
    provenance: Pick<Reference, "source_scene_id" | "source_revision_id" | "source_learning_session_id" | "source_sha256">,
    bounds: NormalizedBounds, topic: StyleAnchorTopic, name: string, anchorNote: string) {
    const label = typeof name === "string" ? name.trim() : "",
      note = typeof anchorNote === "string" ? anchorNote.trim() : "";
    if (!STYLE_ANCHOR_TOPICS.includes(topic)) throw Error("Choose wall, plant, terrain, or prop for this style anchor.");
    if (!label || label.length > 80) throw Error("Give this style anchor a name of 1–80 characters.");
    if (note.length > 500) throw Error("Keep the style anchor note within 500 characters.");
    const currentAnchors = this.data.references.filter((reference) => reference.role === "Style anchor" && reference.active !== false);
    if (currentAnchors.some((reference) => reference.anchor_topic === topic))
      throw Error(`An active ${topic} style anchor already exists. Disable or remove it before adding another.`);
    if (currentAnchors.length >= MAX_STYLE_ANCHORS) throw Error(`You can keep up to ${MAX_STYLE_ANCHORS} active style anchors. Disable or remove one first.`);
    if (!bounds || ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite) ||
      bounds.x < 0 || bounds.y < 0 || bounds.width <= 0 || bounds.height <= 0 ||
      bounds.x + bounds.width > 1 || bounds.y + bounds.height > 1)
      throw Error("Select a valid crop inside the saved image.");
    const x = Math.floor(bounds.x * width), y = Math.floor(bounds.y * height),
      right = Math.ceil((bounds.x + bounds.width) * width), bottom = Math.ceil((bounds.y + bounds.height) * height),
      rect = { x, y, width: right - x, height: bottom - y };
    if (rect.width < 12 || rect.height < 12) throw Error("Choose a larger crop so the style details remain visible.");
    if (rect.width > 768 || rect.height > 768) throw Error("Choose a smaller crop (768 pixels maximum on each side) for a clear style reference.");
    const bytes = this.crop(source, rect);
    if (!bytes) throw Error("Style anchor cropping is unavailable in this image runtime.");
    pngHeader(bytes);
    const image = this.codec.inspect(bytes);
    if (image.width !== rect.width || image.height !== rect.height)
      throw Error("The selected crop could not be saved at its original dimensions.");
    const recordId = id(), destination = path.join(this.root, "references", recordId, "reference.png"),
      record: Reference = {
        id: recordId, created_at: now(), scene_id: "", role: "Style anchor", title: label,
        image_path: destination, thumbnail_path: destination, sha256: hash(bytes),
        width: image.width, height: image.height, active: true, generation_use: true,
        anchor_topic: topic, ...(note ? { anchor_note: note } : {}),
        ...provenance,
        bounds: { x: rect.x / width, y: rect.y / height,
          width: rect.width / width, height: rect.height / height },
      };
    writeNew(destination, bytes);
    writeNew(path.join(path.dirname(destination), "reference.json"), JSON.stringify(record, null, 2));
    this.commit((data) => data.references.push(record));
    return record;
  }
  updateStyleAnchor(referenceId: string, name?: string, active?: boolean) {
    const reference = this.find("references", referenceId);
    if (reference.role !== "Style anchor") throw Error("The selected reference is not a style anchor.");
    const label = name === undefined ? reference.title : typeof name === "string" ? name.trim() : "";
    if (!label || label.length > 80) throw Error("Give this style anchor a name of 1–80 characters.");
    if (active !== undefined && typeof active !== "boolean") throw Error("Choose whether this style anchor is enabled.");
    if (active && reference.active === false) {
      const currentAnchors = this.data.references.filter((item) => item.id !== reference.id && item.role === "Style anchor" && item.active !== false);
      if (currentAnchors.some((item) => item.anchor_topic === reference.anchor_topic))
        throw Error(`An active ${reference.anchor_topic} style anchor already exists.`);
      if (currentAnchors.length >= MAX_STYLE_ANCHORS) throw Error(`You can keep up to ${MAX_STYLE_ANCHORS} active style anchors.`);
    }
    this.commit(() => {
      reference.title = label;
      if (active !== undefined) reference.active = active;
    });
  }
  removeStyleAnchor(referenceId: string) {
    const reference = this.find("references", referenceId);
    if (reference.role !== "Style anchor") throw Error("The selected reference is not a style anchor.");
    this.commit((data) => { data.references = data.references.filter((item) => item.id !== reference.id); });
    const directory = path.resolve(this.root, "references", reference.id), expected = path.resolve(this.root, "references");
    if (path.dirname(path.resolve(reference.image_path)) === directory && directory.startsWith(expected + path.sep))
      fs.rmSync(directory, { recursive: true, force: true });
  }
  saveDraft(
    sceneId: string,
    revisionId: string,
    targets: Weights,
    note: string,
    annotationIds: string[],
    focusAnnotationId = "",
    controlChoices?: Record<string, ControlChoice>,
    includeStyleChanges?: boolean,
    wallMode?: WallMode | "",
    controlScope?: string,
  ) {
    this.scene(sceneId);
    if (wallMode !== undefined && wallMode !== "" && !isWallMode(wallMode)) throw Error("Choose a supported wall mode.");
    if (this.revision(revisionId).scene_id !== sceneId)
      throw Error("The version belongs to a different scene.");
    for (const annotationId of annotationIds) {
      const a = this.find("annotations", annotationId);
      if (a.scene_id !== sceneId || a.revision_id !== revisionId)
        throw Error("A highlight belongs to a different image.");
    }
    const old = this.data.refinement_drafts.find(
      (x) => x.scene_id === sceneId && x.revision_id === revisionId,
    );
    if (focusAnnotationId && !branchAnnotations(this.data, sceneId, revisionId).some((a) => a.id === focusAnnotationId && includesAnnotation(a)))
      throw Error("Choose an included highlight from this branch to focus on.");
    const record: Draft = {
      ...old,
      id: old?.id || id(),
      created_at: old?.created_at || now(),
      updated_at: now(),
      scene_id: sceneId,
      revision_id: revisionId,
      targets: this.normalizeTargets(sceneId, targets),
      note,
      allow_layout: true,
      annotation_ids: annotationIds,
      focus_annotation_id: focusAnnotationId,
      ...(controlChoices ? { control_choices: structuredClone(controlChoices) } : {}),
      ...(includeStyleChanges !== undefined ? { include_style_changes: includeStyleChanges } : {}),
      ...(wallMode !== undefined ? { wall_mode: wallMode } : {}),
      ...(controlScope !== undefined ? { control_scope: controlScope } : {}),
    };
    this.commit((data) => {
      data.refinement_drafts = data.refinement_drafts.filter(
        (x) => x.id !== record.id,
      );
      data.refinement_drafts.push(record);
    });
  }
  prepare(
    sceneId: string,
    parentId: string,
    targets: Weights,
    note: string,
    prompt: string,
    refs: Reference[],
    annotationIds: string[] = [],
    sessionId = "",
    focusAnnotationId = "",
    deferredAnnotationIds: string[] = [],
    automaticCorrection?: Job["automatic_correction"],
    generationStrategy: Job["generation_strategy"] = "edit",
    generationInstructions?: string,
    promptStructure?: Job["prompt_structure"],
    correctionCheckPolicy: Job["correction_check_policy"] = { version: 1, mode: "dual" },
    imageTreatmentExperiment?: Job["image_treatment_experiment"],
    controlRequests: ControlRequest[] = [],
    deferredControls: NonNullable<Job["deferred_controls"]> = [],
    includeStyleChanges = false,
    wallConvention?: Job["wall_convention"],
    controlIntent?: ControlIntentV1,
    creatureRepairContract?: CreatureRepairContractV1,
    wallMode?: WallMode | "",
    correctionOnly = false,
  ) {
    const scene = this.scene(sceneId),
      parent = parentId ? this.revision(parentId) : undefined;
    if (parent && parent.scene_id !== sceneId)
      throw Error("Select a parent from this scene.");
    if (
      parent &&
      hash(this.image(parent.image_path, 18 * 1024 * 1024)) !== parent.sha256
    )
      throw Error(
        "The parent image changed outside the library. Its saved version was preserved.",
      );
    const session = sessionId
      ? this.find("style_sessions", sessionId)
      : undefined;
    if (
      session &&
      (session.scene_id !== sceneId ||
        session.current_revision_id !== parentId ||
        session.status.startsWith("completed") ||
        (parentId && !session.feedback.some((x) => x.revision_id === parentId)))
    )
      throw Error("Score the latest practice image before continuing.");
    const available = branchAnnotations(this.data, sceneId, parentId);
    const annotations = [...new Set(annotationIds)].map((annotationId) => {
      const annotation = available.find((item) => item.id === annotationId && includesAnnotation(item));
      if (!annotation) throw Error("A highlight does not match the selected branch.");
      if (hash(this.image(annotation.image_path)) !== annotation.image_hash)
        throw Error("The highlighted image changed outside the library.");
      if (!refs.some((ref) => ref.annotation_id === annotationId && ref.role === "Target region guide"))
        throw Error("A highlight is missing its region guide.");
      return {
        id: annotationId,
        label: annotation.label || annotation.region_label,
        revision_id: annotation.revision_id,
        image_hash: annotation.image_hash,
        points: structuredClone(annotation.points),
        ...(annotation.regions ? { regions: structuredClone(annotation.regions) } : {}),
        comment: annotation.comment,
        instruction: annotation.instruction,
        instruction_source: annotation.instruction_source,
        turns: structuredClone(annotation.turns),
        status: annotation.status,
        slider_targets: { ...annotation.slider_targets },
      };
    });
    const guides = this.guides(sceneId),
      jobId = id(),
      folder = path.join(this.root, "jobs", jobId);
    const references: Reference[] = refs.map((ref, index) => {
      const bytes = this.image(ref.image_path, 18 * 1024 * 1024),
        destination = path.join(
          folder,
          "references",
          `${index.toString().padStart(2, "0")}.png`,
        );
      writeNew(destination, bytes);
      return {
        ...ref,
        source_image_path: ref.image_path,
        image_path: destination,
        sha256: hash(bytes),
      };
    });
    const job: Job = {
      id: jobId,
      created_at: now(),
      scene_id: sceneId,
      parent_id: parentId,
      targets: this.normalizeTargets(sceneId, targets),
      note,
      prompt,
      ...(wallConvention ? { wall_convention: structuredClone(wallConvention) } : {}),
      ...(wallMode !== undefined ? { wall_mode: wallMode } : {}),
      ...(correctionOnly ? { correction_only: true } : {}),
      ...(imageTreatmentExperiment ? { image_treatment_experiment: structuredClone(imageTreatmentExperiment) } : {}),
      ...(promptStructure ? { prompt_structure: structuredClone(promptStructure) } : {}),
      ...(correctionCheckPolicy ? { correction_check_policy: structuredClone(correctionCheckPolicy) } : {}),
      references,
      ...(references.some((reference) => reference.role === "Style anchor") ? {
        style_anchor_snapshot: references.filter((reference) => reference.role === "Style anchor").map((reference) => ({
          id: reference.id, sha256: reference.sha256!, topic: reference.anchor_topic!,
          source_scene_id: reference.source_scene_id || "", source_revision_id: reference.source_revision_id || "",
          ...(reference.source_learning_session_id ? { source_learning_session_id: reference.source_learning_session_id } : {}),
          source_sha256: reference.source_sha256!, bounds: structuredClone(reference.bounds!),
          ...(reference.anchor_note ? { anchor_note: reference.anchor_note } : {}),
        })),
      } : {}),
      reference_ids: references.map((x) => x.id).filter(Boolean),
      guide_ids: guides.map((x) => x.id),
      guide_snapshots: structuredClone(guides),
      scene_snapshot: structuredClone(scene),
      parent_snapshot: structuredClone(parent || {}),
      annotation_ids: annotationIds,
      annotation_snapshots: annotations,
      ...(controlRequests.length ? { control_requests: structuredClone(controlRequests) } : {}),
      ...(deferredControls.length ? { deferred_controls: structuredClone(deferredControls) } : {}),
      ...(controlIntent ? { control_intent: structuredClone(controlIntent) } : {}),
      ...(includeStyleChanges ? { include_style_changes: true } : {}),
      focus_annotation_id: focusAnnotationId,
      deferred_annotation_ids: deferredAnnotationIds,
      generation_strategy: generationStrategy,
      ...(creatureRepairContract ? { creature_repair_contract: structuredClone(creatureRepairContract) } : {}),
      ...(generationInstructions ? { generation_instructions: generationInstructions } : {}),
      automatic_correction: (annotations.length || controlRequests.length) && !session ? automaticCorrection || {
        root_job_id: jobId, attempt: 0, limit: MAX_AUTOMATIC_CORRECTIONS,
      } : undefined,
      model_hint: MAIN_MODEL,
      allow_layout: true,
      state: "queued",
      result_revision_id: "",
      submitted_at: "",
      requested_models: { mainline: MAIN_MODEL, image: IMAGE_MODEL },
      style_session_id: sessionId,
      style_iteration: session ? session.revision_ids.length + 1 : 0,
      bundle_path: folder,
    };
    writeNew(path.join(folder, "prompt.txt"), prompt);
    writeNew(path.join(folder, "request.json"), JSON.stringify(job, null, 2));
    this.commit((data) => {
      data.jobs.push(job);
      if (automaticCorrection && parent) {
        const previous = this.find("jobs", parent.job_id);
        previous.automatic_correction = {
          root_job_id: automaticCorrection.root_job_id,
          attempt: automaticCorrection.attempt - 1,
          limit: automaticCorrection.limit,
          next_job_id: job.id,
        };
      }
      if (session) {
        session.active_job_id = jobId;
        session.status = "generating";
        session.generation_error = "";
        session.updated_at = now();
      }
      scene.updated_at = now();
    });
    return job;
  }
  importResult(jobId: string, bytes: Buffer, generated = false) {
    const job = this.find("jobs", jobId);
    if (job.result_revision_id) return this.revision(job.result_revision_id);
    if (job.state === "archived") throw Error("This request was archived.");
    pngHeader(bytes);
    if (job.scene_snapshot.walls) bytes = this.processWallResult(bytes);
    if (job.scene_snapshot.paths) bytes = this.processPathResult(bytes);
    if (job.scene_snapshot.terrain) {
      const size = this.codec.inspect(bytes);
      if (size.width !== TERRAIN_SIZE || size.height !== TERRAIN_SIZE)
        throw Error("The terrain result must be exactly 1024 × 1024 pixels. Retry the request or import a matching PNG.");
      if (!this.codec.terrain) throw Error("Seamless terrain processing is unavailable in this image runtime.");
      bytes = this.codec.terrain(bytes);
      const processed = this.codec.inspect(bytes);
      if (processed.width !== TERRAIN_SIZE || processed.height !== TERRAIN_SIZE) throw Error("The processed terrain dimensions are invalid.");
    }
    if (isCreature(job.scene_snapshot) && generated && this.codec.resize) {
      const [width, height] = job.scene_snapshot.aspect.split("x").map(Number);
      bytes = this.resizeImage(bytes, width, height) || bytes;
    }
    const image = this.codec.inspect(bytes);
    const revisionId = id(),
      folder = path.join(
        this.root,
        "scenes",
        job.scene_id,
        "versions",
        revisionId,
      );
    const record: Revision = {
      ...(isCreature(job.scene_snapshot) ? { module: "creatures", creature: structuredClone(job.scene_snapshot.creature) } : {}),
      id: revisionId,
      created_at: now(),
      scene_id: job.scene_id,
      parent_id: job.parent_id,
      job_id: job.id,
      status: "candidate",
      image_path: path.join(folder, "image.png"),
      thumbnail_path: path.join(folder, "thumbnail.png"),
      sha256: hash(bytes),
      width: image.width,
      height: image.height,
      targets: structuredClone(job.targets),
      prompt: loadFrozenPayload<string>(job, "prompt"),
      guide_ids: job.guide_ids,
      reference_ids: job.reference_ids,
      model_hint: MAIN_MODEL,
      models: job.requested_models,
      ...(job.scene_snapshot.terrain ? { terrain: structuredClone(job.scene_snapshot.terrain), terrain_processing: "opposite-edge-feather-v1" } : {}),
      ...(job.scene_snapshot.paths ? { paths: structuredClone(job.scene_snapshot.paths), path_processing: "cardinal-alpha-matched-ports-v1" } : {}),
      ...(job.scene_snapshot.walls ? { walls: structuredClone(job.scene_snapshot.walls), wall_processing: "wall-square-alpha-matched-ports-v1" } : {}),
      model_source: generated
        ? "openai_api_response"
        : "user_imported_unverified",
      response_id: job.response_id || "",
      usage: job.usage || {},
      cost_usd_estimate: job.cost_usd_estimate ?? null,
      cost_estimate_complete: false,
      annotation_ids: job.annotation_ids || [],
      annotation_snapshots: job.annotation_snapshots || [],
    };
    if (job.style_session_id) {
      record.style_session_id = job.style_session_id;
      record.style_iteration = job.style_iteration;
    }
    writeNew(record.image_path, bytes);
    writeNew(record.thumbnail_path, image.thumbnail);
    writeNew(
      path.join(folder, "version.json"),
      JSON.stringify(record, null, 2),
    );
    writeNew(path.join(folder, "prompt.txt"), loadFrozenPayload<string>(job, "prompt"));
    this.commit((data) => {
      data.revisions.push(record);
      job.state = "imported";
      job.result_revision_id = record.id;
      job.imported_at = now();
      this.scene(job.scene_id).updated_at = now();
      if (job.style_session_id) {
        const session = this.find("style_sessions", job.style_session_id);
        session.revision_ids.push(record.id);
        session.current_revision_id = record.id;
        session.draft_revision_id = record.id;
        session.draft_score = 0;
        session.draft_note = "";
        session.status = "awaiting_feedback";
        session.active_job_id = "";
        session.generation_error = "";
        session.updated_at = now();
      }
    });
    return record;
  }
  decide(revisionId: string, decision: "accepted" | "rejected", score = 0) {
    if (
      !["accepted", "rejected"].includes(decision) ||
      !Number.isInteger(score) ||
      score < 0 ||
      score > 10
    )
      throw Error("Choose a valid decision and score.");
    const revision = this.revision(revisionId),
      scene = this.scene(revision.scene_id);
    const record: Feedback = {
      id: id(),
      created_at: now(),
      scene_id: scene.id,
      revision_id: revisionId,
      parent_id: revision.parent_id,
      decision,
      score,
      reason: "",
      note: "",
      previous_accepted_revision_id: scene.accepted_revision_id,
      evidence: "explicit_user_decision",
      guide_learning_status:
        decision === "accepted" && revision.parent_id
          ? score
            ? "not_started"
            : "awaiting_score"
          : "completed_no_change",
      guide_learning_error: "",
      guide_learning_usage: {},
      guide_learning_response_id: "",
      guide_revision_id: "",
    };
    writeNew(
      path.join(this.root, "feedback", record.id + ".json"),
      JSON.stringify(record, null, 2),
    );
    this.commit((data) => {
      revision.status = decision;
      data.feedback.push(record);
      if (decision === "accepted") scene.accepted_revision_id = revisionId;
      else if (scene.accepted_revision_id === revisionId)
        scene.accepted_revision_id =
          [...data.revisions]
            .reverse()
            .find((x) => x.scene_id === scene.id && x.status === "accepted")
            ?.id || "";
      scene.updated_at = now();
    });
    return record;
  }
  createAnnotation(
    sceneId: string,
    revisionId: string,
    points: { x: number; y: number }[],
    comment: string,
    guide: Buffer,
    targets: Weights,
    regions?: NormalizedBounds[],
  ) {
    const revision = this.revision(revisionId);
    if (
      revision.scene_id !== sceneId ||
      !comment.trim() ||
      !Array.isArray(points) ||
      points.length < 3 ||
      points.length > 600 ||
      points.some(
        (p) =>
          !Number.isFinite(p.x) ||
          !Number.isFinite(p.y) ||
          p.x < 0 ||
          p.x > 1 ||
          p.y < 0 ||
          p.y > 1,
      )
    )
      throw Error("Select a valid region and add a comment.");
    if (regions !== undefined && (!validHighlightRegions(regions) || points.length !== 4 ||
      highlightBounds(regions).some((p, i) => Math.abs(p.x - points[i].x) > 1e-9 || Math.abs(p.y - points[i].y) > 1e-9)))
      throw Error("The selected tiles do not match the highlighted region.");
    if (hash(this.image(revision.image_path)) !== revision.sha256)
      throw Error("The original image changed outside the library.");
    const area =
      Math.abs(
        points.reduce((sum, p, i) => {
          const q = points[(i + 1) % points.length];
          return sum + p.x * q.y - q.x * p.y;
        }, 0),
      ) / 2;
    if (area < (regions ? Number.EPSILON : 0.00005))
      throw Error("Select a larger region to highlight the issue.");
    pngHeader(guide);
    const image = this.codec.inspect(guide);
    if (image.width !== revision.width || image.height !== revision.height)
      throw Error("The region guide must match the original image dimensions.");
    const equivalent = uniqueAnnotations(this.data.annotations.filter((annotation) => annotation.scene_id === sceneId && includesAnnotation(annotation)))
      .find((annotation) => annotationIdentity(annotation) === annotationIdentity({ revision_id: revisionId,
        image_hash: revision.sha256, points, regions, comment: comment.trim(), turns: [] }));
    if (equivalent) return equivalent;
    const annotationId = id(),
      label = `Region ${String(this.data.annotations.filter((x) => x.revision_id === revisionId).length + 1).padStart(2, "0")}`;
    const record: Annotation = {
      id: annotationId,
      created_at: now(),
      updated_at: now(),
      scene_id: sceneId,
      revision_id: revisionId,
      image_hash: revision.sha256,
      image_path: revision.image_path,
      guide_path: path.join(
        this.root,
        "annotations",
        annotationId,
        "region-guide.png",
      ),
      points,
      ...(regions ? { regions: structuredClone(regions) } : {}),
      comment: comment.trim(),
      label,
      region_label: label,
      turns: [],
      status: "queued",
      instruction: "",
      instruction_source: "generated",
      slider_targets: {},
      base_targets: this.normalizeTargets(sceneId, targets),
      clarifying_question: "",
      analysis_error: "",
      analysis_runs: [],
      applied: false,
      defer_apply: false,
      global_rule: "",
      global_guide_learning_status: "not_started",
      global_guide_learning_error: "",
      global_guide_revision_id: "",
      usage: {},
    };
    writeNew(record.guide_path, guide);
    this.commit((data) => data.annotations.push(record));
    return record;
  }
  /** Import an already completed local image as an unchecked candidate; never calls a provider. */
  recoverSavedResult(jobId: string) {
    const job = this.find("jobs", jobId);
    if (job.result_revision_id) return this.revision(job.result_revision_id);
    const folder = path.join(this.root, "jobs", job.id);
    const metadata = JSON.parse(fs.readFileSync(path.join(folder, "response.json"), "utf8"));
    if (metadata.provider_status !== "completed" || typeof metadata.response_id !== "string" || !metadata.response_id ||
      metadata.provider_http_status >= 400 || job.response_id && job.response_id !== metadata.response_id)
      throw Error("The saved response does not confirm a completed image. Its files were preserved.");
    const bytes = this.image(path.join(folder, "generated.png"));
    this.commit(() => {
      for (const field of ["response_id", "provider_status", "provider_http_status", "usage", "image_usage", "revised_prompt", "generated_at"])
        if (metadata[field] !== undefined) job[field] = structuredClone(metadata[field]);
    });
    const revision = this.importResult(job.id, bytes, true);
    const pendingControls = pendingControlRequests(isCreature(job.scene_snapshot) ? "creatures" : "scenes",
      { ...job.targets, ...Object.fromEntries((job.deferred_controls || []).map((control) => [control.control_key, control.to_value])) },
      revision, job, this.data.jobs);
    this.commit(() => {
      job.saved_result_available = false;
      job.generation_error = "";
      job.recovered_result = { recovered_at: now(), review_pending: !job.correction_review || job.correction_review.status !== "passed" || !!pendingControls.length,
        pending_control_keys: pendingControls.map((request) => request.control_key) };
      job.automatic_correction = { root_job_id: job.automatic_correction?.root_job_id || job.id,
        attempt: job.automatic_correction?.attempt || 0, limit: job.automatic_correction?.limit || MAX_AUTOMATIC_CORRECTIONS,
        ...job.automatic_correction, stop_reason: "review_required" };
    });
    return revision;
  }
  exportRevision(revisionId: string, destination: string) {
    const revision = this.revision(revisionId),
      bytes = this.image(revision.image_path), prompt = loadFrozenPayload<string>(revision, "prompt"),
      sourceJob = this.data.jobs.find((job) => job.id === revision.job_id),
      deferredValues = Object.fromEntries((sourceJob?.deferred_controls || []).map((control) => [control.control_key, control.to_value]));
    if (hash(bytes) !== revision.sha256)
      throw Error("The original PNG changed outside the library.");
    if (!destination.toLowerCase().endsWith(".png")) destination += ".png";
    const outputs: [string, Buffer | string][] = [
      [destination, bytes],
      [
        destination + ".json",
        JSON.stringify(
          {
            schema_version: 1,
            kind: "stronghold_art_revision_export",
            exported_at_utc: now(),
            exported_png: path.basename(destination),
            png_sha256: hash(bytes),
            revision_snapshot: revision,
            control_intent: {
              version: 1,
              selected_targets: structuredClone(sourceJob?.control_intent?.selected_targets || {
                ...(sourceJob?.targets || revision.targets), ...deferredValues,
              }),
              choices: structuredClone(sourceJob?.control_intent?.choices || Object.fromEntries([
                ...(sourceJob?.control_requests || []).map((control) => [control.control_key, "submit"]),
                ...(sourceJob?.deferred_controls || []).map((control) => [control.control_key, "defer"]),
              ])),
              overrides: structuredClone(sourceJob?.control_intent?.overrides || {}),
              include_all: sourceJob?.control_intent?.include_all ?? sourceJob?.include_style_changes === true,
              submitted: structuredClone(sourceJob?.control_requests || []),
              deferred: structuredClone(sourceJob?.deferred_controls || []),
              associations: structuredClone(sourceJob?.control_intent?.controls || []),
            },
            ...(this.scene(revision.scene_id).walls ? {
              walls: revision.walls || this.scene(revision.scene_id).walls,
              tilemap: { layout: WALL_LAYOUT, width: revision.width, height: revision.height,
                tile_width: PATH_TILE_SIZE, tile_height: PATH_TILE_SIZE, columns: 4, rows: 4,
                spacing: 0, margin: 0, transparent_background: true, wall_width: WALL_WIDTH,
                top_cap_width: WALL_CAP_WIDTH, end_style: "square", connection_bits: { north: 1, east: 2, south: 4, west: 8 },
                connection_rule: "Choose the mask by adding the bits of connected cardinal neighbors. Only join matching opposite ports. A zero mask is an isolated wall pillar.",
                processing: revision.wall_processing, tiles: WALL_TILES },
            } : {}),
            ...(this.scene(revision.scene_id).paths ? {
              paths: revision.paths || this.scene(revision.scene_id).paths,
              tilemap: { layout: PATH_LAYOUT, width: revision.width, height: revision.height,
                tile_width: PATH_TILE_SIZE, tile_height: PATH_TILE_SIZE, columns: 4, rows: 4,
                spacing: 0, margin: 0, transparent_background: true, path_width: PATH_WIDTH,
                connection_bits: { north: 1, east: 2, south: 4, west: 8 },
                connection_rule: "Choose the mask by adding the bits of connected cardinal neighbors. Only join matching opposite ports. A zero mask is an isolated path patch.",
                processing: revision.path_processing, tiles: PATH_TILES },
            } : {}),
            ...(this.scene(revision.scene_id).terrain ? {
              terrain: this.scene(revision.scene_id).terrain,
              texture: { width: revision.width, height: revision.height, repeat_x: true, repeat_y: true,
                edge_processing: revision.terrain_processing },
            } : {}),
            ...(isCreature(this.scene(revision.scene_id)) ? {
              creature: revision.creature || this.scene(revision.scene_id).creature,
              sheet_layout: creatureSheetLayout((revision.creature || this.scene(revision.scene_id).creature)!, revision.width, revision.height),
            } : {}),
            provenance: {
              source_image_path: revision.image_path,
              source_hash_verified: true,
              model_verified: revision.model_source === "openai_api_response",
              quota_consumption: revision.usage || null,
              cost_usd_estimate: revision.cost_usd_estimate ?? null,
            },
          },
          null,
          2,
        ),
      ],
      [destination.slice(0, -4) + ".prompt.txt", prompt],
    ];
    if (outputs.some(([file]) => fs.existsSync(file)))
      throw Error(
        "An export already exists with this name. Choose a new filename.",
      );
    const written: string[] = [];
    try {
      for (const [file, contents] of outputs) {
        writeNew(file, contents);
        written.push(file);
      }
    } catch (error) {
      for (const file of written) fs.unlinkSync(file);
      throw error;
    }
    return destination;
  }
}
export function rebaseLibrary(
  value: unknown,
  previous: string,
  next: string,
): unknown {
  if (typeof value === "string") {
    const normalized = value.replaceAll("\\", "/"),
      source = previous.replaceAll("\\", "/").replace(/\/$/, "");
    return normalized.toLowerCase().startsWith(source.toLowerCase() + "/")
      ? path.join(next, ...normalized.slice(source.length + 1).split("/"))
      : value;
  }
  if (Array.isArray(value))
    return value.map((x) => rebaseLibrary(x, previous, next));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        rebaseLibrary(item, previous, next),
      ]),
    );
  return value;
}
