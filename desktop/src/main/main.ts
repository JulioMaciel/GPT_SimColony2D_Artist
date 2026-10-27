import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  protocol,
  screen,
  safeStorage,
} from "electron";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LibraryStore,
  atomicJson,
  id,
  migrate,
  now,
  pngHeader,
  rebaseLibrary,
  type ImageCodec,
} from "./library";
import { Studio } from "./studio";
import { ArtReviewStore } from "./art-reviews";
import { creatureFeatureValues, persistentCreatureWeights } from "../shared/creature-features";
import { OpenAIProvider } from "./provider";
import { repaintBitmap, clearRepaintPixels, measureMaskedPixelDrift } from "./repaint";
import { seamlessTerrainPixels } from "./terrain";
import { connectedPathPixels, pathTemplatePixels } from "./paths";
import { PATH_GENERATION_SIZE, PATH_SHEET_SIZE } from "../shared/paths";
import { connectedWallPixels, wallTemplatePixels } from "./walls";
import { WALL_GENERATION_SIZE, WALL_SHEET_SIZE } from "../shared/walls";
import { DEFAULT_WEIGHTS, normalizeWeights } from "../shared/art";
import { CREATURE_WEIGHTS, isCreature, normalizeCreatureWeights } from "../shared/creatures";
import type { Command, CommandMap, Settings, Weights } from "../shared/types";
import { persistedLibraryPath, prepareRuntimeProfile, resolveLibraryPath, resolveRuntimePaths } from "./app-paths";
import { defaultRandomOptions, loadRandomOptions, validateRandomOptions, type RandomOptions } from "../shared/random-options";
import { normalizeAppearance, type AppearanceSettings } from "../shared/appearance";
const windowsAppId = "com.stronghold.artstudio.electron";
if (process.platform === "win32") app.setAppUserModelId(windowsAppId);

protocol.registerSchemesAsPrivileged([
  {
    scheme: "art",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
const runtimePaths = resolveRuntimePaths(app.getAppPath(), app.getPath("appData"));
prepareRuntimeProfile(runtimePaths);
const dataRoot = runtimePaths.profileRoot;
const defaultLibraryPath = runtimePaths.defaultLibraryPath;
app.setPath("userData", dataRoot);
app.setPath("sessionData", dataRoot);
const configPath = path.join(dataRoot, "settings.json"),
  keyPath = path.join(dataRoot, "api-key.encrypted");
let window: BrowserWindow | null = null,
  studio: Studio,
  store: LibraryStore,
  key = "",
  switching = false,
  closeAllowed = false,
  closing = false;
type WindowBounds = { x: number; y: number; width: number; height: number };
let config: {
  libraryPath: string;
  rememberKey: boolean;
  weights: Weights;
  creatureWeights: Weights;
  randomOptions: RandomOptions;
  appearance: AppearanceSettings;
  windowBounds: WindowBounds | null;
  windowMaximized: boolean;
} = {
  libraryPath: defaultLibraryPath,
  rememberKey: true,
  weights: { ...DEFAULT_WEIGHTS },
  creatureWeights: { ...CREATURE_WEIGHTS },
  randomOptions: defaultRandomOptions(),
  appearance: normalizeAppearance(undefined),
  windowBounds: null,
  windowMaximized: false,
};
function validWindowBounds(value: unknown): WindowBounds | null {
  if (!value || typeof value !== "object") return null;
  const bounds = value as Partial<WindowBounds>;
  if (![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite))
    return null;
  if (bounds.width! < 1080 || bounds.height! < 700 || bounds.width! > 10000 || bounds.height! > 10000)
    return null;
  return { x: bounds.x!, y: bounds.y!, width: bounds.width!, height: bounds.height! };
}
let startupError = "";
let artReviews: ArtReviewStore | undefined, artReviewError = "";
function reviewStore() {
  if (!artReviews) throw Error(artReviewError || "The review workspace is unavailable.");
  return artReviews;
}
try {
  if (fs.existsSync(configPath)) {
    const loaded = JSON.parse(fs.readFileSync(configPath, "utf8"));
    const creatureWeights = normalizeCreatureWeights(loaded.creatureWeights);
    // Profile settings are defaults for new work: migrate their old waist target to
    // the new zero-means-none contract. Revision targets retain a legacy marker so
    // refinements can preserve the old waist definition and its visible placement.
    delete creatureWeights._legacy_waist_definition;
    config = {
      libraryPath:
        resolveLibraryPath(loaded.libraryPath, runtimePaths.repositoryRoot, defaultLibraryPath),
      rememberKey: loaded.rememberKey !== false,
      weights: normalizeWeights(loaded.weights),
      creatureWeights,
      randomOptions: defaultRandomOptions(),
      appearance: normalizeAppearance(loaded.appearance),
      windowBounds: validWindowBounds(loaded.windowBounds),
      windowMaximized: loaded.windowMaximized === true,
    };
    try { config.randomOptions = loadRandomOptions(loaded.randomOptions); }
    catch { startupError = "Saved randomizer options could not be read. Built-in options are available; your other settings were preserved."; }
  }
} catch {
  startupError =
    "The settings file could not be read. Your library files were preserved.";
}
const resources = app.isPackaged
  ? process.resourcesPath
  : path.resolve(__dirname, "../resources");
const secure = () =>
  safeStorage.isEncryptionAvailable() &&
  (process.platform !== "linux" ||
    safeStorage.getSelectedStorageBackend() !== "basic_text");
function saveConfig() {
  atomicJson(configPath, {
    ...config,
    libraryPath: persistedLibraryPath(config.libraryPath, runtimePaths.repositoryRoot),
  });
}
function restoredWindowBounds(): WindowBounds | undefined {
  const bounds = validWindowBounds(config.windowBounds);
  if (!bounds) return undefined;
  const right = bounds.x + bounds.width, bottom = bounds.y + bounds.height;
  const visible = screen.getAllDisplays().some(({ workArea }) =>
    bounds.x < workArea.x + workArea.width && right > workArea.x &&
    bounds.y < workArea.y + workArea.height && bottom > workArea.y,
  );
  return visible ? bounds : undefined;
}
let windowStateSaveTimer: ReturnType<typeof setTimeout> | undefined;
function saveWindowState() {
  if (!window || window.isDestroyed()) return;
  const bounds = validWindowBounds(window.getNormalBounds());
  if (bounds) config.windowBounds = bounds;
  config.windowMaximized = window.isMaximized();
  saveConfig();
}
function scheduleWindowStateSave() {
  if (windowStateSaveTimer) clearTimeout(windowStateSaveTimer);
  windowStateSaveTimer = setTimeout(() => {
    windowStateSaveTimer = undefined;
    saveWindowState();
  }, 300);
}
function changed() {
  window?.webContents.send("studio:changed");
}
const codec: ImageCodec = {
  wallTemplate() {
    return nativeImage.createFromBitmap(wallTemplatePixels(), { width: WALL_SHEET_SIZE, height: WALL_SHEET_SIZE })
      .resize({ width: WALL_GENERATION_SIZE, height: WALL_GENERATION_SIZE, quality: "best" }).toPNG();
  },
  walls(bytes) {
    const size = { width: WALL_SHEET_SIZE, height: WALL_SHEET_SIZE };
    const image = nativeImage.createFromBuffer(bytes).resize({ ...size, quality: "best" });
    return nativeImage.createFromBitmap(connectedWallPixels(image.toBitmap(), size.width, size.height), size).toPNG();
  },
  pathTemplate() {
    return nativeImage.createFromBitmap(pathTemplatePixels(), { width: PATH_SHEET_SIZE, height: PATH_SHEET_SIZE })
      .resize({ width: PATH_GENERATION_SIZE, height: PATH_GENERATION_SIZE, quality: "best" }).toPNG();
  },
  paths(bytes) {
    const size = { width: PATH_SHEET_SIZE, height: PATH_SHEET_SIZE };
    const image = nativeImage.createFromBuffer(bytes).resize({ ...size, quality: "best" });
    return nativeImage.createFromBitmap(connectedPathPixels(image.toBitmap(), size.width, size.height), size).toPNG();
  },
  terrain(bytes) {
    const image = nativeImage.createFromBuffer(bytes), size = image.getSize();
    return nativeImage.createFromBitmap(seamlessTerrainPixels(image.toBitmap(), size.width, size.height), size).toPNG();
  },
  resize: (bytes, width, height) => nativeImage.createFromBuffer(bytes).resize({ width, height, quality: "best" }).toPNG(),
  mask: (width, height, regions) => nativeImage.createFromBitmap(repaintBitmap(width, height, regions), { width, height }).toPNG(),
  clearRegions(bytes, regions) {
    const image = nativeImage.createFromBuffer(bytes), size = image.getSize();
    return nativeImage.createFromBitmap(clearRepaintPixels(image.toBitmap(), size.width, regions), size).toPNG();
  },
  measureMaskDrift(parent, result, mask, width, height) {
    const sourceImage = nativeImage.createFromBuffer(parent), resultImage = nativeImage.createFromBuffer(result),
      maskImage = nativeImage.createFromBuffer(mask);
    if ([sourceImage, resultImage, maskImage].some((image) => image.isEmpty()) ||
      [sourceImage, resultImage, maskImage].some((image) => {
        const size = image.getSize(); return size.width !== width || size.height !== height;
      })) throw Error("The targeted creature images and mask do not share the saved Parent dimensions.");
    return measureMaskedPixelDrift(sourceImage.toBitmap(), resultImage.toBitmap(), maskImage.toBitmap(), width, height);
  },
  crop: (bytes, rect) => nativeImage.createFromBuffer(bytes).crop(rect).toPNG(),
  inspect(bytes) {
    const header = pngHeader(bytes),
      image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw Error("The PNG could not be decoded.");
    const size = image.getSize();
    if (size.width !== header.width || size.height !== header.height)
      throw Error("The PNG dimensions are invalid.");
    const scale = Math.min(1, 480 / size.width, 320 / size.height);
    return {
      width: size.width,
      height: size.height,
      thumbnail: image
        .resize({
          width: Math.max(1, Math.round(size.width * scale)),
          height: Math.max(1, Math.round(size.height * scale)),
          quality: "best",
        })
        .toPNG(),
    };
  },
};
function openStore(root: string) {
  const next = new LibraryStore(root, resources, codec),
    previous = store;
  store = next;
  try { artReviews = new ArtReviewStore(store.root, codec); artReviewError = ""; }
  catch { artReviews = undefined; artReviewError = "The review folder could not be opened. Its files were preserved; choose another library or repair the folder before reviewing."; }
  studio = new Studio(
    store,
    new OpenAIProvider(() => key),
    changed,
    (weights, module) => {
      if (module === "creatures") config.creatureWeights = persistentCreatureWeights(config.creatureWeights, weights);
      else config.weights = weights;
      saveConfig();
    },
  );
  config.libraryPath = store.root;
  saveConfig();
  previous?.close();
  changed();
}
function godotPath() {
  const root = path.join(app.getPath("appData"), "Stronghold Art Studio");
  try {
    const text = fs.readFileSync(path.join(root, "settings.cfg"), "utf8"),
      section = text.match(/\[library\]([\s\S]*?)(?=\n\[|$)/)?.[1],
      folder = section?.match(/folder="([^"]+)"/)?.[1];
    if (folder)
      return folder.startsWith("user://")
        ? path.join(root, folder.slice(7))
        : path.resolve(folder);
  } catch {}
  return path.join(root, "library");
}
function settings(): Settings {
  return {
    libraryPath: store.root,
    hasKey: !!key,
    rememberKey: config.rememberKey,
    weights: config.weights,
    creatureWeights: config.creatureWeights,
    randomOptions: config.randomOptions,
    appearance: config.appearance,
    godotLibraryPath: godotPath(),
    canImportGodot: fs.existsSync(path.join(godotPath(), "library.json")),
    secureStorage: secure(),
  };
}
async function pickPng() {
  const result = await dialog.showOpenDialog(window!, {
    title: "Choose a PNG image",
    filters: [{ name: "PNG images", extensions: ["png"] }],
    properties: ["openFile"],
  });
  return result.canceled ? null : result.filePaths[0];
}
async function clipboardPng() {
  const items = await clipboard.read();
  for (const item of items) {
    const type =
      item.types.find((x) => x === "image/png") ||
      item.types.find((x) => x.startsWith("image/"));
    if (type) {
      const blob = await item.getType(type);
      if (!("arrayBuffer" in blob)) continue;
      const bytes = Buffer.from(await blob.arrayBuffer());
      if (type === "image/png") return bytes;
      const image = nativeImage.createFromBuffer(bytes);
      if (!image.isEmpty()) return image.toPNG();
    }
  }
  return null;
}
async function command<K extends Command>(
  name: K,
  input: CommandMap[K]["input"],
): Promise<unknown> {
  if (switching && name !== "snapshot")
    throw Error("Wait for the library to finish opening.");
  // Payloads are checked again by each domain action; no arbitrary file or network API is exposed.
  if (input !== undefined && JSON.stringify(input).length > 190 * 1024 * 1024)
    throw Error("This action is too large.");
  const value = input as never;
  switch (name) {
    case "snapshot":
      return {
        library: store.data,
        settings: settings(),
        busy: studio.busy,
        error: studio.lastError || startupError,
        artReviews: artReviews?.list() || [],
        artReviewWarnings: artReviewError ? [artReviewError] : artReviews?.warnings || [],
      };
    case "createArtReview": {
      const result = reviewStore().create(input as CommandMap["createArtReview"]["input"], store.data);
      changed(); return result;
    }
    case "saveArtReview": {
      const result = reviewStore().save(input as CommandMap["saveArtReview"]["input"]);
      changed(); return result;
    }
    case "importArtReviews": {
      const reviews = reviewStore();
      const selected = await dialog.showOpenDialog(window!, { title: "Import art review set", properties: ["openFile"], filters: [{ name: "Art review JSON", extensions: ["json"] }] });
      if (selected.canceled) return undefined;
      if (reviews !== artReviews) throw Error("The library changed. Import the review set again in the intended library.");
      const file = selected.filePaths[0];
      if (fs.statSync(file).size > 120 * 1024 * 1024) throw Error("The review file exceeds 120 MB. Split it into smaller sets.");
      const result = reviews.importBytes(fs.readFileSync(file));
      changed(); return result;
    }
    case "exportArtReviews": {
      const reviews = reviewStore(), setId = (input as CommandMap["exportArtReviews"]["input"]).setId;
      const selected = await dialog.showSaveDialog(window!, { title: "Export review evidence and answers", defaultPath: "art-review-results.json", filters: [{ name: "Art review JSON", extensions: ["json"] }] });
      if (selected.canceled || !selected.filePath) return false;
      reviews.exportTo(setId, selected.filePath);
      return true;
    }
    case "createScene": {
      studio.ensureIdle();
      const scene = store.createScene(value, config.randomOptions);
      changed();
      if (scene.random_scene || scene.style_practice) {
        const session = store.data.style_sessions.find(
          (x) => x.scene_id === scene.id,
        );
        studio.generate({
          sceneId: scene.id,
          parentId: "",
          targets: config.weights,
          note: "",
          annotationIds: [],
          sessionId: session?.id,
        });
      }
      return scene.id;
    }
    case "createCreature": {
      studio.ensureIdle();
      const scene = store.createCreature(input as CommandMap["createCreature"]["input"], config.randomOptions);
      changed();
      if ((input as CommandMap["createCreature"]["input"]).random)
        studio.generate({ sceneId: scene.id, parentId: "", targets: config.creatureWeights, note: "", annotationIds: [] });
      return scene.id;
    }
    case "deriveCreature": {
      studio.ensureIdle();
      const p = input as CommandMap["deriveCreature"]["input"];
      const source = store.revision(p.revisionId);
      const scene = store.deriveCreature(p.revisionId, p.action);
      changed();
      studio.generate({ sceneId: scene.id, parentId: "", targets: source.targets, note: "", annotationIds: [] });
      return scene.id;
    }
    case "promoteCreatureFeatures": {
      studio.ensureIdle();
      const p = input as CommandMap["promoteCreatureFeatures"]["input"];
      store.promoteCreatureFeatures(p.sceneId, p.targets);
      config.creatureWeights = { ...config.creatureWeights, ...creatureFeatureValues(p.targets) };
      saveConfig();
      break;
    }
    case "updateScene": {
      const p = input as CommandMap["updateScene"]["input"];
      const scene = store.scene(p.id);
      if (typeof p.brief !== "string" || !Array.isArray(p.tags))
        throw Error("Invalid scene details.");
      store.commit(() => {
        scene.brief = p.brief;
        scene.tags = p.tags
          .map(String)
          .map((x) => x.trim())
          .filter(Boolean);
        scene.updated_at = now();
      });
      break;
    }
    case "saveDraft": {
      const p = input as CommandMap["saveDraft"]["input"];
      if (p.revisionId)
        store.saveDraft(
          p.sceneId,
          p.revisionId,
          p.targets,
          p.note,
          p.annotationIds,
          p.focusAnnotationId,
          p.controlChoices,
          p.includeStyleChanges,
          p.wallMode,
          p.controlScope,
        );
      else {
        const scene = store.scene(p.sceneId);
        store.commit(() => {
          scene.electron_initial_draft = {
            targets: store.normalizeTargets(p.sceneId, p.targets),
            note: p.note,
            control_choices: structuredClone(p.controlChoices || {}),
            include_style_changes: p.includeStyleChanges === true,
          };
        });
      }
      if (isCreature(store.scene(p.sceneId))) config.creatureWeights = persistentCreatureWeights(config.creatureWeights, normalizeCreatureWeights(p.targets));
      else config.weights = normalizeWeights(p.targets);
      saveConfig();
      break;
    }
    case "generate":
      return studio.generate(value);
    case "deriveTerrain":
    case "deriveWalls":
    case "derivePaths": {
      studio.ensureIdle();
      const p = input as CommandMap["deriveTerrain"]["input"];
      if (typeof p.guideData !== "string" || !p.guideData.startsWith("data:image/png;base64,") || p.guideData.length > 26 * 1024 * 1024)
        throw Error("The selection locator must be a PNG.");
      const scene = name === "deriveWalls" ? store.deriveWalls(p.revisionId, p.points, Buffer.from(p.guideData.slice(22), "base64"), p.description, p.regions)
        : name === "derivePaths" ? store.derivePaths(p.revisionId, p.points, Buffer.from(p.guideData.slice(22), "base64"), p.description, p.regions)
        : store.deriveTerrain(p.revisionId, p.points, Buffer.from(p.guideData.slice(22), "base64"), p.description, p.regions);
      studio.generate({ sceneId: scene.id, parentId: "", targets: config.weights, note: "", annotationIds: [] });
      return scene.id;
    }
    case "redrawLatest": {
      const p = input as CommandMap["redrawLatest"]["input"];
      const sceneId = typeof p === "string" ? p : p.sceneId;
      return studio.redrawLatest(sceneId, isCreature(store.scene(sceneId)) ? config.creatureWeights : undefined,
        typeof p === "string" ? undefined : p.sceneSampleIds);
    }
    case "retryJob":
      studio.runJob(String(input));
      break;
    case "recoverCorrectionReview":
      studio.recoverCorrectionReview(input as string);
      break;
    case "checkCorrections":
      studio.checkCorrections(String(input));
      break;
    case "recoverResult": {
      studio.ensureIdle();
      const recovered = store.recoverSavedResult(String(input));
      changed();
      return recovered.id;
    }
    case "cancel":
      studio.cancel();
      break;
    case "importPng": {
      studio.ensureIdle();
      const p = input as CommandMap["importPng"]["input"];
      const file = await pickPng();
      if (!file) return null;
      studio.ensureIdle();
      const creatureScene = isCreature(store.scene(p.sceneId));
      const artworkDraft = creatureScene ? store.data.refinement_drafts.find((draft) => draft.scene_id === p.sceneId && draft.revision_id === p.parentId) : undefined;
      const initialDraft = store.scene(p.sceneId).electron_initial_draft as { targets?: Weights } | undefined;
      const importTargets = creatureScene ? artworkDraft?.targets || (p.parentId
        ? { ...config.creatureWeights, ...creatureFeatureValues(store.revision(p.parentId).targets) }
        : initialDraft?.targets || config.creatureWeights) : config.weights;
      const job = p.jobId
        ? store.find("jobs", p.jobId)
        : studio.prepare({
            sceneId: p.sceneId,
            parentId: p.parentId,
            targets: importTargets,
            note: "Imported PNG",
            annotationIds: [],
          });
      if (job.scene_id !== p.sceneId)
        throw Error("This request belongs to another scene.");
      const revision = store.importResult(job.id, store.image(file));
      changed();
      return revision.id;
    }
    case "decide": {
      const p = input as CommandMap["decide"]["input"];
      studio.decide(p.revisionId, p.decision, p.score);
      break;
    }
    case "learnFromScores": {
      const p = input as CommandMap["learnFromScores"]["input"];
      studio.learnFromScores(p.id, !!p.intentionalReReview);
      break;
    }
    case "saveRandomOptions": {
      const next = validateRandomOptions(input);
      atomicJson(configPath, { ...config, randomOptions: next });
      config.randomOptions = next;
      changed();
      return true;
    }
    case "saveAppearance": {
      const appearance = normalizeAppearance(input);
      atomicJson(configPath, { ...config, appearance,
        libraryPath: persistedLibraryPath(config.libraryPath, runtimePaths.repositoryRoot) });
      config.appearance = appearance;
      changed();
      return true;
    }
    case "saveSettings": {
      const p = input as CommandMap["saveSettings"]["input"];
      if (p.apiKey !== undefined && typeof p.apiKey !== "string")
        throw Error("Invalid API key.");
      let nextKey = p.clearKey ? "" : p.apiKey?.trim() || key;
      if (/[\r\n]/.test(nextKey) || nextKey.toLowerCase().endsWith(".exe"))
        throw Error("Enter only the API key.");
      if (p.rememberKey && nextKey) {
        if (!secure())
          throw Error(
            "Secure storage is unavailable. Turn off Remember key to use it for this session.",
          );
        const encrypted = safeStorage.encryptString(nextKey);
        fs.mkdirSync(dataRoot, { recursive: true });
        const tmp = keyPath + "." + id() + ".tmp";
        fs.writeFileSync(tmp, encrypted, { flag: "wx" });
        fs.renameSync(tmp, keyPath);
      } else fs.rmSync(keyPath, { force: true });
      key = nextKey;
      config.rememberKey = !!p.rememberKey;
      saveConfig();
      break;
    }
    case "selectLibrary": {
      studio.ensureIdle();
      const result = await dialog.showOpenDialog(window!, {
        title: "Open or create a library folder",
        defaultPath: store.root,
        properties: ["openDirectory", "createDirectory"],
      });
      if (!result.canceled) {
        studio.ensureIdle();
        if (path.resolve(result.filePaths[0]) !== store.root)
          openStore(result.filePaths[0]);
      }
      break;
    }
    case "importGodot": {
      studio.ensureIdle();
      const result = await dialog.showOpenDialog(window!, {
        title: "Copy a Godot library into the new app",
        defaultPath: godotPath(),
        properties: ["openDirectory"],
      });
      if (result.canceled) return;
      studio.ensureIdle();
      switching = true;
      try {
        const source = path.resolve(result.filePaths[0]);
        migrate(
          JSON.parse(
            fs.readFileSync(path.join(source, "library.json"), "utf8"),
          ),
        );
        const target = path.join(dataRoot, "libraries", "godot-copy-" + id());
        if (target.toLowerCase().startsWith(source.toLowerCase() + path.sep))
          throw Error("Choose a library outside the new app data folder.");
        await fs.promises.cp(source, target, {
          recursive: true,
          errorOnExist: true,
          force: false,
          filter: (file) =>
            !path.basename(file).startsWith(".electron-library.lock") &&
            !file.endsWith(".tmp") &&
            !fs.lstatSync(file).isSymbolicLink(),
        });
        const manifest = path.join(target, "library.json");
        atomicJson(
          manifest,
          rebaseLibrary(
            migrate(JSON.parse(fs.readFileSync(manifest, "utf8"))),
            source,
            target,
          ),
        );
        if (fs.existsSync(manifest + ".bak"))
          atomicJson(
            manifest + ".bak",
            rebaseLibrary(
              migrate(JSON.parse(fs.readFileSync(manifest + ".bak", "utf8"))),
              source,
              target,
            ),
          );
        openStore(target);
      } finally {
        switching = false;
      }
      break;
    }
    case "exportPng": {
      const revision = store.revision(String(input)),
        scene = store.scene(revision.scene_id);
      const result = await dialog.showSaveDialog(window!, {
        title: "Export PNG and provenance",
        defaultPath: scene.title.replace(/[^\w -]/g, "") + ".png",
        filters: [{ name: "PNG image", extensions: ["png"] }],
      });
      if (result.canceled || !result.filePath) return null;
      return store.exportRevision(revision.id, result.filePath);
    }
    case "addReference": {
      studio.ensureIdle();
      const p = input as CommandMap["addReference"]["input"];
      const file = p.revisionId
        ? store.revision(p.revisionId).image_path
        : await pickPng();
      if (file) {
        studio.ensureIdle();
        store.addReference(p.sceneId, file, p.role);
      }
      break;
    }
    case "saveStyleAnchor": {
      studio.ensureIdle();
      const p = input as CommandMap["saveStyleAnchor"]["input"];
      const anchor = store.saveStyleAnchor(p.revisionId, p.bounds, p.topic, p.name, p.anchorNote);
      changed(); return anchor.id;
    }
    case "saveLearningStyleAnchor": {
      studio.ensureIdle();
      const p = input as CommandMap["saveLearningStyleAnchor"]["input"];
      const anchor = store.saveLearningStyleAnchor(p.sessionId, p.bounds, p.topic, p.name, p.anchorNote);
      changed(); return anchor.id;
    }
    case "updateStyleAnchor": {
      studio.ensureIdle();
      const p = input as CommandMap["updateStyleAnchor"]["input"];
      store.updateStyleAnchor(p.id, p.name, p.active);
      changed(); break;
    }
    case "removeStyleAnchor": {
      studio.ensureIdle();
      store.removeStyleAnchor(String(input));
      changed(); break;
    }
    case "removeReference": {
      const ref = store.find("references", String(input));
      if (!ref.scene_id)
        throw Error("The master style reference is preserved.");
      if (ref.role.startsWith("Source creature") && store.scene(ref.scene_id).creature?.source_revision_id)
        throw Error("The source creature reference preserves this asset's identity and alignment.");
      if (ref.role.startsWith("Selected terrain") && store.scene(ref.scene_id).terrain)
        throw Error("The selected terrain references preserve this texture's source material.");
      if (store.scene(ref.scene_id).paths && (ref.role.startsWith("Selected path") || ref.role.startsWith("Path connection layout")))
        throw Error("The selected path references preserve this sheet's material and connection layout.");
      if (store.scene(ref.scene_id).walls && (ref.role.startsWith("Selected wall") || ref.role.startsWith("Wall connection layout")))
        throw Error("The selected wall references preserve this sheet's material and connection layout.");
      store.commit(() => {
        ref.active = false;
        ref.deactivated_at = now();
      });
      break;
    }
    case "saveGuide": {
      studio.ensureIdle();
      const p = input as CommandMap["saveGuide"]["input"];
      if (p.restoreId) {
        const old = store.find("guides", p.restoreId);
        store.saveGuide(old.text, old.scope, old.scene_id, {
          restored_from_id: old.id,
        });
      } else store.saveGuide(p.text, p.scope, p.sceneId);
      break;
    }
    case "requestGuideRuleMerge": {
      const p = input as CommandMap["requestGuideRuleMerge"]["input"];
      return studio.requestGuideRuleMerge(p);
    }
    case "saveGuideRuleMerge": {
      const p = input as CommandMap["saveGuideRuleMerge"]["input"];
      const guideId = studio.saveGuideRuleMerge(p);
      changed();
      return guideId;
    }
    case "annotate": {
      studio.ensureIdle();
      const p = input as CommandMap["annotate"]["input"];
      if (!p.guideData.startsWith("data:image/png;base64,"))
        throw Error("The highlight guide must be a PNG.");
      const annotation = store.createAnnotation(
        p.sceneId,
        p.revisionId,
        p.points,
        p.comment,
        Buffer.from(p.guideData.slice(22), "base64"),
        p.targets,
        p.regions,
      );
      if (!["ready", "applied"].includes(annotation.status)) studio.analyzeAnnotation(annotation.id);
      return annotation.id;
    }
    case "analyzeAnnotation": {
      const p = input as CommandMap["analyzeAnnotation"]["input"];
      studio.analyzeAnnotation(p.id, p.answer);
      break;
    }
    case "editAnnotationInstruction": {
      const p = input as CommandMap["editAnnotationInstruction"]["input"];
      studio.editAnnotationInstruction(p.id, p.instruction);
      break;
    }
    case "rememberAnnotation": {
      const p = input as CommandMap["rememberAnnotation"]["input"];
      studio.rememberAnnotation(p.id);
      break;
    }
    case "applyAnnotation": {
      const p = input as CommandMap["applyAnnotation"]["input"];
      studio.applyAnnotation(p.id, p.undo, p.dismiss, p.includeOnly);
      break;
    }
    case "practiceFeedback": {
      const p = input as CommandMap["practiceFeedback"]["input"];
      studio.practiceFeedback(p.id, p.score, p.note, p.finish);
      break;
    }
    case "practiceDraft": {
      const p = input as CommandMap["practiceDraft"]["input"];
      const session = store.find("style_sessions", p.id);
      if (
        !Number.isInteger(p.score) ||
        p.score < 0 ||
        p.score > 10 ||
        typeof p.note !== "string"
      )
        throw Error("Invalid practice feedback.");
      store.commit(() => {
        session.draft_score = p.score;
        session.draft_note = p.note;
        session.draft_revision_id = session.current_revision_id;
      });
      break;
    }
    case "retryLearning": {
      const p = input as CommandMap["retryLearning"]["input"];
      studio.reviewGuide(p.kind, p.id, { intentionalReReview: p.kind === "scene" });
      break;
    }
    case "createLearning": {
      studio.ensureIdle();
      const p = input as CommandMap["createLearning"]["input"];
      const file = p.clipboard ? null : await pickPng();
      const bytes = p.clipboard
        ? await clipboardPng()
        : file
          ? store.image(file, 18 * 1024 * 1024)
          : null;
      if (!bytes?.length) {
        if (p.clipboard)
          throw Error("Copy image pixels to the clipboard first.");
        return null;
      }
      studio.ensureIdle();
      return studio.createLearning(
        bytes,
        file ? path.basename(file) : "Clipboard reference",
        p.module,
      );
    }
    case "discussReference": {
      const p = input as CommandMap["discussReference"]["input"];
      studio.discussReference(p.id, p.message, p.sample, p.retry);
      break;
    }
    case "applyLearning":
      studio.applyLearning(String(input));
      break;
    default:
      throw Error("Unknown application action.");
  }
  changed();
  return undefined;
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    window?.show();
    window?.focus();
  });
  app
    .whenReady()
    .then(async () => {
      fs.mkdirSync(dataRoot, { recursive: true });
      key = (process.env.OPENAI_API_KEY || "").trim();
      if (!key && config.rememberKey && fs.existsSync(keyPath))
        try {
          if (secure())
            key = safeStorage.decryptString(fs.readFileSync(keyPath));
        } catch {
          startupError =
            "The saved API key could not be unlocked. Enter it again in Settings.";
        }
      openStore(config.libraryPath);
      protocol.handle("art", async (request) => {
        try {
          const url = new URL(request.url);
          if (url.hostname !== "image")
            return new Response(null, { status: 404 });
          const file = path.resolve(decodeURIComponent(url.pathname.slice(1)));
          const reviewImage = artReviews?.imageBytes(file);
          if (reviewImage) return new Response(new Uint8Array(reviewImage), { headers: {
            "Content-Type": "image/png", "Cache-Control": "private, max-age=86400", "Access-Control-Allow-Origin": "*",
          } });
          const allowed = new Set<string>();
          for (const record of [
            ...store.data.revisions,
            ...store.data.references,
            ...store.data.annotations,
            ...store.data.jobs.flatMap((job) => job.references),
          ])
            for (const field of ["image_path", "thumbnail_path", "guide_path"])
              if (typeof record[field] === "string")
                allowed.add(path.resolve(String(record[field])));
          for (const session of store.data.learn_sessions) {
            allowed.add(path.resolve(session.reference_path));
            for (const message of session.messages)
              if (message.example_path)
                allowed.add(path.resolve(String(message.example_path)));
          }
          const real = fs.realpathSync(file),
            root = fs.realpathSync(store.root),
            relative = path.relative(root, real);
          if (
            !allowed.has(file) ||
            relative.startsWith("..") ||
            path.isAbsolute(relative)
          )
            return new Response(null, { status: 403 });
          if (fs.statSync(real).size > 128 * 1024 * 1024)
            return new Response(null, { status: 413 });
          return new Response(
            new Uint8Array(await fs.promises.readFile(real)),
            {
              headers: {
                "Content-Type": "image/png",
                "Cache-Control": "private, max-age=86400",
                "Access-Control-Allow-Origin": "*",
              },
            },
          );
        } catch {
          return new Response(null, { status: 404 });
        }
      });
      const rendererUrl = process.env.ELECTRON_RENDERER_URL;
      if (rendererUrl && rendererUrl !== "http://127.0.0.1:5173")
        throw Error("Invalid development address.");
      const html = path.join(__dirname, "renderer/index.html");
      const savedBounds = restoredWindowBounds();
      window = new BrowserWindow({
        ...(savedBounds || { width: 1600, height: 1050 }),
        minWidth: 1080,
        minHeight: 700,
        backgroundColor: "#131717",
        title: "Stronghold Art Studio",
        icon: path.join(
          app.isPackaged ? resources : path.resolve(__dirname, "../assets"),
          "icon.png",
        ),
        show: false,
        autoHideMenuBar: true,
        webPreferences: {
          preload: path.join(__dirname, "preload.cjs"),
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          webSecurity: true,
          webviewTag: false,
        },
      });
      if (process.platform === "win32" && app.isPackaged) {
        window.setAppDetails({
          appId: windowsAppId,
          relaunchCommand: `"${process.env.PORTABLE_EXECUTABLE_FILE || process.execPath}"`,
          relaunchDisplayName: "Stronghold Art Studio Next",
        });
      }
      window.on("resize", scheduleWindowStateSave);
      window.on("move", scheduleWindowStateSave);
      window.on("maximize", scheduleWindowStateSave);
      window.on("unmaximize", scheduleWindowStateSave);
      window.on("close", () => {
        if (windowStateSaveTimer) clearTimeout(windowStateSaveTimer);
        windowStateSaveTimer = undefined;
        saveWindowState();
      });
      if (config.windowMaximized) window.maximize();
      window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      window.webContents.on("will-navigate", (event) => event.preventDefault());
      window.webContents.session.setPermissionRequestHandler(
        (_contents, _permission, callback) => callback(false),
      );
      window.webContents.session.setPermissionCheckHandler(() => false);
      ipcMain.handle(
        "studio:command",
        async (event, name: Command, input: unknown) => {
          try {
            if (
              event.sender !== window?.webContents ||
              event.senderFrame !== window.webContents.mainFrame
            )
              throw Error("Unauthorized application frame.");
            const sender = event.senderFrame.url;
            if (
              rendererUrl
                ? !sender.startsWith(rendererUrl + "/")
                : fileURLToPath(sender) !== html
            )
              throw Error("Unauthorized application page.");
            return { ok: true, value: await command(name, input as never) };
          } catch (error) {
            return {
              ok: false,
              error: (error instanceof Error
                ? error.message
                : "The action could not be completed."
              ).replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]"),
            };
          }
        },
      );
      window.once("ready-to-show", () => window?.show());
      ipcMain.on("studio:flushed", (event, result) => {
        if (
          event.sender !== window?.webContents ||
          event.senderFrame !== window.webContents.mainFrame ||
          !closing
        )
          return;
        if (result?.ok) {
          closeAllowed = true;
          window?.close();
        } else {
          closing = false;
          dialog.showMessageBoxSync(window!, {
            type: "error",
            message: "Your draft could not be saved.",
            detail: String(
              result?.error || "Check your library folder and try again.",
            ),
          });
        }
      });
      window.on("close", (event) => {
        if (closeAllowed) return;
        event.preventDefault();
        if (closing) return;
        if (studio.busy) {
          const result = dialog.showMessageBoxSync(window!, {
            type: "question",
            buttons: ["Keep working", "Cancel request and close"],
            defaultId: 0,
            cancelId: 0,
            message: "An artwork request is still running.",
            detail:
              "Closing cancels local waiting. The provider may still process and bill the request. Your saved work will remain available.",
          });
          if (result === 0) return;
          studio.cancel();
        }
        closing = true;
        window?.webContents.send("studio:before-close");
      });
      if (rendererUrl) await window.loadURL(rendererUrl);
      else await window.loadFile(html);
    })
    .catch((error) => {
      dialog.showErrorBox(
        "Stronghold Art Studio",
        error instanceof Error ? error.message : String(error),
      );
      app.quit();
    });
}
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => store?.close());
