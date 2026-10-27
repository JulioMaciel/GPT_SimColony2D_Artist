import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Castle,
  Check,
  CircleCheck,
  CircleHelp,
  CircleX,
  ChevronRight,
  Copy,
  Columns2,
  Download,
  FolderOpen,
  ImagePlus,
  Images,
  LibraryBig,
  LayoutGrid,
  LoaderCircle,
  ListChecks,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
  Shuffle,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  WandSparkles,
  X,
  ChartNoAxesCombined,
} from "lucide-react";
import type {
  Annotation,
  Command,
  CommandMap,
  ControlChoice,
  Feedback,
  Guide,
  Job,
  LearningSession,
  NormalizedBounds,
  Point,
  Revision,
  Scene,
  Snapshot,
  StyleAnchorTopic,
  StyleSession,
  Weights,
} from "../shared/types";
import {
  CONTROLS,
  MAIN_MODEL,
  IMAGE_MODEL,
  normalizeWeights,
} from "../shared/art";
import { CreatureActions, CreatureGallery, NewCreature } from "./CreatureStudio";
import { RandomStudio } from "./RandomStudio";
import { SceneSamplePicker } from "./SceneSamplePicker";
import { SCENE_SAMPLES, SCENE_SAMPLE_ROLE, isEnvironmentScene } from "../shared/scene-samples";
import { isMasterReference, referencesForScene, sentDrawingReferences } from "../shared/reference-policy";
import { AppearancePanel } from "./AppearancePanel";
import { GuidanceContext, Help } from "./Help";
import { normalizeAppearance } from "../shared/appearance";
import { CreatureControls } from "./CreatureControls";
import { creatureFeatureValues } from "../shared/creature-features";
import { CREATURE_CONTROLS, isCreature, normalizeCreatureWeights, type CreatureInput, type StudioModule } from "../shared/creatures";
import { associateControlWithCorrections, defaultControlChoice } from "../shared/control-associations";
import { pendingControlRequests, CONTROL_BASELINE_CONTRACT } from "../main/control-outcomes";
import { correctionScope, inheritedWallMode, restoredControlSelection } from "../shared/refinement";
import { Viewer } from "./Viewer";
import { CorrectionProgressSummary, correctionStopDescription } from "./CorrectionProgressSummary";
import { ArtReviewWorkspace, CreateArtReviewDialog } from "./ArtReviewWorkspace";
import type { CreateArtReviewInput } from "../shared/art-reviews";
import { AssetLayoutPreview } from "./AssetLayoutPreview";
import { TERRAIN_CONTROL_KEYS } from "../shared/terrain";
import { WALL_CONTROL_KEYS } from "../shared/walls";
import { DirectionSliders } from "./DirectionSliders";
import { WallModePicker } from "./WallModePicker";
import { STYLE_ANCHOR_TOPICS, styleAnchorBounds } from "../shared/style-anchors";
import { annotationInstructionSource, branchAnnotations, includesAnnotation, uniqueAnnotations } from "../shared/annotations";
import { annotationLearningOutcome } from "../shared/annotation-learning";
import { latestGlobalGuide, sceneHasLatestGlobalGuide } from "../shared/guides";
import { learnedRuleKey } from "../shared/learned-rules";
import { ruleRepeatReport } from "../shared/rule-repeats";
import { correctionResultsForJob, MAX_AUTOMATIC_CORRECTIONS, refinementStrategy, reviewRequests, unresolvedCorrections } from "../shared/corrections";
import { hasOpposingWallControlChanges, usesWallSideTarget, wallTargetSpec, WALL_MODES, type WallMode } from "../shared/wall-target";
import {
  collectUsageLedger,
  summarizeUsage,
  usageCategoryLabel,
} from "../shared/usage";
import wallTargetUrl from "../../resources/references/north-south-wall-faces.png";
import cardinalWallTargetUrl from "../../resources/references/cardinal-wall-faces.png";
import thinFaceTargetUrl from "../../resources/references/two-face-wall-thin-faces.png";
import equalPlaneTargetUrl from "../../resources/references/two-face-wall-balanced.png";
import broadFaceTargetUrl from "../../resources/references/two-face-wall-broad-faces.png";
const wallModeTargetUrls: Record<WallMode, string> = { "thin-faces": thinFaceTargetUrl, balanced: equalPlaneTargetUrl, "broad-faces": broadFaceTargetUrl };
type Run = <K extends Command>(
  name: K,
  input: CommandMap[K]["input"],
) => Promise<CommandMap[K]["output"] | undefined>;
const Context = createContext<{
  snapshot: Snapshot;
  run: Run;
  notify: (text: string) => void;
}>(null!);
export const useStudio = () => useContext(Context);
const draftSaves = new Set<() => Promise<void>>();
const date = (text: string) =>
  new Date(text).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
const imageUrl = (file: string) => window.studio.imageUrl(file);
function IconButton({
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className="icon-button" {...props}>
      {children}
    </button>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={"modal " + (wide ? "wide" : "")}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <IconButton
          title="Close dialog"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X size={19} />
        </IconButton>
      </div>
      {children}
    </dialog>
  );
}
export function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [customizing, setCustomizing] = useState(false),
    [toast, setToast] = useState(""),
    [screen, setScreen] = useState("library"),
    [sceneId, setSceneId] = useState(""),
    [learningId, setLearningId] = useState(""),
    [reviewSetId, setReviewSetId] = useState(""),
    [reviewDraft, setReviewDraft] = useState<CreateArtReviewInput | null>(null),
    [newScene, setNewScene] = useState(false),
    [randomizer, setRandomizer] = useState<{ module: StudioModule; preset?: CreatureInput } | null>(null),
    [module, setModule] = useState<StudioModule>("scenes"),
    [creaturePreset, setCreaturePreset] = useState<CreatureInput | undefined>();
  const [samplePicker, setSamplePicker] = useState<{ initialIds: string[]; sceneTitle: string } | null>(null);
  const sampleChoice = useRef<((ids: string[] | undefined) => void) | null>(null);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const finishSampleChoice = useCallback((ids: string[] | undefined) => {
    const resolve = sampleChoice.current;
    sampleChoice.current = null;
    setSamplePicker(null);
    resolve?.(ids);
  }, []);
  useEffect(() => () => { sampleChoice.current?.(undefined); sampleChoice.current = null; }, []);
  const refreshCount = useRef(0),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    previousRoot = useRef("");
  const notify = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 9000);
  }, []);
  const refresh = useCallback(async () => {
    const count = ++refreshCount.current;
    try {
      const value = await window.studio.invoke("snapshot", undefined);
      if (count === refreshCount.current) {
        setSnapshot(value);
        if ((value as Snapshot & { error?: string }).error)
          notify(String((value as Snapshot & { error?: string }).error));
      }
    } catch (error) {
      notify((error as Error).message);
    }
  }, [notify]);
  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setTimeout>;
    const remove = window.studio.onChanged(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 35);
    });
    return () => {
      remove();
      clearTimeout(timer);
    };
  }, [refresh]);
  useEffect(
    () =>
      window.studio.onBeforeClose(async () => {
        for (const save of draftSaves) await save();
      }),
    [],
  );
  const run: Run = useCallback(
    async (name, input) => {
      try {
        const current = snapshotRef.current;
        const creation = name === "createScene" ? input as CommandMap["createScene"]["input"] : undefined;
        const generation = name === "generate" ? input as CommandMap["generate"]["input"] : undefined;
        const redraw = name === "redrawLatest" ? input as CommandMap["redrawLatest"]["input"] : undefined;
        const targetId = generation?.sceneId || (typeof redraw === "string" ? redraw : redraw?.sceneId);
        const target = current?.library.scenes.find((scene) => scene.id === targetId);
        if (creation && (creation.random || creation.practice) || isEnvironmentScene(target) && (generation && !generation.parentId || redraw)) {
          if (!current || current.busy) throw Error("Wait for the current request to finish before choosing scene samples.");
          if (sampleChoice.current) throw Error("Finish choosing samples for the current scene first.");
          const root = current.settings.libraryPath;
          const selected = await new Promise<string[] | undefined>((resolve) => {
            sampleChoice.current = resolve;
            setSamplePicker({ initialIds: target?.scene_sample_ids || [], sceneTitle: target?.title || creation?.title || (creation?.practice ? "drawing-style practice" : "this new scene") });
          });
          if (selected === undefined) return;
          if (snapshotRef.current?.settings.libraryPath !== root) throw Error("The library changed. Choose samples again in the current library.");
          input = (redraw ? { sceneId: targetId!, sceneSampleIds: selected } : { ...input as object, sceneSampleIds: selected }) as typeof input;
        }
        const result = await window.studio.invoke(name, input);
        await refresh();
        return result;
      } catch (error) {
        notify((error as Error).message);
      }
    },
    [notify, refresh],
  );
  useEffect(() => {
    if (!snapshot) return;
    const root = snapshot.settings.libraryPath;
    if (previousRoot.current !== root) {
      previousRoot.current = root;
      setSceneId("");
      setLearningId("");
      setReviewSetId("");
      setReviewDraft(null);
      setScreen("library");
    }
  }, [snapshot?.settings.libraryPath]);
  const appearance = useMemo(() => normalizeAppearance(snapshot?.settings.appearance), [snapshot?.settings.appearance]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = appearance.density;
    root.dataset.guidance = appearance.guidance;
    root.dataset.sidebar = appearance.sidebar;
    root.dataset.gallerySize = appearance.gallerySize;
    root.dataset.textSize = appearance.textSize;
  }, [appearance]);
  async function quickScene(practice = false, creaturePreset?: CreatureInput) {
    if (!practice) {
      setRandomizer({ module, preset: creaturePreset });
      return;
    }
    const id = await run("createScene", {
      title: "",
      brief: "",
      tags: [],
      aspect: "1536x1024",
      random: !practice,
      practice,
    });
    if (id) {
      setSceneId(id);
      setScreen("workspace");
    }
  }
  async function learn(clipboard = false) {
    const id = await run("createLearning", { clipboard, module });
    if (id) {
      setLearningId(id);
      setScreen("learn");
    }
  }
  if (!snapshot)
    return (
      <div className="loading-app">
        <Castle size={40} />
        <h2>Opening your studio</h2>
        {toast ? (
          <p className="error-text">{toast}</p>
        ) : (
          <LoaderCircle className="spin" />
        )}
      </div>
    );
  const scene = snapshot.library.scenes.find((x) => x.id === sceneId),
    busy = !!snapshot.busy;
  return (
    <Context.Provider value={{ snapshot, run, notify }}>
      <GuidanceContext.Provider value={appearance.guidance === "expanded"}>
      <div className="app-shell">
        <aside className="sidebar">
          <button className="brand" aria-label="Open library" title="Open library" onClick={() => setScreen("library")}>
            <span className="brand-icon">
              <Castle size={27} />
            </span>
            <span className="nav-text">
              STRONGHOLD<small>ART STUDIO</small>
            </span>
          </button>
          <div className="module-switch" aria-label="Studio module">{(["scenes", "creatures"] as const).map((value) => <button key={value} className={module === value ? "active" : ""} aria-label={value === "scenes" ? "Scenes" : "Creatures"} title={value === "scenes" ? "Scenes" : "Creatures"} aria-pressed={module === value} onClick={() => { setModule(value); setSceneId(""); setLearningId(""); setNewScene(false); setCreaturePreset(undefined); setScreen("library"); }}><span className="module-icon">{value === "scenes" ? <Images size={17} /> : <Sparkles size={17} />}</span><span className="nav-text">{value === "scenes" ? "Scenes" : "Creatures"}</span></button>)}</div>
          <div className="sidebar-actions">
            <button className="primary" aria-label={module === "creatures" ? "New creature" : "New scene"} title={module === "creatures" ? "New creature" : "New scene"} onClick={() => setNewScene(true)}>
              <Plus size={17} />
              <span className="nav-text">{module === "creatures" ? "New creature" : "New scene"}</span>
            </button>
            <button disabled={busy} aria-label={module === "creatures" ? "New random creature" : "New random scene"} title={module === "creatures" ? "New random creature" : "New random scene"} onClick={() => void quickScene()}>
              <Shuffle size={16} />
              <span className="nav-text">Random</span>
            </button>
          </div>
          <div className="nav-label">WORKSPACE</div>
          <nav>
            <button
              className={
                ["library", "workspace"].includes(screen) ? "selected" : ""
              }
              onClick={() => setScreen("library")}
              aria-label={module === "creatures" ? "Creature library" : "Scene library"}
              title={module === "creatures" ? "Creature library" : "Scene library"}
            >
              <LibraryBig size={18} />
              <span className="nav-text">Library</span>
              <span className="count">{snapshot.library.scenes.filter((s) => isCreature(s) === (module === "creatures")).length}</span>
            </button>
            <button
              className={screen === "learn" ? "selected" : ""}
              onClick={() => setScreen("learn")}
              aria-label="Learn from reference" title="Learn from reference"
            >
              <MessageSquare size={18} />
              <span className="nav-text">References</span>
            </button>
            {module === "scenes" && <>
              <button className={screen === "layout" ? "selected" : ""} aria-label="Combined layout preview" title="Combined layout preview" onClick={() => setScreen("layout")}>
                <LayoutGrid size={18} />
                <span className="nav-text">Layout preview</span>
              </button>
              <button className={screen === "batch-learning" ? "selected" : ""} aria-label="Learn from selected scores" title="Learn from selected scores" onClick={() => setScreen("batch-learning")}>
                <ListChecks size={18} />
                <span className="nav-text">Score learning</span>
              </button>
            </>}
            <button
              className={screen === "guide" ? "selected" : ""}
              onClick={() => setScreen("guide")}
              aria-label="Art guide" title="Art guide"
            >
              <BookOpen size={18} />
              <span className="nav-text">Art guide</span>
            </button>
            <button className={screen === "reviews" ? "selected" : ""} aria-label="Reviews" title="Reviews" onClick={() => setScreen("reviews")}>
              <Columns2 size={18} /><span className="nav-text">Reviews</span>
              <span className="count">{(snapshot.artReviews || []).reduce((total, set) => total + set.cases.filter(item => !item.judgments.length).length, 0)}</span>
            </button>
            <button
              className={screen === "usage" ? "selected" : ""}
              onClick={() => setScreen("usage")}
              aria-label="Usage" title="Usage"
            >
              <ChartNoAxesCombined size={18} />
              <span className="nav-text">Usage</span>
            </button>
          </nav>
          {module === "scenes" && <button
            className="sidebar-practice"
            disabled={busy}
            onClick={() => void quickScene(true)}
            aria-label="Practice drawing style" title="Practice drawing style"
          >
            <WandSparkles size={16} />
            <span className="nav-text">Style practice</span>
          </button>}
          <div className="sidebar-bottom">
            <span className="local-status">
              <i />
              Local library
            </span>
            <button
              className={screen === "settings" ? "selected" : ""}
              onClick={() => setScreen("settings")}
              aria-label="Settings" title="Settings"
            >
              <Settings2 size={17} />
              <span className="nav-text">Settings</span>
            </button>
          </div>
        </aside>
        <main className="main-shell">
          <header className="topbar">
            <div className="topbar-context">
              <IconButton title={appearance.sidebar === "icons" ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={appearance.sidebar === "icons" ? "Expand sidebar" : "Collapse sidebar"}
                onClick={() => void run("saveAppearance", { ...appearance, sidebar: appearance.sidebar === "icons" ? "labels" : "icons" })}>
                {appearance.sidebar === "icons" ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              </IconButton>
              <span className="topbar-mark">
                <Castle size={15} />
              </span>
              <span>STUDIO</span>
              <ChevronRight size={14} />
              <strong>
                {screen === "workspace"
                  ? scene?.title || "Scene workspace"
                  : screen === "learn"
                    ? "Reference learning"
                    : screen === "layout"
                      ? "Combined layout preview"
                      : screen === "batch-learning"
                        ? "Learn from selected scores"
                    : screen === "guide"
                      ? "Art guide"
                      : screen === "reviews"
                        ? "Reviews"
                      : screen === "usage"
                        ? "Usage"
                        : screen === "settings"
                          ? "Settings"
                          : module === "creatures" ? "Creature library" : "Scene library"}
              </strong>
            </div>
            <div className="topbar-right">
              <IconButton title="Customize workspace" aria-label="Customize workspace" onClick={() => setCustomizing(true)}>
                <Settings2 size={17} />
              </IconButton>
              {snapshot.busy ? (
                <>
                  <LoaderCircle className="spin" size={15} />
                  <span>{snapshot.busy.label}</span>
                  <button
                    className="quiet"
                    onClick={() => void run("cancel", undefined)}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span
                    className={
                      "status-dot " +
                      (snapshot.settings.hasKey ? "ready" : "")
                    }
                  />
                  <button
                    className="quiet"
                    onClick={() => setScreen("settings")}
                  >
                    {snapshot.settings.hasKey
                      ? "Luna connected"
                      : "Connect API key"}
                  </button>
                </>
              )}
            </div>
          </header>
          {screen === "library" && module === "scenes" && (
            <Gallery
              onOpen={(id) => {
                setSceneId(id);
                setScreen("workspace");
              }}
              onNew={() => setNewScene(true)}
              onRandom={() => void quickScene()}
            />
          )}
          {screen === "library" && module === "creatures" && <CreatureGallery onOpen={(id) => { setSceneId(id); setScreen("workspace"); }} onNew={(preset) => { setCreaturePreset(preset); setNewScene(true); }} onRandom={(preset) => void quickScene(false, preset)} />}
          {screen === "workspace" && scene && (
            <Workspace
              key={scene.id}
              scene={scene}
              onBack={() => setScreen("library")}
              onOpen={(id) => { setSceneId(id); setScreen("workspace"); }}
              onReview={setReviewDraft}
            />
          )}
          {screen === "learn" && (
            <LearningScreen
              module={module}
              selectedId={learningId}
              onSelect={setLearningId}
              onNew={() => void learn()}
              onPaste={() => void learn(true)}
            />
          )}
          {screen === "layout" && module === "scenes" && <AssetLayoutPreview
            scenes={snapshot.library.scenes.filter((item) => !isCreature(item))}
            revisions={snapshot.library.revisions.filter((item) => !isCreature(snapshot.library.scenes.find((sceneItem) => sceneItem.id === item.scene_id)))}
          />}
          <BatchScoreLearningScreen active={screen === "batch-learning" && module === "scenes"} />
          {screen === "guide" && <GuideScreen key={module} module={module} sceneId={scene?.id || ""} />}
          {screen === "reviews" && <ArtReviewWorkspace snapshot={snapshot} run={run} notify={notify} initialSetId={reviewSetId}
            onSelectSet={setReviewSetId} onCreate={() => setReviewDraft({ revisionA: "", revisionB: "", title: "", request: "" })} />}
          {screen === "usage" && <UsageScreen />}
          {screen === "settings" && <SettingsScreen onCreated={(id) => { setSceneId(id); setScreen("workspace"); }} />}
        </main>
      </div>
      {reviewDraft && <CreateArtReviewDialog library={snapshot.library} initial={reviewDraft} run={run}
        onClose={() => setReviewDraft(null)} onCreated={id => { setReviewDraft(null); setReviewSetId(id); setScreen("reviews"); }} />}
      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          <IconButton title="Dismiss notification" onClick={() => setToast("")}>
            <X size={15} />
          </IconButton>
        </div>
      )}
      {newScene && module === "scenes" && (
        <NewScene
          onClose={() => setNewScene(false)}
          onCreated={(id) => {
            setNewScene(false);
            setSceneId(id);
            setScreen("workspace");
          }}
        />
      )}
      {newScene && module === "creatures" && <NewCreature preset={creaturePreset} onClose={() => { setNewScene(false); setCreaturePreset(undefined); }} onCreated={(id) => { setNewScene(false); setCreaturePreset(undefined); setSceneId(id); setScreen("workspace"); }} />}
      {randomizer && <RandomStudio module={randomizer.module} preset={randomizer.preset} onClose={() => setRandomizer(null)} onCreated={(id) => { setRandomizer(null); setSceneId(id); setScreen("workspace"); }} />}
      {customizing && <Modal title="Workspace appearance" onClose={() => setCustomizing(false)}><AppearancePanel /></Modal>}
      {samplePicker && <SceneSamplePicker {...samplePicker} onChoose={finishSampleChoice} onCancel={() => finishSampleChoice(undefined)} />}
      </GuidanceContext.Provider>
    </Context.Provider>
  );
}
function Gallery({
  onOpen,
  onNew,
  onRandom,
}: {
  onOpen: (id: string) => void;
  onNew: () => void;
  onRandom: () => void;
}) {
  const { snapshot } = useStudio(),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all");
  const { busy } = snapshot;
  const library = { ...snapshot.library, scenes: snapshot.library.scenes.filter((s) => !isCreature(s)), revisions: snapshot.library.revisions.filter((r) => !isCreature(snapshot.library.scenes.find((s) => s.id === r.scene_id))) };
  const scenes = [...library.scenes]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .filter(
      (scene) =>
        `${scene.title} ${scene.tags.join(" ")}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (filter === "all" ||
          (filter === "kept" && scene.accepted_revision_id) ||
          (filter === "practice" && scene.style_practice)),
    );
  return (
    <div className="page gallery-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR CREATIVE WORKSPACE</span>
          <h1>
            Scene library<span className="heading-dot">.</span>
          </h1>
          <Help summary="About this library"><p>
            Explore a world. Refine its details. Find your drawing language.
          </p></Help>
        </div>
        <button className="primary" onClick={onNew}>
          <Plus size={17} />
          New scene
        </button>
      </div>
      <div className="library-summary">
        <div>
          <strong>{library.scenes.length.toString().padStart(2, "0")}</strong>
          <span>Scenes</span>
        </div>
        <div>
          <strong>
            {library.revisions.length.toString().padStart(2, "0")}
          </strong>
          <span>Saved versions</span>
        </div>
        <div>
          <strong>
            {library.scenes
              .filter((x) => x.accepted_revision_id)
              .length.toString()
              .padStart(2, "0")}
          </strong>
          <span>Kept scenes</span>
        </div>
        <div className="summary-note">
          <span className="tiny-symbol">✧</span>
          <span>
            Every version is a branch worth exploring.
            <small>Original artwork stays in your local library.</small>
          </span>
        </div>
      </div>
      <div className="gallery-controls">
        <div className="tabs">
          {[
            ["all", "All scenes"],
            ["kept", "Kept"],
            ["practice", "Style practice"],
          ].map(([value, label]) => (
            <button
              key={value}
              className={filter === value ? "active" : ""}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="search-field">
          <Search size={16} />
          <input
            placeholder="Search scenes or tags"
            aria-label="Search scenes or tags"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      {scenes.length ? (
        <div className="scene-grid">
          {scenes.map((scene) => {
            const versions = library.revisions.filter(
                (x) => x.scene_id === scene.id,
              ),
              cover =
                versions.find((x) => x.id === scene.accepted_revision_id) ||
                versions.at(-1),
              session = library.style_sessions.find(
                (x) => x.scene_id === scene.id,
              );
            return (
              <button
                className="scene-card"
                key={scene.id}
                onClick={() => onOpen(scene.id)}
              >
                <div className="scene-cover">
                  {cover ? (
                    <img
                      src={imageUrl(cover.thumbnail_path || cover.image_path)}
                      alt={scene.title}
                      loading="lazy"
                    />
                  ) : (
                    <div className="empty-cover">
                      <Images size={35} />
                      <span>Ready for a first image</span>
                    </div>
                  )}
                  <span
                    className={
                      "scene-badge " +
                      (scene.accepted_revision_id ? "kept" : "")
                    }
                  >
                    {scene.accepted_revision_id ? (
                      <>
                        <Check size={12} />
                        Kept
                      </>
                    ) : scene.style_practice ? (
                      "Style practice"
                    ) : (
                      "In progress"
                    )}
                  </span>
                  <span className="version-count">
                    {versions.length}{" "}
                    {versions.length === 1 ? "version" : "versions"}
                  </span>
                </div>
                <div className="scene-info">
                  <div>
                    <h3>{scene.title}</h3>
                    <ArrowUpRight size={16} />
                  </div>
                  <p>{scene.brief || "An unwritten corner of your world."}</p>
                  <div className="card-bottom">
                    <span>
                      {scene.tags
                        .slice(0, 2)
                        .map((tag) => `#${tag}`)
                        .join("  ") || "No tags yet"}
                    </span>
                    <time>{date(scene.updated_at)}</time>
                  </div>
                  {session && !session.status.startsWith("completed") && (
                    <span className="resume-text">
                      Resume practice
                      <ChevronRight size={12} />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
          {!query.trim() && filter === "all" && (
            <button className="scene-card new-scene-card" onClick={onNew}>
              <span className="create-scene-mark">
                <Plus size={22} />
              </span>
              <strong>Make another world</strong>
              <span>
                Start with a scene brief or let the studio surprise you.
              </span>
              <span className="create-scene-link">
                Create a scene <ArrowUpRight size={15} />
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className="empty-library">
          <div className="empty-library-illustration">
            <Castle size={64} />
            <span className="corner tl" />
            <span className="corner tr" />
            <span className="corner bl" />
            <span className="corner br" />
          </div>
          <span className="eyebrow">AN EMPTY CANVAS, A WHOLE WORLD</span>
          <h2>Your first scene starts with an idea.</h2>
          <p>
            Describe a dark medieval setting or let the studio choose one.
            <br />
            Each image, refinement, and decision stays saved here.
          </p>
          <div className="row">
            <button className="primary" onClick={onNew}>
              <Plus size={16} />
              Create a scene
            </button>
            <button disabled={!!busy} onClick={onRandom}>
              <Shuffle size={16} />
              Surprise me
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface ScoreCandidate {
  feedback: Feedback;
  scene: Scene;
  revision: Revision;
}
interface ScoreBatchOutcome {
  feedbackId: string;
  sceneTitle: string;
  status: "completed" | "completed_no_change" | "failed" | "skipped" | "needs_attention";
  summary: string;
  requests: number;
  inputTokens: number | null;
  outputTokens: number | null;
}
interface ScoreBatchRun {
  id: string;
  feedbackIds: string[];
  currentIndex: number;
  status: "running" | "completed";
  outcomes: ScoreBatchOutcome[];
}

const SCORE_BATCH_LIMIT = 8;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const learningRuns = (feedback: Feedback | undefined) => Array.isArray(feedback?.guide_learning_runs)
  ? feedback!.guide_learning_runs as Record<string, unknown>[] : [];

function BatchScoreLearningScreen({ active }: { active: boolean }) {
  const { snapshot } = useStudio();
  const [selected, setSelected] = useState<string[]>([]);
  const [batch, setBatch] = useState<ScoreBatchRun | null>(null);
  const worker = useRef("");
  const candidates = useMemo(() => {
    const values: ScoreCandidate[] = [];
    for (const scene of snapshot.library.scenes.filter((item) => !isCreature(item) && !!item.accepted_revision_id)) {
      const revision = snapshot.library.revisions.find((item) => item.id === scene.accepted_revision_id);
      if (!revision) continue;
      const feedback = snapshot.library.feedback.filter((item) => item.scene_id === scene.id && item.revision_id === revision.id && item.decision === "accepted" && item.score > 0)
        .sort((a, b) => a.created_at.localeCompare(b.created_at)).at(-1);
      if (feedback) values.push({ feedback, scene, revision });
    }
    return values.sort((a, b) => b.feedback.created_at.localeCompare(a.feedback.created_at));
  }, [snapshot.library]);
  const candidateById = useMemo(() => new Map(candidates.map((item) => [item.feedback.id, item])), [candidates]);
  const eligibleCandidates = useMemo(() => candidates.filter(({ feedback }) => !["updating", "failed"].includes(String(feedback.guide_learning_status || "not_started"))), [candidates]);
  const eligibleIds = useMemo(() => new Set(eligibleCandidates.map((item) => item.feedback.id)), [eligibleCandidates]);

  useEffect(() => {
    if (!batch || batch.status !== "running" || worker.current === batch.id) return;
    worker.current = batch.id;
    const feedbackIds = [...batch.feedbackIds];
    void (async () => {
      const outcomes: ScoreBatchOutcome[] = [];
      for (let index = 0; index < feedbackIds.length; index++) {
        const feedbackId = feedbackIds[index];
        const candidate = candidateById.get(feedbackId);
        if (!candidate) continue;
        let before: Snapshot;
        try {
          before = await window.studio.invoke("snapshot", undefined);
          while (before.busy) { await pause(500); before = await window.studio.invoke("snapshot", undefined); }
          const oldFeedback = before.library.feedback.find((item) => item.id === feedbackId);
          const oldRunCount = learningRuns(oldFeedback).length;
          const seenRequests = new Set(collectUsageLedger(before.library).entries.map((entry) => entry.key));
          await window.studio.invoke("learnFromScores", { id: feedbackId });
          let after = await window.studio.invoke("snapshot", undefined);
          while (after.busy) { await pause(500); after = await window.studio.invoke("snapshot", undefined); }
          const currentFeedback = after.library.feedback.find((item) => item.id === feedbackId);
          const runs = learningRuns(currentFeedback);
          const latest = runs.at(-1);
          const newEntries = collectUsageLedger(after.library).entries.filter((entry) => !seenRequests.has(entry.key) && ["score_learning", "reusable_rule_check"].includes(entry.category));
          const usage = summarizeUsage(newEntries);
          const status = String(currentFeedback?.guide_learning_status || "");
          const resultStatus: ScoreBatchOutcome["status"] = runs.length === oldRunCount ? "skipped"
            : status === "completed" ? "completed"
              : status === "completed_no_change" ? "completed_no_change"
                : status === "failed" ? "failed" : "needs_attention";
          outcomes.push({ feedbackId, sceneTitle: candidate.scene.title, status: resultStatus,
            summary: resultStatus === "skipped" ? "No new request: this evidence has already been reviewed against the current guide."
              : String(latest?.summary || currentFeedback?.guide_learning_error || (resultStatus === "completed_no_change" ? "The guide stayed unchanged." : "Review finished.")),
            requests: usage.requestCount, inputTokens: usage.responseUsage.inputTokens, outputTokens: usage.responseUsage.outputTokens });
        } catch (error) {
          outcomes.push({ feedbackId, sceneTitle: candidate.scene.title, status: "failed", summary: (error as Error).message,
            requests: 0, inputTokens: null, outputTokens: null });
        }
        setBatch((current) => current?.id === batch.id ? { ...current, currentIndex: index + 1, outcomes: [...outcomes] } : current);
      }
      setBatch((current) => current?.id === batch.id ? { ...current, currentIndex: feedbackIds.length, status: "completed", outcomes } : current);
    })();
  }, [batch?.id, batch?.status, candidateById]);

  const toggle = (id: string) => setSelected((current) => current.includes(id)
    ? current.filter((item) => item !== id)
    : current.length >= SCORE_BATCH_LIMIT ? current : [...current, id]);
  const startBatch = () => {
    const feedbackIds = selected.filter((id) => eligibleIds.has(id));
    if (!feedbackIds.length || snapshot.busy || batch?.status === "running") return;
    setBatch({ id: crypto.randomUUID(), feedbackIds, currentIndex: 0, status: "running", outcomes: [] });
  };
  const totalUsage = (batch?.outcomes || []).reduce((sum, item) => ({
    requests: sum.requests + item.requests,
    input: sum.input === null || item.inputTokens === null ? null : sum.input + item.inputTokens,
    output: sum.output === null || item.outputTokens === null ? null : sum.output + item.outputTokens,
  }), { requests: 0, input: 0 as number | null, output: 0 as number | null });

  return <div className="page score-batch-page" style={{ display: active ? "block" : "none" }}>
    <div className="page-heading"><div><span className="eyebrow">EXPLICIT, SEQUENTIAL REVIEW</span><h1>Learn from selected scores<span className="heading-dot">.</span></h1>
      <Help summary="About score learning"><p>Select kept scene versions with saved style scores. Each selection reviews that version and its parent history against the current guide.</p></Help></div></div>
    <div className="score-batch-note">The action can use paid text requests and may update the shared art guide. The studio reviews one score at a time, records request usage, and skips evidence already reviewed against the current guide. Failed requests are not retried automatically.</div>
    <div className="score-batch-controls">
      <span>{selected.length} of {SCORE_BATCH_LIMIT} selected</span>
      <button disabled={!eligibleCandidates.length || !!snapshot.busy || batch?.status === "running"} onClick={() => setSelected(selected.length === Math.min(eligibleCandidates.length, SCORE_BATCH_LIMIT) ? [] : eligibleCandidates.slice(0, SCORE_BATCH_LIMIT).map((item) => item.feedback.id))}>
        {selected.length === Math.min(eligibleCandidates.length, SCORE_BATCH_LIMIT) && selected.length > 0 ? "Clear selection" : "Select first eligible scores"}
      </button>
      <button className="primary" disabled={!selected.length || !!snapshot.busy || batch?.status === "running"} onClick={startBatch}>
        {batch?.status === "running" ? "Reviewing selected scores…" : `Review ${selected.length} selected ${selected.length === 1 ? "score" : "scores"}`}
      </button>
    </div>
    {candidates.length ? <div className="score-candidate-list">{candidates.map(({ feedback, scene, revision }) => {
      const status = String(feedback.guide_learning_status || "not_started");
      const disabled = ["updating", "failed"].includes(status) || batch?.status === "running" || !!snapshot.busy;
      return <label className={`score-candidate${selected.includes(feedback.id) ? " selected" : ""}`} key={feedback.id}>
        <input type="checkbox" checked={selected.includes(feedback.id)} disabled={disabled || (!selected.includes(feedback.id) && selected.length >= SCORE_BATCH_LIMIT)} onChange={() => toggle(feedback.id)} />
        <img src={imageUrl(revision.thumbnail_path || revision.image_path)} alt="" />
        <span className="score-candidate-copy"><strong>{scene.title}</strong><small>Kept version · style score {feedback.score}/10</small></span>
        <span className={`score-candidate-status ${status}`}>{status === "not_started" ? "Ready" : status.replaceAll("_", " ")}</span>
        {status === "failed" && <small className="score-candidate-warning">Retry this review directly from the scene workspace.</small>}
      </label>;
    })}</div> : <div className="empty-library"><h2>No scored kept scenes yet.</h2><p>Keep a refined scene with a style score, then review it here.</p></div>}
    {batch && <section className="score-batch-results" aria-live="polite"><div className="score-batch-results-heading"><h2>{batch.status === "running" ? `Progress · ${Math.min(batch.currentIndex + 1, batch.feedbackIds.length)} of ${batch.feedbackIds.length}` : "Batch results"}</h2>
      <span>{totalUsage.requests} recorded requests · {totalUsage.input === null ? "input unavailable" : `${totalUsage.input.toLocaleString()} input tokens`} · {totalUsage.output === null ? "output unavailable" : `${totalUsage.output.toLocaleString()} output tokens`}</span></div>
      {batch.outcomes.map((item) => <article className="score-batch-result" key={item.feedbackId}><strong>{item.sceneTitle}</strong><span className={`score-candidate-status ${item.status}`}>{item.status.replaceAll("_", " ")}</span><p>{item.summary}</p></article>)}
      {batch.status === "completed" && <button onClick={() => setBatch(null)}>Clear results</button>}
    </section>}
  </div>;
}

function NewScene({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { run } = useStudio(),
    [title, setTitle] = useState(""),
    [brief, setBrief] = useState(""),
    [tags, setTags] = useState(""),
    [aspect, setAspect] = useState("1536x1024"),
    [saving, setSaving] = useState(false);
  return (
    <Modal title="Create a new scene" onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          const id = await run("createScene", {
            title,
            brief,
            tags: tags.split(/[\s,]+/).map((x) => x.replace(/^#/, "")),
            aspect,
          });
          setSaving(false);
          if (id) onCreated(id);
        }}
      >
        <label>
          Scene name
          <input
            autoFocus
            required
            maxLength={200}
            placeholder="e.g. The old abbey"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Scene brief
          <textarea
            rows={5}
            placeholder="Describe the setting, architecture, materials, and mood…"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
          />
        </label>
        <p className="field-help">
          Use @scene-slug or #tag to include a uniquely matching kept scene as a
          reference.
        </p>
        <div className="form-grid">
          <label>
            Tags
            <input
              placeholder="ruins, forest, stone"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </label>
          <label>
            Image format
            <select value={aspect} onChange={(e) => setAspect(e.target.value)}>
              <option value="1536x1024">Landscape · 1536 × 1024</option>
              <option value="1024x1024">Square · 1024 × 1024</option>
              <option value="1024x1536">Portrait · 1024 × 1536</option>
            </select>
          </label>
        </div>
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={saving || !title.trim()}>
            {saving ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Plus size={16} />
            )}
            Create scene
          </button>
        </div>
      </form>
    </Modal>
  );
}
function GenerationProgress({ job, busy }: { job: Job; busy?: NonNullable<Snapshot["busy"]> }) {
  const [clock, setClock] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const started = busy?.request?.startedAt ?? Date.parse(job.generation_started_at || job.created_at);
  const elapsed = Number.isFinite(started) ? Math.max(0, Math.floor((clock - started) / 1000)) : 0;
  return <>
    {busy?.request?.kind === "text" && busy.label.startsWith("Checking") && job.generated_at && "Your image is saved. "}
    {busy?.progress || "Preparing the next step…"} · {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")} elapsed{busy?.request ? " in this step" : ""}.
    {elapsed >= 30 && busy?.request && ` ${busy.request.kind === "image" ? "Image requests" : "This step"} stop${busy.request.kind === "image" ? "" : "s"} waiting after ${Math.ceil(busy.request.timeoutMs / 1000)} seconds. You can also cancel now.`}
  </>;
}

function Workspace({ scene, onBack, onOpen, onReview }: { scene: Scene; onBack: () => void; onOpen: (id: string) => void; onReview: (input: CreateArtReviewInput) => void }) {
  const { snapshot, run, notify } = useStudio(),
    { library, busy } = snapshot;
  const revisions = library.revisions.filter((x) => x.scene_id === scene.id),
    session = library.style_sessions.find((x) => x.scene_id === scene.id);
  const [selected, setSelected] = useState(
      session?.current_revision_id ||
        scene.accepted_revision_id ||
        revisions.at(-1)?.id ||
        "",
    ),
    [pendingJob, setPendingJob] = useState(""),
    [highlight, setHighlight] = useState<{
      points: Point[];
      guide: string;
      regions: NormalizedBounds[];
    } | null>(null),
    [comment, setComment] = useState(""),
    [highlightAction, setHighlightAction] = useState<"correction" | "terrain" | "paths" | "walls" | "anchor">("correction"),
    [terrainDescription, setTerrainDescription] = useState(""),
    [pathDescription, setPathDescription] = useState(""),
    [wallDescription, setWallDescription] = useState(""),
    [anchorTopic, setAnchorTopic] = useState<StyleAnchorTopic>("wall"),
    [anchorName, setAnchorName] = useState(""),
    [anchorNote, setAnchorNote] = useState(""),
    [extractingTerrain, setExtractingTerrain] = useState(false),
    [savingHighlight, setSavingHighlight] = useState(false),
    [showPrompt, setShowPrompt] = useState(false),
    [scoreModal, setScoreModal] = useState(false),
    [score, setScore] = useState(0),
    [details, setDetails] = useState(false),
    [instructionFocusId, setInstructionFocusId] = useState(""),
    [reviewOpen, setReviewOpen] = useState(() => {
      try { return localStorage.getItem("stronghold.ai-review.visible") !== "false"; }
      catch { return true; }
    });
  const highlightSubmitting = useRef(false);
  const revision = revisions.find((x) => x.id === selected),
    parent = library.revisions.find((x) => x.id === revision?.parent_id),
    scoreFeedback = revision?.status === "accepted"
      ? library.feedback.filter((item) => item.revision_id === revision.id && item.decision === "accepted" && item.score > 0).at(-1)
      : undefined;
  const scoreLearningRuns = (scoreFeedback?.guide_learning_runs || []) as Record<string, unknown>[],
    latestScoreLearningRun = scoreLearningRuns.at(-1),
    scoreLearningStatus = scoreFeedback?.guide_learning_status || "not_started",
    scoreLearningSummary = typeof latestScoreLearningRun?.summary === "string" ? latestScoreLearningRun.summary : "";
  const previousLength = useRef(revisions.length);
  useEffect(() => {
    if (revisions.length > previousLength.current) {
      setSelected(revisions.at(-1)?.id || "");
    }
    previousLength.current = revisions.length;
  }, [revisions.length]);
  useEffect(() => {
    const job = library.jobs.find((x) => x.id === pendingJob);
    if (job?.result_revision_id) {
      let current = job;
      const visited = new Set([job.id]);
      while (current.automatic_correction?.next_job_id) {
        const next = library.jobs.find((x) => x.id === current.automatic_correction?.next_job_id);
        if (!next?.result_revision_id || visited.has(next.id)) break;
        visited.add(next.id);
        current = next;
      }
      setSelected(current.result_revision_id);
      if (!busy) setPendingJob("");
    }
  }, [library.jobs, pendingJob, busy]);
  const jobs = library.jobs.filter(
    (x) =>
      x.scene_id === scene.id &&
      !x.result_revision_id &&
      x.state !== "archived",
  );
  const annotations = library.annotations.filter(
    (x) => x.revision_id === revision?.id && x.status !== "dismissed",
  );
  const selectedJob = library.jobs.find((x) => x.id === revision?.job_id);
  const hasReview = !!selectedJob && reviewRequests(selectedJob).length > 0;
  return (
    <div className="workspace">
      <div className="workspace-heading">
        <div className="row">
          <IconButton title="Back to library" onClick={onBack}>
            <ArrowLeft size={19} />
          </IconButton>
          <div>
            <span className="eyebrow">
              {session ? "DRAWING STYLE PRACTICE" : scene.walls ? "TILED WALLS · 64 × 64 TILES" : scene.paths ? "TILED PATHS · 64 × 64 TILES" : scene.terrain ? "SEAMLESS TERRAIN · 1024 × 1024" : scene.creature?.kind === "monster" ? "MONSTER WORKSPACE · N / E / S" : isCreature(scene) ? "CREATURE WORKSPACE · N / E / S" : "SCENE WORKSPACE"}
            </span>
            <h1>{scene.title}</h1>
          </div>
          <span className="status-tag">{revision?.status || "New scene"}</span>
        </div>
        <div className="row">
          {hasReview && <button className={reviewOpen ? "active" : ""}
            aria-expanded={reviewOpen} aria-controls="ai-review-panel"
            onClick={() => {
              setReviewOpen(!reviewOpen);
              try { localStorage.setItem("stronghold.ai-review.visible", String(!reviewOpen)); } catch { /* The toggle remains usable. */ }
            }}>
            <ListChecks size={16} />{reviewOpen ? "Hide AI review" : "Show AI review"}
          </button>}
          <button onClick={() => setDetails(true)}>
            <MoreHorizontal size={16} />
            {isCreature(scene) ? "Creature details" : "Scene details"}
          </button>
          <button disabled={!revision} onClick={() => setShowPrompt(true)}>
            <BookOpen size={15} />
            Prompt
          </button>
          <button
            disabled={!revision}
            onClick={async () => {
              if (revision) {
                const file = await run("exportPng", revision.id);
                if (file) notify("Exported PNG, provenance, and prompt.");
              }
            }}
          >
            <Download size={15} />
            Export PNG
          </button>
        </div>
      </div>
      {isCreature(scene) && <CreatureActions scene={scene} revision={revision} onOpen={onOpen} />}
      {isEnvironmentScene(scene) && (selectedJob || scene.scene_sample_ids !== undefined) && <p className="scene-sample-summary">
        Scene samples: {(() => {
          const ids = selectedJob ? selectedJob.references.filter((ref) => ref.role === SCENE_SAMPLE_ROLE).map((ref) => ref.sample_id) : scene.scene_sample_ids || [];
          return SCENE_SAMPLES.filter((sample) => ids.includes(sample.id)).map((sample) => `${sample.number}. ${sample.title}`).join(" · ") || "None (baseline)";
        })()}. {revision ? "Refinements reuse this version's selection." : "Choose samples when you generate."}
      </p>}
      {scene.terrain && <div className="terrain-notice">
        <span>Game terrain · repeats horizontally and vertically. Use Repeat preview to inspect the joins.</span>
        <button className="quiet" onClick={() => onOpen(scene.terrain!.source_scene_id)}>Open source scene</button>
      </div>}
      {scene.paths && <div className="terrain-notice">
        <span>16 connected 64 × 64 tiles · transparent 256 × 256 PNG · straights, corners, junctions and ends. Use Connections preview to inspect the joins.</span>
        <button className="quiet" onClick={() => onOpen(scene.paths!.source_scene_id)}>Open source scene</button>
      </div>}
      {scene.walls && <div className="terrain-notice">
        <span>16 connected 64 × 64 wall tiles · transparent 256 × 256 PNG · square corners, junctions, end caps and a pillar. Use Connections preview to inspect the joins.</span>
        <button className="quiet" onClick={() => onOpen(scene.walls!.source_scene_id)}>Open source scene</button>
      </div>}
      <div className={`workspace-columns${session ? " practice-columns" : ""}${hasReview ? " review-available" : ""}${hasReview && reviewOpen ? " has-review" : ""}`}>
        <div className="workspace-images">
          <Viewer
            revision={revision}
            parent={parent}
            annotations={annotations}
            disabled={!!busy}
            tileable={!!scene.terrain}
            pathSheet={!!scene.paths}
            wallSheet={!!scene.walls}
            onHighlight={
              session
                ? undefined
                : (points, guide, regions) => {
                    setHighlight({ points, guide, regions });
                    setComment("");
                    setTerrainDescription("");
                    setPathDescription("");
                    setWallDescription("");
                    setAnchorName("");
                    setAnchorNote("");
                    setAnchorTopic("wall");
                    setHighlightAction("correction");
                  }
            }
          />
          {jobs.map((job) => (
            <div
              className={
                "job-notice " +
                (job.state === "generation_failed" ? "failed" : "")
              }
              key={job.id}
            >
              <div>
                {job.state === "generating" ? (
                  <LoaderCircle className="spin" size={18} />
                ) : (
                  <RefreshCw size={18} />
                )}
                <div className="job-notice-copy">
                  <strong>
                    {job.state === "generating"
                      ? busy?.id === job.id ? `${busy.label}…` : "Generating your image…"
                      : job.state === "generation_failed"
                        ? "Image request needs attention"
                        : "Saved request"}
                  </strong>
                  <small>
                    {job.state === "generating"
                      ? <GenerationProgress job={job} busy={busy?.id === job.id ? busy : undefined} />
                      : job.generation_error || "The request and references are saved in your library."}
                  </small>
                  {!!reviewRequests(job).length && <CorrectionProgressSummary job={job} compact />}
                </div>
              </div>
              {job.state === "generating" && busy?.id === job.id && (
                <button onClick={() => void run("cancel", undefined)}>
                  <X size={14} /> Cancel request
                </button>
              )}
              {job.state !== "generating" && (
                <div className="row">
                  {job.saved_result_available && <button disabled={!!busy} onClick={async () => {
                    const recoveredId = await run("recoverResult", job.id); if (recoveredId) setSelected(recoveredId);
                  }}>
                    Recover saved image
                  </button>}
                  <button
                    disabled={!!busy}
                    onClick={() =>
                      void run("importPng", {
                        sceneId: scene.id,
                        parentId: job.parent_id,
                        jobId: job.id,
                      })
                    }
                  >
                    <Upload size={14} />
                    Import result
                  </button>
                  <button
                    disabled={!!busy}
                    onClick={() => void run("retryJob", job.id)}
                  >
                    Retry request
                  </button>
                </div>
              )}
            </div>
          ))}
          {selectedJob?.usage && !reviewRequests(selectedJob).length && (
            <div className="usage-inline">
              {Number(selectedJob.usage.input_tokens || 0).toLocaleString()}{" "}
              input tokens ·{" "}
              {Number(selectedJob.usage.output_tokens || 0).toLocaleString()}{" "}
              output tokens ·{" "}
              {typeof selectedJob.cost_usd_estimate === "number"
                ? `$${selectedJob.cost_usd_estimate.toFixed(4)} estimated`
                : "Cost unavailable"}
            </div>
          )}
        </div>
        {hasReview && reviewOpen && selectedJob && <aside id="ai-review-panel" className="ai-review-panel" aria-label="AI review">
          <CorrectionCheck key={selectedJob.id} job={selectedJob}
            revisionNumber={revisions.findIndex((item) => item.id === revision?.id) + 1}
            onEditInstruction={setInstructionFocusId} onGenerated={setPendingJob} />
        </aside>}
        <aside className="version-history-panel">
          <div className="history-heading">
            <span className="eyebrow">
              VERSION HISTORY{" "}
              <b>{revisions.length.toString().padStart(2, "0")}</b>
            </span>
            <Help summary="About versions"><p>Refine any version to create a new branch.</p></Help>
          </div>
          <div className="revision-strip">
            {revisions.map((item, index) => (
              <button
                className={
                  "revision-card " + (item.id === selected ? "selected" : "")
                }
                key={item.id}
                onClick={() => setSelected(item.id)}
              >
                <img
                  src={imageUrl(item.thumbnail_path || item.image_path)}
                  alt={`Version ${index + 1}`}
                />
                <span>
                  <strong>V{index + 1}</strong>
                  <span className={"revision-status " + item.status}>
                    {item.status === "accepted" ? (
                      <Check size={12} />
                    ) : item.status === "rejected" ? (
                      <X size={12} />
                    ) : null}
                    {item.status}
                  </span>
                </span>
                <small>
                  {item.parent_id
                    ? `From V${revisions.findIndex((x) => x.id === item.parent_id) + 1}`
                    : index === 0 ? "First image" : "Fresh drawing"}
                </small>
              </button>
            ))}
            {!revisions.length && (
              <p className="muted">
                Your generated and imported images will appear here.
              </p>
            )}
          </div>
        </aside>
        {session ? (
          <aside className="refinement-panel">
            <PracticePanel session={session} revision={revision} />
          </aside>
        ) : (
            <RefinementPanel
              key={selected || "initial"}
              scene={scene}
              revision={revision}
              onGenerated={setPendingJob}
              instructionFocusId={instructionFocusId}
              onInstructionFocused={() => setInstructionFocusId("")}
            />
        )}
      </div>
      {revision && !session && (
        <div className="decision-bar">
          <span>
            <strong>
              {revision.status === "accepted"
                ? "A kept version of this world."
                : revision.status === "rejected"
                  ? "This version is discarded and preserved."
                  : "Does this version move the scene forward?"}
            </strong>
            <small className="optional-copy">
              Every choice and original image stays in your library.
            </small>
            {scoreFeedback && <small role="status">
              {scoreLearningStatus === "updating"
                ? "Reviewing the selected score and its parent history…"
                : scoreLearningStatus === "failed"
                  ? `Score learning failed: ${scoreFeedback.guide_learning_error || "Retry when ready."}`
                  : scoreLearningStatus === "completed_no_change"
                    ? `Score review complete; the guide was unchanged.${scoreLearningSummary ? ` ${scoreLearningSummary}` : ""}`
                    : scoreLearningStatus === "completed"
                      ? `Score review complete.${scoreLearningSummary ? ` ${scoreLearningSummary}` : ""}`
                      : "Your score is saved. Learn from it when you are ready."}
            </small>}
          </span>
          <div className="row">
            {parent && <button onClick={() => onReview({ revisionA: parent.id, revisionB: revision.id,
              title: `Review · ${scene.title}`, request: [selectedJob?.note, ...(selectedJob?.annotation_snapshots || []).map(item => item.comment)].filter(Boolean).join("\n\n") || scene.brief })}>
              <Columns2 size={16} />Review comparison
            </button>}
            <button
              disabled={!!busy || revision.status === "rejected"}
              onClick={() =>
                void run("decide", {
                  revisionId: revision.id,
                  decision: "rejected",
                })
              }
            >
              <X size={16} />
              Discard
            </button>
            <button
              disabled={!!busy || revision.status === "accepted"}
              className="primary"
              onClick={() => {
                if (revision.parent_id) {
                  setScore(0);
                  setScoreModal(true);
                } else
                  void run("decide", {
                    revisionId: revision.id,
                    decision: "accepted",
                  });
              }}
            >
              <Check size={16} />
              Keep version
            </button>
            {scoreFeedback && <button
              disabled={!!busy || scoreLearningStatus === "updating"}
              onClick={() => {
                if (scoreLearningStatus === "failed")
                  void run("retryLearning", { kind: "scene", id: scoreFeedback.id });
                else
                  void run("learnFromScores", {
                    id: scoreFeedback.id,
                    intentionalReReview: scoreLearningStatus.startsWith("completed"),
                  });
              }}
            >
              {scoreLearningStatus === "failed"
                ? "Retry score learning"
                : scoreLearningStatus.startsWith("completed")
                  ? "Review scores again"
                  : scoreLearningStatus === "updating"
                    ? "Reviewing scores…"
                    : "Learn from scores"}
            </button>}
          </div>
        </div>
      )}
      {highlight && (
        <Modal
          title={highlightAction === "anchor" ? "Save a style anchor" : highlightAction === "walls" ? "Draw tiled walls" : highlightAction === "paths" ? "Draw tiled paths" : highlightAction === "terrain" ? "Draw seamless terrain" : "Describe the highlighted issue"}
          onClose={() => setHighlight(null)}
        >
          {!isCreature(scene) && <div className="highlight-actions" role="group" aria-label="Highlighted region action">
            <button type="button" className={highlightAction === "correction" ? "active" : ""} onClick={() => setHighlightAction("correction")}>Correct this region</button>
            <button type="button" className={highlightAction === "terrain" ? "active" : ""} onClick={() => setHighlightAction("terrain")}>Draw seamless terrain</button>
            <button type="button" className={highlightAction === "paths" ? "active" : ""} onClick={() => setHighlightAction("paths")}>Draw tiled paths</button>
            <button type="button" className={highlightAction === "walls" ? "active" : ""} onClick={() => setHighlightAction("walls")}>Draw tiled walls</button>
            <button type="button" className={highlightAction === "anchor" ? "active" : ""} onClick={() => setHighlightAction("anchor")}>Save as style anchor</button>
          </div>}
          <img className="highlight-preview" src={highlight.guide} alt="Highlighted source region" />
          <p className="muted">
            {highlightAction === "anchor" ? "Save a clean crop from this generated PNG as a global style reference. It makes no provider request. The crop must be 768 pixels or smaller on each side." : highlightAction === "walls" ? "Turn the highlighted wall into 16 connecting 64 × 64 tiles on a transparent 256 × 256 PNG sheet. Includes straight runs, square corners, T junctions, a cross junction, end caps and an isolated pillar. Walls have a narrow top cap, visible side faces and matching centered 32-pixel-wide connections." : highlightAction === "paths" ? "Turn the highlighted path into 16 connecting 64 × 64 tiles on a transparent 256 × 256 PNG sheet. Includes straights, corners, T junctions, crossroads, dead ends and an isolated piece, with matching centered 32-pixel-wide connections." : highlightAction === "terrain" ? "Turn the highlighted ground material into a separate, seamless 1024 × 1024 PNG for your game. The selected material fills the tile; scene objects are left out." : "Luna checks the full image for clear matches. Say “only this region” if the correction should stay local."}
          </p>
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (!revision) return;
              if (highlightAction === "anchor") {
                if (extractingTerrain) return;
                const bounds = styleAnchorBounds(highlight.points);
                if (!bounds) { notify("Select a clear region for the style anchor."); return; }
                setExtractingTerrain(true);
                try {
                  const id = await run("saveStyleAnchor", { revisionId: revision.id, bounds, topic: anchorTopic,
                    name: anchorName, anchorNote });
                  if (id) { setHighlight(null); notify("Saved the clean crop as a global style anchor. No provider request was made."); }
                } finally { setExtractingTerrain(false); }
                return;
              }
              if (highlightAction !== "correction") {
                if (extractingTerrain) return;
                setExtractingTerrain(true);
                try {
                  const id = await run(highlightAction === "walls" ? "deriveWalls" : highlightAction === "paths" ? "derivePaths" : "deriveTerrain", { revisionId: revision.id, points: highlight.points, regions: highlight.regions, guideData: highlight.guide, description: highlightAction === "walls" ? wallDescription : highlightAction === "paths" ? pathDescription : terrainDescription });
                  if (id) { setHighlight(null); onOpen(id); }
                } finally { setExtractingTerrain(false); }
                return;
              }
              if (highlightSubmitting.current) return;
              highlightSubmitting.current = true;
              setSavingHighlight(true);
              try {
              const draft = library.refinement_drafts.find(
                (x) => x.revision_id === revision.id,
              );
              const result = await run("annotate", {
                sceneId: scene.id,
                revisionId: revision.id,
                points: highlight.points,
                regions: highlight.regions,
                guideData: highlight.guide,
                comment,
                targets: draft?.targets || (isCreature(scene) ? { ...snapshot.settings.creatureWeights, ...creatureFeatureValues(revision.targets) } : snapshot.settings.weights),
              });
              if (result) setHighlight(null);
              } finally { highlightSubmitting.current = false; setSavingHighlight(false); }
            }}
          >
            {highlightAction === "anchor" ? <>
              <label>Topic
                <select value={anchorTopic} onChange={(event) => setAnchorTopic(event.target.value as StyleAnchorTopic)}>
                  {STYLE_ANCHOR_TOPICS.map((topic) => <option key={topic} value={topic}>{topic[0].toUpperCase() + topic.slice(1)}</option>)}
                </select>
              </label>
              <label>Anchor name
                <input autoFocus required maxLength={80} value={anchorName} onChange={(event) => setAnchorName(event.target.value)} placeholder="e.g. Catacombs wall run" />
              </label>
              <label>Optional anchor note
                <textarea rows={3} maxLength={500} value={anchorNote} onChange={(event) => setAnchorNote(event.target.value)}
                  placeholder="Add a specific style detail to preserve." />
              </label>
            </> : <label>
              {highlightAction === "walls" ? "Wall description (optional)" : highlightAction === "paths" ? "Path description (optional)" : highlightAction === "terrain" ? "Terrain description (optional)" : "Your comment"}
              <textarea
                autoFocus
                required={highlightAction === "correction"}
                maxLength={highlightAction !== "correction" ? 4000 : undefined}
                rows={4}
                value={highlightAction === "walls" ? wallDescription : highlightAction === "paths" ? pathDescription : highlightAction === "terrain" ? terrainDescription : comment}
                onChange={(e) => highlightAction === "walls" ? setWallDescription(e.target.value) : highlightAction === "paths" ? setPathDescription(e.target.value) : highlightAction === "terrain" ? setTerrainDescription(e.target.value) : setComment(e.target.value)}
                placeholder={highlightAction === "walls" ? "e.g. The weathered stone wall, with the same masonry, cap and side-face shading." : highlightAction === "paths" ? "e.g. The worn cobblestone path, with the same stone sizes and muted colors." : highlightAction === "terrain" ? "e.g. The dark grass inside the highlight, with the same colors and fine texture." : "What should change in the highlighted example?"}
              />
            </label>}
            <div className="modal-actions">
              <button type="button" onClick={() => setHighlight(null)}>
                Cancel
              </button>
              <button className="primary" disabled={!!busy || savingHighlight || extractingTerrain || (highlightAction === "correction" && !comment.trim()) || (highlightAction === "anchor" && !anchorName.trim())}>
                <Sparkles size={16} />
                {highlightAction === "anchor" ? "Save style anchor" : highlightAction === "walls" ? "Generate 64 × 64 wall tiles" : highlightAction === "paths" ? "Generate 64 × 64 path tiles" : highlightAction === "terrain" ? "Generate 1024 × 1024 texture" : "Review with Luna"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {showPrompt && (
        <Modal
          title="Frozen generation prompt"
          wide
          onClose={() => setShowPrompt(false)}
        >
          <pre className="prompt-text">{revision?.prompt}</pre>
          <div className="modal-actions">
            <button
              onClick={() => {
                void navigator.clipboard
                  .writeText(revision?.prompt || "")
                  .then(() => notify("Prompt copied."))
                  .catch(() => notify("Select the prompt text to copy it."));
              }}
            >
              <Copy size={15} />
              Copy prompt
            </button>
            <button onClick={() => setShowPrompt(false)}>Close</button>
          </div>
        </Modal>
      )}
      {scoreModal && revision && (
        <Modal
          title="How close is the drawing style?"
          onClose={() => setScoreModal(false)}
        >
          <p className="muted">
            Score this kept version. You can choose “Learn from scores” afterward to review this version and its parent history.
          </p>
          <Score value={score} onChange={setScore} />
          <div className="modal-actions">
            <button onClick={() => setScoreModal(false)}>Cancel</button>
            <button
              className="primary"
              disabled={!score || !!busy}
              onClick={async () => {
                await run("decide", {
                  revisionId: revision.id,
                  decision: "accepted",
                  score,
                });
                setScoreModal(false);
              }}
            >
              Keep version
            </button>
          </div>
        </Modal>
      )}
      {details && (
        <SceneDetails scene={scene} onClose={() => setDetails(false)} />
      )}
    </div>
  );
}
function SceneDetails({
  scene,
  onClose,
}: {
  scene: Scene;
  onClose: () => void;
}) {
  const { run } = useStudio(),
    [brief, setBrief] = useState(scene.brief),
    [tags, setTags] = useState(scene.tags.join(", "));
  return (
    <Modal title={isCreature(scene) ? "Creature details" : "Scene details"} onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await run("updateScene", {
            id: scene.id,
            brief,
            tags: tags.split(/[\s,]+/).map((x) => x.replace(/^#/, "")),
          });
          onClose();
        }}
      >
        <label>
          {isCreature(scene) ? "Creature brief" : "Scene brief"}
          <textarea
            rows={7}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
          />
        </label>
        <label>
          Tags
          <input value={tags} onChange={(e) => setTags(e.target.value)} />
        </label>
        <p className="field-help">
          Format: {scene.paths || scene.walls ? "256 × 256 transparent PNG · 16 tiles at 64 × 64" : scene.aspect}. Saved generation prompts remain unchanged.
        </p>
        <div className="modal-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary">Save details</button>
        </div>
      </form>
    </Modal>
  );
}
function Score({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="score-control">
      <div className="score-buttons">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((score) => (
          <button
            aria-label={`Score ${score}`}
            className={score === value ? "selected" : ""}
            key={score}
            onClick={() => onChange(score)}
            type="button"
          >
            {score}
          </button>
        ))}
      </div>
      <div>
        <span>Needs a new direction</span>
        <span>Exactly the style</span>
      </div>
    </div>
  );
}
function PracticePanel({
  session,
  revision,
}: {
  session: StyleSession;
  revision?: Revision;
}) {
  const { snapshot, run, notify } = useStudio(),
    [score, setScore] = useState(session.draft_score || 0),
    [note, setNote] = useState(session.draft_note || "");
  const current = session.current_revision_id === revision?.id,
    complete = session.status.startsWith("completed"),
    dirty = useRef(false),
    latest = useRef({ score, note });
  latest.current = { score, note };
  useEffect(() => {
    setScore(session.draft_score || 0);
    setNote(session.draft_note || "");
    dirty.current = false;
  }, [session.current_revision_id]);
  const savePractice = useRef(async () => {});
  savePractice.current = async () => {
    if (!dirty.current) return;
    const value = latest.current;
    await window.studio.invoke("practiceDraft", { id: session.id, ...value });
    if (latest.current === value) dirty.current = false;
  };
  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(() => {
      void savePractice.current().catch((error) => notify(error.message));
    }, 300);
    return () => clearTimeout(timer);
  }, [score, note]);
  useEffect(() => {
    const save = () => savePractice.current();
    draftSaves.add(save);
    return () => {
      draftSaves.delete(save);
      void save().catch((error) => notify(error.message));
    };
  }, [session.id]);
  return (
    <>
      <div className="panel-heading">
        <span className="eyebrow">
          ITERATION {session.revision_ids.length || 1}
        </span>
        <h2>
          {complete ? "A style lesson, saved." : "Train your drawing style."}
        </h2>
        <p>
          Keep the setting fixed. Let each score guide the drawing language.
        </p>
      </div>
      <div className="practice-setting">
        <span>FIXED SETTING</span>
        <strong>{session.biome}</strong>
      </div>
      {revision && (
        <>
          <label className="label-title">Drawing style score</label>
          <Score
            value={score}
            onChange={(value) => {
              dirty.current = true;
              setScore(value);
            }}
          />
          <label>
            Optional note
            <textarea
              rows={4}
              placeholder="What should the next version do differently?"
              value={note}
              disabled={complete}
              onChange={(e) => {
                dirty.current = true;
                setNote(e.target.value);
              }}
            />
          </label>
        </>
      )}
      {!current && revision && (
        <p className="field-help">
          Select the latest version to score and continue.
        </p>
      )}
      {session.generation_error && (
        <p className="error-text">{session.generation_error}</p>
      )}
      <PreferenceReviewNotice owner={session} />
      {session.guide_update_error && (
        <>
          <p className="error-text">{session.guide_update_error}</p>
          <button
            disabled={!!snapshot.busy}
            onClick={() =>
              void run("retryLearning", { kind: "practice", id: session.id })
            }
          >
            Retry guide learning
          </button>
        </>
      )}
      {complete ? (
        <p className="success-note">
          <Check size={17} />
          {session.status === "completed"
            ? "Reusable style preferences were saved to the global guide."
            : "Practice finished. No new reusable preference was supported."}
        </p>
      ) : (
        <div className="practice-actions">
          <button
            className="primary"
            disabled={
              !!snapshot.busy ||
              !current ||
              !score ||
              !["awaiting_feedback", "refining", "generation_failed"].includes(
                session.status,
              )
            }
            onClick={() => {
              dirty.current = false;
              void run("practiceFeedback", {
                id: session.id,
                score,
                note,
                finish: false,
              });
            }}
          >
            <Sparkles size={16} />
            Generate next version
          </button>
          <button
            disabled={
              !!snapshot.busy ||
              !current ||
              !score ||
              !["awaiting_feedback", "refining", "generation_failed"].includes(
                session.status,
              )
            }
            onClick={() => {
              dirty.current = false;
              void run("practiceFeedback", {
                id: session.id,
                score,
                note,
                finish: true,
              });
            }}
          >
            <Check size={16} />
            Finish practice
          </button>
        </div>
      )}
      <div className="panel-divider" />
      <span className="eyebrow">SCORES SO FAR</span>
      <div className="score-history">
        {session.feedback.map((item) => (
          <div key={item.revision_id}>
            <span>Version {item.iteration}</span>
            <strong>
              {item.score}
              <small>/10</small>
            </strong>
            {item.note && <p>{item.note}</p>}
          </div>
        ))}
        {!session.feedback.length && (
          <p className="muted">Your first score starts the conversation.</p>
        )}
      </div>
    </>
  );
}
function RefinementPanel({
  scene,
  revision,
  onGenerated,
  instructionFocusId,
  onInstructionFocused,
}: {
  scene: Scene;
  revision?: Revision;
  onGenerated: (jobId: string) => void;
  instructionFocusId: string;
  onInstructionFocused: () => void;
}) {
  const { snapshot, run, notify } = useStudio(),
    { library, busy, settings } = snapshot;
  const creature = isCreature(scene), normalize = creature ? normalizeCreatureWeights : normalizeWeights;
  const moduleWeights = creature ? settings.creatureWeights || {} : settings.weights;
  const draft = library.refinement_drafts.find(
      (x) => x.revision_id === revision?.id,
    ),
    revisionJob = revision ? library.jobs.find((job) => job.result_revision_id === revision.id) : undefined,
    initial = scene.electron_initial_draft as
      { note?: string; targets?: Weights; control_choices?: Record<string, ControlChoice>; include_style_changes?: boolean } | undefined;
  const revisionTargets = revision ? {
    ...moduleWeights,
    ...revision.targets,
    ...Object.fromEntries((revisionJob?.deferred_controls || []).map((control) => [control.control_key, control.to_value])),
  } : undefined;
  const annotations = branchAnnotations(library, scene.id, revision?.id || "");
  const restoredScope = correctionScope(annotations.filter(includesAnnotation), draft?.focus_annotation_id);
  const restoredSelection = restoredControlSelection(draft, revisionJob, restoredScope);
  const [targets, setTargets] = useState<Weights>(
      normalize(draft?.targets || revisionTargets || initial?.targets || moduleWeights),
    ),
    [note, setNote] = useState(draft?.note || initial?.note || ""),
    [focus, setFocus] = useState(draft?.focus_annotation_id || ""),
    [controlChoices, setControlChoices] = useState<Record<string, ControlChoice>>(
      revision ? restoredSelection.choices : initial?.control_choices || {},
    ),
    [includeStyleChanges, setIncludeStyleChanges] = useState<boolean>(revision ? restoredSelection.includeAll : initial?.include_style_changes || false),
    [useCleanCrops, setUseCleanCrops] = useState(false),
    [targetedCreatureRepair, setTargetedCreatureRepair] = useState(false),
    [runParallelChecks, setRunParallelChecks] = useState(isEnvironmentScene(scene)),
    [wallMode, setWallMode] = useState<WallMode | "">(draft?.wall_mode ?? inheritedWallMode(revisionJob, library.jobs)),
    [tab, setTab] = useState("direction"),
    [role, setRole] = useState("Style"),
    [referenceScene, setReferenceScene] = useState("");
  const currentScope = correctionScope(annotations.filter(includesAnnotation), focus);
  const priorScope = useRef(currentScope);
  useEffect(() => {
    if (priorScope.current === currentScope) return;
    priorScope.current = currentScope;
    dirty.current = true;
    setControlChoices(Object.fromEntries(pendingControlRequests(creature ? "creatures" : "scenes", targets, revision, revisionJob, library.jobs)
      .map((control) => [control.control_key, "defer"])));
    setIncludeStyleChanges(false);
  }, [currentScope]);
  const baseline = useRef(normalize(moduleWeights)),
    dirty = useRef(false),
    latest = useRef({ targets, note, focus, ids: draft?.annotation_ids || [], controlChoices, includeStyleChanges, wallMode, controlScope: currentScope });
  latest.current = { targets, note, focus, ids: draft?.annotation_ids || [], controlChoices, includeStyleChanges, wallMode, controlScope: currentScope };
  const draftVersion = JSON.stringify([
    draft?.note,
    draft?.targets,
    draft?.annotation_ids,
    draft?.focus_annotation_id,
    JSON.stringify(draft?.control_choices || {}),
    draft?.include_style_changes,
    draft?.wall_mode,
    draft?.control_scope,
  ]);
  useEffect(() => {
    if (!dirty.current && draft) {
      setTargets(normalize(draft.targets));
      setNote(draft.note);
      setFocus(draft.focus_annotation_id || "");
      setControlChoices(restoredSelection.choices);
      setIncludeStyleChanges(restoredSelection.includeAll);
      setWallMode(draft.wall_mode ?? inheritedWallMode(revisionJob, library.jobs));
    }
  }, [draftVersion]);
  useEffect(() => {
    if (!instructionFocusId) return;
    if (tab !== "highlights") {
      setTab("highlights");
      return;
    }
    const frame = requestAnimationFrame(() => {
      const instruction = document.getElementById(`correction-instruction-${instructionFocusId}`) as HTMLTextAreaElement | null;
      if (!instruction) return;
      instruction.scrollIntoView({ behavior: "smooth", block: "center" });
      instruction.focus();
      onInstructionFocused();
    });
    return () => cancelAnimationFrame(frame);
  }, [tab, instructionFocusId]);
  const saveRefinement = useRef(async () => {});
  saveRefinement.current = async () => {
    if (!dirty.current) return;
    const value = latest.current;
    await window.studio.invoke("saveDraft", {
      sceneId: scene.id,
      revisionId: revision?.id || "",
      targets: value.targets,
      note: value.note,
      annotationIds: value.ids,
      focusAnnotationId: value.focus,
      controlChoices: value.controlChoices,
      includeStyleChanges: value.includeStyleChanges,
      wallMode: value.wallMode,
      controlScope: value.controlScope,
    });
    if (latest.current === value) dirty.current = false;
  };
  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(() => {
      void saveRefinement.current().catch((error) => notify(error.message));
    }, 300);
    return () => clearTimeout(timer);
  }, [targets, note, focus, controlChoices, includeStyleChanges, wallMode, currentScope]);
  useEffect(() => {
    const save = () => saveRefinement.current();
    draftSaves.add(save);
    return () => {
      draftSaves.delete(save);
      void save().catch((error) => notify(error.message));
    };
  }, [scene.id, revision?.id]);
  const refs = referencesForScene(library.references, scene),
    sentRefs = sentDrawingReferences(revisionJob),
    includedHighlights = uniqueAnnotations(annotations.filter(includesAnnotation)).length,
    strategy = refinementStrategy(library.jobs.find((job) => job.id === revision?.job_id),
      annotations.filter((a) => includesAnnotation(a) && (!focus || a.id === focus)), note),
    wallTarget = annotations.some((a) => includesAnnotation(a) && (!focus || a.id === focus) && usesWallSideTarget(a, note));
  const wallModeAvailable = !!revision && !creature && !scene.terrain && !scene.paths && !scene.walls &&
    (wallTarget || ((!includedHighlights || includeStyleChanges) && ["wall_height", "wall_faces"].some((key) =>
      (targets[key] || 0) !== (revision.targets[key] || 0))));
  const correctionAnnotations = annotations.filter((annotation) => includesAnnotation(annotation) && (!focus || annotation.id === focus));
  const pendingControlRows = revision
    ? pendingControlRequests(creature ? "creatures" : "scenes", targets, revision, revisionJob, library.jobs)
    : [];
  const selectedControlEntries = pendingControlRows.map((control) => {
    const { control_key: key, label, from_value: fromValue, to_value: selectedValue } = control;
    const association = associateControlWithCorrections(key, correctionAnnotations, note, selectedValue);
    const defaultChoice = defaultControlChoice(correctionAnnotations.length > 0, association);
    const choice = includeStyleChanges ? "submit" : controlChoices[key] || defaultChoice;
    const reason = includeStyleChanges ? "Included by the include-all choice."
      : controlChoices[key] === "submit" ? "Included individually."
      : controlChoices[key] === "defer" ? "Kept pending by your choice."
      : !correctionAnnotations.length ? "No correction notes are included, so this selected change will run."
      : association.relationship === "direct" && choice === "defer"
        ? "Directly related, but this sheet-wide slider stays pending until you include it individually."
      : association.reason;
    return { key, label, fromValue, selectedValue, choice, association, reason };
  });
  const controlsToRun = selectedControlEntries.filter((entry) => entry.choice === "submit");
  const controlsPending = selectedControlEntries.filter((entry) => entry.choice === "defer");
  useEffect(() => {
    if (targetedCreatureRepair && controlsToRun.length) setTargetedCreatureRepair(false);
  }, [targetedCreatureRepair, controlsToRun.length]);
  const globalGuide = latestGlobalGuide(library, creature ? "creature" : "global"),
    hasLatestRules = sceneHasLatestGlobalGuide(library, scene.id, creature ? "creature" : "global");
  const guideVersionsFromNotes = library.annotations
    .filter((annotation) => annotation.scene_id === scene.id && typeof annotation.global_guide_revision_id === "string" && annotation.global_guide_revision_id)
    .flatMap((annotation) => {
      const guide = library.guides.find((item) => item.id === annotation.global_guide_revision_id);
      return guide ? [{ annotation, guide }] : [];
    })
    .filter((entry, index, all) => all.findIndex((candidate) => candidate.guide.id === entry.guide.id) === index)
    .sort((a, b) => a.guide.created_at.localeCompare(b.guide.created_at))
    .slice(-5)
    .reverse();
  useEffect(() => {
    if (focus && !annotations.some((a) => a.id === focus && includesAnnotation(a))) { dirty.current = true; setFocus(""); }
  }, [focus, JSON.stringify(annotations.map((a) => [a.id, includesAnnotation(a)]))]);
  async function generate() {
    try {
      await window.studio.invoke("saveDraft", {
        sceneId: scene.id,
        revisionId: revision?.id || "",
        targets,
        note,
        annotationIds: draft?.annotation_ids || [],
        focusAnnotationId: focus,
        controlChoices,
        includeStyleChanges,
        wallMode,
        controlScope: currentScope,
      });
      dirty.current = false;
    } catch (error) {
      notify((error as Error).message);
      return;
    }
    const id = await run("generate", {
      sceneId: scene.id,
      parentId: revision?.id || "",
      targets,
      note,
      annotationIds: draft?.annotation_ids || [],
      focusAnnotationId: focus,
      includeStyleChanges,
      controlChoices,
      ...(targetedCreatureRepair ? { targetedCreatureRepair: true } : {}),
      ...(runParallelChecks ? { correctionCheckPolicy: "parallel" as const } : {}),
      ...(useCleanCrops ? { imageTreatmentExperiment: "clean-crop-bounds/v2" as const } : {}),
      wallMode,
    });
    if (id) onGenerated(id);
  }
  return (
    <>
      {creature ? <CreatureControls baseline={baseline.current} targets={targets} busy={!!busy}
        onPromote={async () => {
          try {
            await window.studio.invoke("promoteCreatureFeatures", { sceneId: scene.id, targets });
            notify("Features exported to global creature Art Direction and future artwork defaults.");
          } catch (error) { notify((error as Error).message); }
        }}
        onChange={(values) => { dirty.current = true; setTargets(values); }} /> : <DirectionSliders
        allowedKeys={scene.walls ? WALL_CONTROL_KEYS : scene.terrain || scene.paths ? TERRAIN_CONTROL_KEYS : undefined}
        surfaceLabel={scene.walls ? "WALL SURFACE" : scene.paths ? "PATH SURFACE" : undefined}
        baseline={baseline.current}
        targets={targets}
        wallControls={<>
          <WallModePicker value={wallMode} onChange={(value) => { dirty.current = true; setWallMode(value); }} disabled={!!busy || !wallModeAvailable}
            unavailableReason={!wallModeAvailable ? !revision ? "Import or generate an image to try wall proportions." :
              includedHighlights > 0 && !includeStyleChanges && !wallTarget ? "Include a wall-side correction, or turn on ‘Include all changed style sliders with these notes’ and adjust a wall parameter." :
                "Adjust wall height or side-face exposure, or include a wall correction, to try proportions." : undefined} />
          <details className="wall-construction-reference">
            <summary>Wall construction reference</summary>
            <img src={wallModeAvailable && wallMode ? wallModeTargetUrls[wallMode] : annotations.some((annotation) => includesAnnotation(annotation) && (!focus || annotation.id === focus) && wallTargetSpec(annotation, note)?.required_features.some((feature) => feature !== "narrow_top_cap" && !["left_lateral_face", "right_lateral_face"].includes(feature))) ? cardinalWallTargetUrl : wallTargetUrl}
              alt="Wall construction target showing separate opposite masonry faces and a continuous cap for the requested orientations" />
            <p>{wallTarget || wallModeAvailable ? "This example goes to the generator and both visual checks. Each side must be visible separately." : "Construction example: two visible side faces and a continuous top cap. Applied when a wall correction is included."}</p>
          </details>
        </>}
        onChange={(values) => {
          dirty.current = true;
          setTargets(values);
        }}
      />}
      <aside className={`refinement-panel${wallModeAvailable ? " with-wall-modes" : ""}`}>
      <div className="panel-heading">
        <span className="eyebrow">SHAPE THE NEXT VERSION</span>
        <h2>Art direction</h2>
        <Help summary="About refinements"><p>Changes guide a new image. Your selected PNG stays intact.</p></Help>
      </div>
      <div className="panel-tabs tabs">
        {[
          ["direction", "Direction"],
          ["references", `References ${revisionJob ? sentRefs.length : refs.length}`],
          ["highlights", `Highlights ${annotations.length}`],
        ].map(([value, label]) => (
          <button
            key={value}
            className={tab === value ? "active" : ""}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "direction" && (
        <>
          {includedHighlights > 0 && <label>Correction focus
            <select aria-label="Correction focus" value={focus} onChange={(e) => { dirty.current = true; setFocus(e.target.value); }}>
              <option value="">All included corrections</option>
              {annotations.filter(includesAnnotation).map((a) => <option key={a.id} value={a.id}>{a.label || a.region_label}: {a.comment.slice(0, 80)}</option>)}
            </select>
            <span className="field-help optional-copy">Choose one difficult correction for this drawing. The other highlights remain available for later.</span>
          </label>}
          <label>
            Edit instruction
            <textarea
              aria-label="Edit instruction"
              rows={4}
              value={note}
              onChange={(e) => {
                dirty.current = true;
                setNote(e.target.value);
              }}
              placeholder="Describe the changes you want in the next image…"
            />
          </label>
        </>
      )}
      {tab === "references" && (
        <>
          <Help summary="Using references"><p className="field-help">
            {creature ? "The character master sheet guides creature drawing. " : "Scene drawings use your environment guide and chosen scene samples. The character master sheet is for creatures only. "}
            Add references for palette, materials, layout, or another scene.
          </p></Help>
          {revisionJob && <section className="sent-drawing-references" aria-label="References sent with this drawing">
            <strong>Sent with this drawing · {sentRefs.length}</strong>
            <p className="field-help">These are the saved images supplied to the model for the selected version.</p>
            {sentRefs.map((ref, index) => <div className="reference-row" key={`${ref.id}-${index}`}>
              <img src={imageUrl(ref.image_path)} alt={`Sent reference: ${ref.title}`} />
              <span><strong>{ref.title}</strong><small>{ref.role === SCENE_SAMPLE_ROLE ? "Selected scene sample · sent" : !creature && isMasterReference(ref) ? "Character master · historical request only" : ref.role}</small>
                {!creature && isMasterReference(ref) && <small>Excluded from new scene requests. This saved drawing used the earlier rules.</small>}
              </span>
            </div>)}
            {!sentRefs.length && <p className="field-help">No reference images were sent.</p>}
          </section>}
          <details className="future-reference-settings"><summary>References for future drawings · {refs.length} attached</summary>
          {refs.map((ref) => (
            <div className="reference-row" key={ref.id}>
              <img src={imageUrl(ref.image_path)} alt={ref.title} />
              <span>
                <strong>{ref.title}</strong>
                <small>{ref.role}</small>
              </span>
              {ref.scene_id && !ref.role.startsWith("Source creature") && !(scene.terrain && ref.role.startsWith("Selected terrain")) && !(scene.paths && (ref.role.startsWith("Selected path") || ref.role.startsWith("Path connection layout"))) && !(scene.walls && (ref.role.startsWith("Selected wall") || ref.role.startsWith("Wall connection layout"))) && (
                <IconButton
                  disabled={!!busy}
                  title="Remove reference"
                  onClick={() => void run("removeReference", ref.id)}
                >
                  <X size={14} />
                </IconButton>
              )}
            </div>
          ))}
          {!refs.length && <p className="field-help">No additional PNG references attached.</p>}
          <label>
            Reference role
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {["Style", "Palette", "Material", "Layout"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <button
            className="full-width"
            disabled={!!busy}
            onClick={() =>
              void run("addReference", { sceneId: scene.id, role })
            }
          >
            <ImagePlus size={16} />
            Attach PNG reference
          </button>
          <label>
            {creature ? "Use a kept creature" : "Use a kept scene"}
            <select
              value={referenceScene}
              onChange={(e) => setReferenceScene(e.target.value)}
            >
              <option value="">{creature ? "Choose a creature…" : "Choose a scene…"}</option>
              {library.scenes
                .filter((x) => x.accepted_revision_id && x.id !== scene.id && isCreature(x) === creature)
                .map((item) => (
                  <option key={item.id} value={item.accepted_revision_id}>
                    {item.title}
                  </option>
                ))}
            </select>
          </label>
          <button
            disabled={!referenceScene || !!busy}
            onClick={async () => {
              await run("addReference", {
                sceneId: scene.id,
                role,
                revisionId: referenceScene,
              });
              setReferenceScene("");
            }}
          >
            {creature ? "Add selected creature" : "Add selected scene"}
          </button>
          </details>
          <details className="future-reference-settings"><summary>Manage reusable style anchors</summary><StyleAnchorManager /></details>
        </>
      )}
      {tab === "highlights" && (
        <>
          {!!annotations.length && <Help summary="Using highlights"><p className="field-help">
            Saved comments are included automatically, including comments from earlier versions on this branch.
            Reviewed instructions help explain your comments. Suggested control changes are optional.
          </p></Help>}
          {!annotations.length && (
            <p className="field-help">
              Choose “Highlight region” above the canvas, select the tiles around an issue, and
              describe the correction.
            </p>
          )}
          {!!guideVersionsFromNotes.length && <div className="field-help" role="status">
            <b>Guide versions created from this scene’s notes</b>
            <ul>{guideVersionsFromNotes.map(({ annotation, guide }) => <li key={guide.id}>
              {annotation.label || annotation.region_label || annotation.comment.slice(0, 50)} → guide {guide.id.slice(0, 8)} · {new Date(guide.created_at).toLocaleDateString()}
            </li>)}</ul>
          </div>}
          {annotations.map((annotation) => (
            <AnnotationCard key={annotation.id} annotation={annotation}
              inherited={annotation.revision_id !== revision?.id} />
          ))}
        </>
      )}
      <div className="generation-actions">
        {strategy === "redraw" && <p className="field-help" role="status">The last check found a missed correction. The next image will rebuild the affected forms from the current scene reference, preserving the scene and unrelated features.</p>}
        {strategy === "masked_edit" && <p className="field-help" role="status">The redraw left the wall geometry unchanged. The next request will locate the matching walls and use a targeted repaint mask with the both-sided construction example. This includes one text-only localization request.</p>}
        {targetedCreatureRepair && <p className="field-help" role="status">The app will locate the boundary in each requested view first. If any view is unclear or the mask would be too broad, it stops before generating an image. A masked edit can still change pixels outside its target; inspect the saved N/E/S comparisons and preservation measurement before accepting it.</p>}
        {!!annotations.length && <p className="field-help" role="status">
          {includedHighlights} highlighted {includedHighlights === 1 ? "correction" : "corrections"} included in the next drawing.
          {" "}<button className="quiet" onClick={() => setTab("highlights")}>Review included highlights</button>
        </p>}
          {!!selectedControlEntries.length && <section className="control-intent-summary" aria-label="Selected slider changes">
            <h3>Selected slider changes</h3>
            <p className="field-help" role="status">
              {controlsToRun.length} will run; {controlsPending.length} will stay pending and be left out of this image's success check.
            </p>
            <ul>{selectedControlEntries.map((entry) => <li key={entry.key}>
              <label className="checkbox-label">
                <input type="checkbox" checked={entry.choice === "submit"} disabled={!!busy || includeStyleChanges}
                  onChange={(event) => {
                    dirty.current = true;
                    setControlChoices({ ...controlChoices, [entry.key]: event.target.checked ? "submit" : "defer" });
                  }} />
                <span><strong>{entry.label}: {entry.fromValue} → {entry.selectedValue}</strong>
                  <span className="field-help">{entry.choice === "submit" ? "Will run" : "Stays pending"}. {entry.reason}
                    {entry.reason === entry.association.reason ? "" : ` ${entry.association.reason}`}</span>
                </span>
              </label>
            </li>)}</ul>
            <label className="checkbox-label">
              <input type="checkbox" checked={includeStyleChanges} disabled={!!busy} onChange={(event) => {
                dirty.current = true;
                setIncludeStyleChanges(event.target.checked);
              }} />
              Include all selected style changes
              <span className="field-help optional-copy">The include-all choice submits every selected slider. Turn it off to use each slider's saved choice.</span>
            </label>
          </section>}
        {!!revision && (!!includedHighlights || creature && correctionAnnotations.length === 1) && <Help summary="Refinement options" className="refinement-options">
        {creature && correctionAnnotations.length === 1 && <label className="checkbox-label" style={{ alignItems: "flex-start" }}>
          <input type="checkbox" style={{ marginTop: 3 }} checked={targetedCreatureRepair} disabled={!!busy || controlsToRun.length > 0} onChange={(event) => {
            setTargetedCreatureRepair(event.target.checked);
            if (event.target.checked) setUseCleanCrops(false);
          }} />
          <span>
            Use targeted creature repair (experimental)
            <span className="field-help" style={{ display: "block", marginTop: 4 }}>{controlsToRun.length
              ? "Defer selected sheet-wide slider changes to use this local repair."
              : "One text-only location check finds the boundary in each requested view, then one masked image request runs. An unclear location stops without a full-sheet redraw."}</span>
          </span>
        </label>}
        {!!revision && !!includedHighlights && <label className="checkbox-label" style={{ alignItems: "flex-start" }}>
          <input type="checkbox" style={{ marginTop: 3 }} checked={useCleanCrops} disabled={!!busy || targetedCreatureRepair} onChange={(event) => setUseCleanCrops(event.target.checked)} />
          <span>
            Use clean close-ups for corrections (experimental)
            <span className="field-help" style={{ display: "block", marginTop: 4 }}>Earlier or unavailable locations keep their existing reference. Notes still apply to all matching features they describe.</span>
          </span>
        </label>}
        {!!revision && !!includedHighlights && <label className="checkbox-label" style={{ alignItems: "flex-start" }}>
          <input type="checkbox" style={{ marginTop: 3 }} checked={runParallelChecks} disabled={!!busy} onChange={(event) => setRunParallelChecks(event.target.checked)} />
          <span>
            Run the two correction checks in parallel
            <span className="field-help" style={{ display: "block", marginTop: 4 }}>Starts the overview and detail checks together; may use about 5K more input tokens.</span>
          </span>
        </label>}
        </Help>}
        <button
          className="primary full-width"
          disabled={!!busy}
          onClick={() => void generate()}
        >
          {busy ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <Sparkles size={16} />
          )}
          Generate {focus ? "focused refinement" : revision ? "refinement" : "with Luna"}
        </button>
        <div className="latest-rules-action">
          <button
            className="full-width"
            disabled={!!busy || !globalGuide || hasLatestRules}
            aria-describedby="latest-rules-help"
            onClick={async () => {
              try {
                await saveRefinement.current();
              } catch (error) {
                notify((error as Error).message);
                return;
              }
              const id = await run("redrawLatest", scene.id);
              if (id) onGenerated(id);
            }}
          >
            <RefreshCw size={16} />
            Redraw with latest art rules
          </button>
          <p id="latest-rules-help" className="field-help" role="status">
            {!globalGuide
              ? "Save global drawing instructions in Art guide first."
              : hasLatestRules
                ? "Already using the latest art rules."
                : "Fresh drawing from the brief and latest guide, using base style values. Edits and highlights stay with refinements."}
          </p>
        </div>
        <button
          className="quiet full-width"
          disabled={!!busy}
          onClick={() =>
            void run("importPng", {
              sceneId: scene.id,
              parentId: revision?.id || "",
            })
          }
        >
          <Upload size={14} />
          Import a PNG instead
        </button>
        <small>One PNG per request{includedHighlights > 0 ? " · Includes a visual correction check" : ""} · API usage is billed separately</small>
      </div>
      {library.feedback.filter((f) => f.scene_id === scene.id && f.revision_id === revision?.id).map((f) => <PreferenceReviewNotice key={f.id} owner={f} />)}
      </aside>
    </>
  );
}
function PreferenceReviewNotice({ owner }: { owner: { [key: string]: unknown } }) {
  const reviews = (owner.guide_rule_reviews || []) as Record<string, unknown>[];
  const held = reviews.filter((r) => ["conflict", "uncertain"].includes(String(r.decision)));
  if (!held.length) return null;
  return <details className="job-notice"><summary>{held.length} guide {held.length === 1 ? "preference needs" : "preferences need"} review</summary>
    {held.map((r, i) => <p key={String(r.id || i)}><b>{String(r.proposal || "Preference")}</b><br />{String(r.reason || "Review this preference against the art guide.")}
      {r.existing_rule_origin === "protected_policy" || r.existing_rule_origin === "editable_guide"
        ? <><br /><small>Cited rule: {r.existing_rule_origin === "protected_policy" ? "protected policy" : "editable art guide"}</small></> : null}</p>)}
    <small>These proposals were held. Edit the art guide or clarify the intended preference before saving a replacement.</small>
  </details>;
}
function ReviewStatus({ status }: { status: string }) {
  const positive = ["satisfied", "passed", "preserved"].includes(status);
  const negative = ["unmet", "needs_changes", "failed", "changed"].includes(status);
  const Icon = positive ? CircleCheck : negative ? CircleX : CircleHelp;
  const label = status === "unmet" || status === "needs_changes" ? "Needs changes"
    : status === "uncertain" ? "Uncertain" : status === "satisfied" ? "Satisfied" : status.replaceAll("_", " ");
  return <span className={`review-status ${positive ? "positive" : negative ? "negative" : "uncertain"}`}>
    <Icon size={13} aria-hidden="true" />{label}
  </span>;
}
function CorrectionCheck({ job, revisionNumber, onEditInstruction, onGenerated }: {
  job: Job;
  revisionNumber: number;
  onEditInstruction: (annotationId: string) => void;
  onGenerated: (jobId: string) => void;
}) {
  const { snapshot, run } = useStudio();
  const [filter, setFilter] = useState<"attention" | "all" | "satisfied">("attention");
  const review = job.correction_review;
  const hasOlderBaselineCheck = !!review && (job.control_requests || []).some((control) => control.revision_id !== job.parent_id) &&
    !review.assessments?.every((assessment) => assessment.prompt.includes(CONTROL_BASELINE_CONTRACT));
  const hasOlderWallChecklist = !review?.assessments?.every((assessment) => assessment.review_rules_version === 2) && job.references.some((reference) => reference.role === "Wall construction target" &&
    reference.wall_targets?.some((target) => {
      const request = reviewRequests(job).find((item) => item.id === target.annotation_id);
      return request && !wallTargetSpec(request, job.note);
    }));
  const checklist = reviewRequests(job);
  const labels = new Map(checklist.map((annotation, index) =>
    [annotation.id, annotation.label || annotation.region_label || `Region ${index + 1}`]));
  const requests = new Map(checklist.map((annotation) => [annotation.id, annotation.comment]));
  const submitted = correctionResultsForJob(job);
  const pending = unresolvedCorrections(review ? { ...review, ...submitted } : undefined);
  const automatic = job.automatic_correction;
  const repaintParent = snapshot.library.revisions.find((revision) => revision.id === job.parent_id);
  const requestedControls = [...(job.control_requests || []), ...(job.deferred_controls || [])];
  const opposingWallControls = hasOpposingWallControlChanges(requestedControls);
  const reviewRequired = automatic?.stop_reason === "review_required";
  const annotationIds = new Set((job.annotation_snapshots || []).map((annotation) => annotation.id));
  const unresolved = submitted.corrections.filter((correction) => correction.status === "uncertain" || correction.status === "unmet");
  const unmet = submitted.corrections.filter((correction) => correction.status === "unmet");
  const visibleReviewStatus = !review ? undefined : review.status === "failed" || review.error
    ? "failed" : unmet.length ? "needs_changes"
    : review.status === "uncertain" || unresolved.length || submitted.disagreements.length ? "uncertain" : "passed";
  const activeFilter = filter === "attention" && !unresolved.length ? "all" : filter;
  const satisfied = submitted.corrections.filter((item) => item.status === "satisfied");
  const visibleCorrections = activeFilter === "attention" ? unresolved : activeFilter === "satisfied" ? satisfied : submitted.corrections;
  const stop = correctionStopDescription(job);
  const checking = snapshot.busy?.id === job.id && snapshot.busy.label.startsWith("Checking");
  const resultRevision = snapshot.library.revisions.find((revision) => revision.id === job.result_revision_id);
  async function startFocusedRepair(annotationId: string) {
    if (!job.result_revision_id || !annotationIds.has(annotationId)) return;
    const id = await run("generate", {
      sceneId: job.scene_id,
      parentId: job.result_revision_id,
      targets: job.control_intent?.selected_targets || { ...job.targets,
        ...Object.fromEntries((job.deferred_controls || []).map((control) => [control.control_key, control.to_value])) },
      note: job.note,
      annotationIds: [annotationId],
      focusAnnotationId: annotationId,
      correctionOnly: true,
      includeStyleChanges: false,
      correctionCheckPolicy: "parallel",
      wallMode: inheritedWallMode(job, snapshot.library.jobs),
      ...(job.image_treatment_experiment ? { imageTreatmentExperiment: job.image_treatment_experiment.experiment } : {}),
      ...(job.prompt_structure?.version === 4 ? { promptExperiment: "stable-prefix/v1" as const } : {}),
    });
    if (id) onGenerated(id);
  }
  function renderCorrection(correction: (typeof submitted.corrections)[number]) {
    const repair = pending.find((item) => item.annotation_id === correction.annotation_id)?.repair_instruction;
    const observations = review?.assessments?.flatMap((assessment) => {
      const item = assessment.corrections.find((item) => item.annotation_id === correction.annotation_id);
      return item || assessment.error ? [{ pass: assessment.pass, item, error: assessment.error, assessment }] : [];
    });
    const label = labels.get(correction.annotation_id) || correction.annotation_id;
    const disputed = submitted.disagreements.includes(correction.annotation_id);
    return <article className="correction-item" key={correction.annotation_id}>
      <div className="review-finding-heading"><h3>{label}</h3><ReviewStatus status={correction.status} /></div>
      <p className="review-finding-preview">{disputed ? "The whole-image and detail checks disagree. Compare their evidence before deciding." : correction.evidence}</p>
      <details className="correction-detail">
      <summary>Evidence & request</summary>
      <p className="correction-request">Your request: {requests.get(correction.annotation_id) || "Saved correction request"}</p>
      {!!correction.features?.length && <ul>{correction.features.map((feature) => <li key={feature.name}>
        <div className="review-finding-heading"><b>{feature.name.replaceAll("_", " ")}</b><ReviewStatus status={feature.status} /></div>{feature.evidence}
      </li>)}</ul>}
      {observations?.length ? observations.map(({ pass, item, error, assessment }) => <p className="correction-evidence" key={pass}>
        <span className="review-finding-heading"><b>{pass === "overview" ? "Whole image" : "Close-up and whole image"}</b><ReviewStatus status={item?.status || "failed"} /></span>
        <br />{item?.evidence || error}
        {item?.progress && <><br /><b>Requested progress ({item.progress.outcome}):</b> {item.progress.evidence}</>}
        {(typeof assessment.duration_ms === "number" || typeof assessment.usage?.input_tokens === "number" || typeof assessment.usage?.output_tokens === "number") &&
          <><br /><small>Recorded check effort:{typeof assessment.duration_ms === "number" ? " " + assessment.duration_ms.toLocaleString() + " ms" : ""}
            {typeof assessment.usage?.input_tokens === "number" ? " · " + assessment.usage.input_tokens.toLocaleString() + " input tokens" : ""}
            {typeof assessment.usage?.output_tokens === "number" ? " · " + assessment.usage.output_tokens.toLocaleString() + " output tokens" : ""}</small></>}
      </p>) : <p className="correction-evidence">{correction.evidence}</p>}
      {repair && <p className="correction-repair"><b>{correction.status === "uncertain" ? "Suggested next edit (unconfirmed)" : "Next edit"}:</b> {repair}</p>}
      {!!correction.remaining_regions?.length && resultRevision && <details>
        <summary>Show locations cited by the checks</summary>
        <div style={{ position: "relative" }}>
          <img src={window.studio.imageUrl(resultRevision.image_path)} alt="Result with the remaining defect locations cited by the checks" style={{ display: "block", width: "100%" }} />
          {correction.remaining_regions.map((rect, index) => <span key={index} style={{ position: "absolute", pointerEvents: "none",
            left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.width * 100}%`, height: `${rect.height * 100}%`,
            outline: "2px solid #ffb43c", background: "rgba(255,180,60,.12)" }} />)}
        </div>
      </details>}
      </details>
      {correction.status !== "satisfied" && annotationIds.has(correction.annotation_id) &&
        (reviewRequired || ["stalled", "no_improvement", "regressed"].includes(automatic?.stop_reason || "")) &&
        <button className="review-edit-action" disabled={!!snapshot.busy} onClick={() => onEditInstruction(correction.annotation_id)}>Edit {label} instruction</button>}
      {["unmet", "uncertain"].includes(correction.status) && annotationIds.has(correction.annotation_id) &&
        !checking && !!job.result_revision_id &&
        <button disabled={!!snapshot.busy} onClick={() => void startFocusedRepair(correction.annotation_id)}>
          Repair only {label}
        </button>}
    </article>;
  }
  return (
    <section className="correction-check" aria-label="Highlighted correction check">
      <header className="review-heading"><div><ListChecks size={16} /><h2>AI review</h2></div><span>Version {revisionNumber}</span></header>
      <div className={`review-verdict ${checking ? "checking" : visibleReviewStatus || "unchecked"}`} role="status">
        {checking ? <LoaderCircle size={21} className="spin" /> : visibleReviewStatus === "passed" ? <CircleCheck size={21} />
          : visibleReviewStatus === "needs_changes" || visibleReviewStatus === "failed" ? <CircleX size={21} /> : <CircleHelp size={21} />}
        <div><h3>{checking ? "Reviewing image…" : !review ? "Ready to check" : visibleReviewStatus === "passed" ? "Changes satisfied"
          : visibleReviewStatus === "needs_changes" ? "Needs changes" : visibleReviewStatus === "uncertain" ? "Needs your review" : "Check failed"}</h3>
          <p>{checking ? "Your image is saved. Checking the requested changes." : !review ? "Check this version against your requested changes."
            : visibleReviewStatus === "passed" ? "The requested changes appear satisfied. Review the image before keeping it."
              : visibleReviewStatus === "failed" ? "The check could not finish. You can retry below."
                : `${unmet.length} unmet · ${unresolved.length - unmet.length} uncertain · ${satisfied.length} satisfied`}</p>
        </div>
      </div>
      {!checking && automatic && (automatic.stop_reason && automatic.stop_reason !== "passed" || automatic.next_job_id || automatic.attempt > 0) &&
        <div className="review-next-step"><b>{stop.label}</b><p>{stop.next}</p></div>}
      {review?.error && <p className="review-error" role="alert">{review.error}</p>}
      {!!review && (hasOlderBaselineCheck || hasOlderWallChecklist) && <p className="review-error" role="status">
        This saved review used older comparison rules. Recheck this version to use the original control baselines and corrected wall scope.
      </p>}
      {!!submitted.corrections.length && <div className="review-findings">
        <div className="review-section-heading"><h3>Findings</h3><span>{submitted.corrections.length} checked</span></div>
        <div className="review-filters" role="group" aria-label="Filter review findings">
          <button aria-pressed={activeFilter === "attention"} disabled={!unresolved.length} onClick={() => setFilter("attention")}>Needs attention <b>{unresolved.length}</b></button>
          <button aria-pressed={activeFilter === "all"} onClick={() => setFilter("all")}>All <b>{submitted.corrections.length}</b></button>
          <button aria-pressed={activeFilter === "satisfied"} disabled={!satisfied.length} onClick={() => setFilter("satisfied")}>Satisfied <b>{satisfied.length}</b></button>
        </div>
        {visibleCorrections.map(renderCorrection)}
      </div>}
      <div className="review-actions">
        {review?.error?.includes("invalid remaining-defect locations") && review.assessments?.every((assessment) => !!assessment.response_text) &&
          <button disabled={!!snapshot.busy} onClick={() => void run("recoverCorrectionReview", job.id)}>Recover saved review (no API call)</button>}
        <button disabled={!!snapshot.busy} onClick={() => void run("checkCorrections", job.id)}>
          {checking ? <LoaderCircle className="spin" size={14} /> : <RefreshCw size={14} />}{review ? "Recheck (text-only)" : "Check requested changes (text-only)"}
        </button>
        <small>Uses text API calls. No new image is generated.</small>
      </div>
      <CorrectionProgressSummary job={job} revisionNumber={revisionNumber} />
      <details className="review-context">
      <summary>Review context & method</summary>
      {review?.skipped_passes?.some((item) => item.pass === "detail" && item.reason === "conditional_all_required_corrections_unmet") &&
        <p role="status">The detail check was deliberately skipped by the experimental policy because the complete overview marked every correction unmet. This is one model assessment; no second check confirmed it.</p>}
      {job.generation_strategy === "redraw" && <p role="status">This version used a fresh redraw to address corrections missed by the previous edit.</p>}
      {job.generation_strategy === "masked_edit" && <p role="status">This version used a targeted wall repaint mask and the both-sided construction example.</p>}
      {job.generation_strategy === "creature_masked_edit" && <p role="status">This version used a targeted creature mask. The named internal boundary was allowed to change; inspect the N/E/S crops and preservation measurement before accepting the revision.</p>}
      {job.creature_repair_plan?.error && <div role="status"><p>{job.creature_repair_plan.error}</p><p>Review the correction and its requested views, then create a new refinement. The app will not broaden this request into a whole-sheet redraw.</p></div>}
      {!!job.creature_repair_plan?.regions.length && repaintParent && <details>
        <summary>Review targeted creature regions ({job.creature_repair_plan.regions.length})</summary>
        <p className="field-help">The boxes show where the mask permitted edits. The paired close-ups use the saved Parent dimensions and let you inspect the boundary seams.</p>
        <div style={{ position: "relative", maxWidth: 720, marginTop: 8 }}>
          <img src={window.studio.imageUrl(repaintParent.image_path)} alt="Current Parent with targeted creature repair regions" style={{ display: "block", width: "100%" }} />
          {job.creature_repair_plan.regions.map(({ view, rect }, index) => <div key={index} title={`${view} view`}
            style={{ position: "absolute", pointerEvents: "none", left: `${rect.x / repaintParent.width * 100}%`,
              top: `${rect.y / repaintParent.height * 100}%`, width: `${rect.width / repaintParent.width * 100}%`,
              height: `${rect.height / repaintParent.height * 100}%`, background: "rgba(255,180,60,.3)", outline: "1px solid #ffb43c" }} />)}
        </div>
        {!!job.creature_repair_plan.crops?.length && <div className="parameter-samples">
          {job.creature_repair_plan.crops.map((crop, index) => <figure key={`${crop.view}-${index}`}>
            <figcaption>{crop.view.toUpperCase()} · clean Parent</figcaption>
            <img src={window.studio.imageUrl(crop.image_path)} alt={`Clean ${crop.view} Parent boundary crop`} />
            {crop.result_image_path && <>
              <figcaption>{crop.view.toUpperCase()} · generated result</figcaption>
              <img src={window.studio.imageUrl(crop.result_image_path)} alt={`Generated ${crop.view} boundary crop for seam review`} />
            </>}
          </figure>)}
        </div>}
        {job.creature_repair_plan.preservation_measurement?.status === "measured" && <p role="status">Changed pixels outside the mask: {job.creature_repair_plan.preservation_measurement.exterior_changed_percent?.toFixed(2)}% ({job.creature_repair_plan.preservation_measurement.exterior_changed_pixels} of {job.creature_repair_plan.preservation_measurement.exterior_pixels}). Changes near the mask edge: {job.creature_repair_plan.preservation_measurement.boundary_changed_percent?.toFixed(2)}% of measured edge pixels. This measures pixel differences; it does not decide whether the changes are acceptable.</p>}
        {job.creature_repair_plan.preservation_measurement?.status === "unavailable" && <p role="status">Pixel preservation could not be measured: {job.creature_repair_plan.preservation_measurement.reason}</p>}
        {job.creature_repair_plan.preservation_measurement?.crop_error && <p role="status">Generated close-ups could not be prepared: {job.creature_repair_plan.preservation_measurement.crop_error}</p>}
      </details>}
      {job.repaint_plan?.error && <p>{job.repaint_plan.error}</p>}
      {!!job.repaint_plan?.regions.length && repaintParent && <details>
        <summary>View targeted walls ({job.repaint_plan.regions.length})</summary>
        <div style={{ position: "relative", maxWidth: 720, marginTop: 8 }}>
          <img src={window.studio.imageUrl(repaintParent.image_path)} alt="Parent scene with targeted repaint regions" style={{ display: "block", width: "100%" }} />
          {job.repaint_plan.regions.map(({ rect }, index) => <div key={index} style={{ position: "absolute", pointerEvents: "none",
            left: `${rect.x / repaintParent.width * 100}%`, top: `${rect.y / repaintParent.height * 100}%`,
            width: `${rect.width / repaintParent.width * 100}%`, height: `${rect.height / repaintParent.height * 100}%`,
            background: "rgba(255,180,60,.3)", outline: "1px solid #ffb43c" }} />)}
        </div>
      </details>}
      {job.recovered_result && <p role="status">Recovered the saved image without another generation. {job.recovered_result.review_pending ? "Its requested changes still need review." : "Its saved checks are available."}</p>}
      {!!job.recovered_result?.pending_control_keys?.length && <p>{job.recovered_result.pending_control_keys.length} earlier slider changes are unverified and will carry into the next refinement.</p>}
      {!!job.deferred_controls?.length && <div role="status">
        <b>Not applied this run</b>
        <ul>{job.deferred_controls.map((control) => {
          const label = CONTROLS.find(([key]) => key === control.control_key)?.[1] || control.control_key;
          return <li key={control.control_key}>{label}: {control.from_value} → {control.to_value}</li>;
        })}</ul>
      </div>}
      {!!review?.creature_visual_checks?.views.length && <details open={job.generation_strategy === "creature_masked_edit" || reviewRequired || review.status === "uncertain"}>
        <summary>Creature correction and preservation checks</summary>
        <p>These checks cover the submitted boundary, named preservation features, and submitted controls in the listed views. Deferred controls are excluded. Passing this scoped checklist does not certify the whole creature.</p>
        {review.creature_visual_checks.views.map((view) => <section key={view.view} className="correction-item">
          <b>{view.view.toUpperCase()} view</b>
          {view.boundary && <p className="correction-evidence">
            <b>Requested boundary: {view.boundary.status} · progress {view.boundary.progress.outcome}</b>
            <br />{view.boundary.evidence}
            <br /><small>Evidence: {view.boundary.evidence_basis.replaceAll("_", " ")}</small>
            <br /><b>Progress:</b> {view.boundary.progress.evidence}
          </p>}
          {!!view.preservation.length && <ul>{view.preservation.map((item) => <li key={item.feature}>
            <b>{item.status.replaceAll("_", " ")}:</b> {item.feature}<br />{item.evidence}
          </li>)}</ul>}
          {!!view.active_targets.length && <ul>{view.active_targets.map((item) => {
            const label = CREATURE_CONTROLS.find(([key]) => key === item.control_key)?.[1] || item.control_key;
            return <li key={item.control_key}><b>{label} target {item.target}: {item.status}</b><br />{item.evidence}</li>;
          })}</ul>}
        </section>)}
      </details>}
      {job.wall_convention && <p role="status">Wall mode: {WALL_MODES.find((mode) => mode.id === job.wall_convention!.mode)?.label} · both opposite faces required.</p>}
      {opposingWallControls && !job.wall_convention &&
        <p role="alert">These wall settings move in opposite directions. Both stay at your selected values; inspect the result before changing them.</p>}
      {automatic?.stop_reason === "preparation_failed" && <p role="status">Automatic correction could not start: {automatic.error}</p>}
      <p>Automatic follow-ups stop when progress cannot be confirmed or after {MAX_AUTOMATIC_CORRECTIONS} correction images.</p>
      <small>{review?.skipped_passes?.some((item) => item.pass === "detail")
        ? "The experimental conditional policy may skip the detail pass only when every required correction is marked unmet in a complete overview. This single assessment is not independent confirmation."
        : "Two independent text checks compare the whole images and clean details. Rechecking does not generate another image."}</small>
      </details>
    </section>
  );
}
function AnnotationCard({ annotation, inherited = false }: { annotation: Annotation; inherited?: boolean }) {
  const { snapshot, run } = useStudio(),
    [answer, setAnswer] = useState(""),
    [instructionDraft, setInstructionDraft] = useState(annotation.instruction);
  useEffect(() => setInstructionDraft(annotation.instruction), [annotation.id, annotation.instruction]);
  const learningOutcome = annotationLearningOutcome(annotation);
  return (
    <article className="annotation-card">
      <div className="row spread">
        <strong>{String(annotation.label || annotation.region_label)}</strong>
        <span className="muted small">
          {annotation.status.replaceAll("_", " ")}
        </span>
      </div>
      <p className="field-help">
        {includesAnnotation(annotation) ? "Included in the next drawing." : "Excluded from the next drawing."}
        {inherited && " Carried from an earlier version on this branch."}
        {includesAnnotation(annotation) && !["ready", "applied"].includes(annotation.status) &&
          " Your original comment is included while review is unfinished."}
      </p>
      <p className="field-help"><b>Original comment</b></p>
      <p>{annotation.comment}</p>
      {(annotation.instruction || annotationInstructionSource(annotation) === "user_edited") && (
        <div className="annotation-instruction-editor">
          <label htmlFor={`correction-instruction-${annotation.id}`}>
            Instruction{annotationInstructionSource(annotation) === "user_edited" && <span className="field-help"> · Edited by you</span>}
          </label>
          <textarea
            id={`correction-instruction-${annotation.id}`}
            aria-label="Correction instruction"
            rows={3}
            value={instructionDraft}
            disabled={!!snapshot.busy || annotation.status === "analyzing"}
            onChange={(event) => setInstructionDraft(event.target.value)}
          />
          {instructionDraft !== annotation.instruction && (
            <button
              disabled={!!snapshot.busy || annotation.status === "analyzing"}
              onClick={() => void run("editAnnotationInstruction", { id: annotation.id, instruction: instructionDraft })}
            >
              Save instruction
            </button>
          )}
        </div>
      )}
      {annotation.global_rule && String(annotation.global_guide_learning_status).startsWith("completed") ? (
        <p className="field-help">Saved for future drawings: {annotation.global_rule}</p>
      ) : null}
      <PreferenceReviewNotice owner={annotation} />
      {learningOutcome && (
        <p className="field-help"><b>{learningOutcome.label}</b>{learningOutcome.reason && <><br />{learningOutcome.reason}</>}</p>
      )}
      {!learningOutcome && !annotation.global_rule && typeof annotation.global_rule_review_reason === "string" ? (
        <p className="field-help">{annotation.global_rule_review_reason}</p>
      ) : null}
      {typeof annotation.global_guide_learning_error === "string" && annotation.global_guide_learning_error ? (
        <p className="error-text">Guide learning: {annotation.global_guide_learning_error}</p>
      ) : null}
      {annotation.status === "needs_clarification" && (
        <>
          <p className="question">{annotation.clarifying_question}</p>
          <textarea
            rows={2}
            value={answer}
            placeholder="Your answer…"
            onChange={(e) => setAnswer(e.target.value)}
          />
          <button
            disabled={!!snapshot.busy || !answer.trim()}
            onClick={() =>
              void run("analyzeAnnotation", { id: annotation.id, answer })
            }
          >
            Send answer
          </button>
        </>
      )}
      {annotation.analysis_error && (
        <p className="error-text">{annotation.analysis_error}</p>
      )}
      <div className="row wrap">
        {(annotation.excluded_from_refinement ||
          (!inherited && annotation.status === "ready" && Object.keys(annotation.slider_targets).length > 0)) && (
          <button
            disabled={!!snapshot.busy}
            className="primary"
            onClick={() => void run("applyAnnotation", { id: annotation.id,
              includeOnly: annotation.excluded_from_refinement === true })}
          >
            {annotation.excluded_from_refinement ? "Include in next drawing" : "Apply suggested controls"}
          </button>
        )}
        {includesAnnotation(annotation) && (
          <button
            disabled={!!snapshot.busy}
            onClick={() =>
              void run("applyAnnotation", { id: annotation.id, undo: true })
            }
          >
            <Undo2 size={14} />
            Exclude from next drawing
          </button>
        )}
        {["ready", "applied"].includes(annotation.status) && (annotation.global_rule?.trim() || annotation.instruction.trim()) && (
          <button
            disabled={!!snapshot.busy}
            onClick={() => void run("rememberAnnotation", { id: annotation.id })}
          >
            Remember for all future scenes
          </button>
        )}
        {(["queued", "analysis_failed", "waiting_for_api_key"].includes(
          annotation.status,
        ) || annotation.global_guide_learning_status === "failed") && (
          <button
            disabled={!!snapshot.busy}
            onClick={() => void run("analyzeAnnotation", { id: annotation.id })}
          >
            {annotation.global_guide_learning_status === "failed" ? "Retry guide learning" : "Retry review"}
          </button>
        )}
        <button
          className="quiet"
          disabled={!!snapshot.busy}
          onClick={() =>
            void run("applyAnnotation", { id: annotation.id, dismiss: true })
          }
        >
          Dismiss
        </button>
      </div>
    </article>
  );
}
function StyleAnchorManager() {
  const { snapshot, run } = useStudio(), { library, busy } = snapshot;
  const [styleAnchorNames, setStyleAnchorNames] = useState<Record<string, string>>({});
  const styleAnchors = library.references.filter((reference) => reference.role === "Style anchor");
  return (
    <section className="style-anchor-manager" aria-label="Style anchors">
      <div className="row spread">
        <strong>Style anchors · {styleAnchors.filter((anchor) => anchor.active !== false).length} active</strong>
      </div>
      <p className="field-help">A brief or included note selects matching topics automatically. Keep up to three active anchors, one per topic.</p>
      {styleAnchors.map((anchor) => {
        const sourceScene = library.scenes.find((item) => item.id === anchor.source_scene_id),
          sourceLearning = library.learn_sessions.find((item) => item.id === anchor.source_learning_session_id),
          name = styleAnchorNames[anchor.id] ?? anchor.title;
        return <div className="style-anchor-row" key={anchor.id}>
          <img src={imageUrl(anchor.image_path)} alt={`${anchor.anchor_topic} style anchor: ${anchor.title}`} />
          <div className="style-anchor-details">
            <label>{anchor.anchor_topic || "Asset"} anchor name
              <input aria-label={`Style anchor name: ${anchor.title}`} value={name} maxLength={80}
                onChange={(event) => setStyleAnchorNames((current) => ({ ...current, [anchor.id]: event.target.value }))} />
            </label>
            <small>{anchor.source_learning_session_id ? `Learning reference: ${sourceLearning?.reference_name || "Saved reference"}` : `${sourceScene?.title || "Source scene"} · version ${anchor.source_revision_id?.slice(0, 8) || "unknown"}`}{anchor.active === false ? " · disabled" : ""}</small>
            {anchor.anchor_note && <small>{anchor.anchor_note}</small>}
            <div className="row wrap">
              <button disabled={!!busy || !name.trim() || name.trim() === anchor.title}
                onClick={() => void run("updateStyleAnchor", { id: anchor.id, name })}>Save name</button>
              <button disabled={!!busy}
                onClick={() => void run("updateStyleAnchor", { id: anchor.id, active: anchor.active === false })}>
                {anchor.active === false ? "Enable" : "Disable"}
              </button>
              <button disabled={!!busy} onClick={async () => {
                await run("removeStyleAnchor", anchor.id);
                setStyleAnchorNames((current) => { const next = { ...current }; delete next[anchor.id]; return next; });
              }}>Remove</button>
            </div>
          </div>
        </div>;
      })}
      {!styleAnchors.length && <p className="field-help">Choose “Save as style anchor” on a learning reference, or trace a region in a scene viewer, to add a reusable crop.</p>}
    </section>
  );
}
function LearningStyleAnchorDialog({ session, onClose }: { session: LearningSession; onClose: () => void }) {
  const { snapshot, notify } = useStudio();
  const [topic, setTopic] = useState<StyleAnchorTopic>("wall"),
    [name, setName] = useState(""), [note, setNote] = useState(""),
    [source, setSource] = useState<HTMLImageElement>(),
    [bounds, setBounds] = useState<NormalizedBounds>(),
    [preview, setPreview] = useState(""), [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  useEffect(() => {
    let alive = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => { if (alive) setSource(image); };
    image.onerror = () => { if (alive) setError("This reference image could not be opened."); };
    image.src = imageUrl(session.reference_path);
    return () => { alive = false; };
  }, [session.id]);
  return <Modal title="Save a style anchor" wide onClose={onClose}>
    <p className="field-help">Highlight a clean region in {session.reference_name}, then name the style you want future drawings to follow. Saving uses no API credits.</p>
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (!bounds || submitting.current) return;
      submitting.current = true; setSaving(true);
      try {
        const id = await window.studio.invoke("saveLearningStyleAnchor", { sessionId: session.id, bounds, topic, name, anchorNote: note });
        if (id) { notify("Saved the clean crop as a global style anchor. No provider request was made."); onClose(); }
      } catch (failure) {
        setError((failure as Error).message);
      } finally { submitting.current = false; setSaving(false); }
    }}>
      <div className="learning-anchor-editor">
        <div className="learning-anchor-crop">
          <Viewer revision={source ? { id: session.id, image_path: session.reference_path,
            width: source.naturalWidth, height: source.naturalHeight } : undefined}
            disabled={!!snapshot.busy || saving}
            onHighlight={(points) => {
              if (!source) return;
              const selected = styleAnchorBounds(points);
              if (!selected) return;
              const x = Math.floor(selected.x * source.naturalWidth), y = Math.floor(selected.y * source.naturalHeight),
                width = Math.ceil((selected.x + selected.width) * source.naturalWidth) - x,
                height = Math.ceil((selected.y + selected.height) * source.naturalHeight) - y;
              if (width < 12 || height < 12 || width > 768 || height > 768) {
                setBounds(undefined); setPreview("");
                setError("Choose a crop between 12 and 768 pixels on each side."); return;
              }
              const crop = document.createElement("canvas"); crop.width = width; crop.height = height;
              crop.getContext("2d")!.drawImage(source, x, y, width, height, 0, 0, width, height);
              setBounds(selected); setPreview(crop.toDataURL("image/png")); setError("");
            }} />
        </div>
        <div>
          <label>Topic<select aria-label="Topic" value={topic} onChange={(event) => setTopic(event.target.value as StyleAnchorTopic)}>
            {STYLE_ANCHOR_TOPICS.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
          </select></label>
          <label>Anchor name<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Clean stone wall" /></label>
          <label>Optional anchor note<textarea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a specific style detail to preserve." /></label>
          {preview ? <img className="highlight-preview" src={preview} alt="Clean style anchor crop" /> : <p className="field-help">Use Highlight region, select tiles around the asset, then choose Use selected tiles. The crop must be 12–768 pixels on each side.</p>}
          {error && <p className="error-text" role="alert">{error}</p>}
        </div>
      </div>
      <div className="modal-actions">
        <button type="button" onClick={onClose}>Cancel</button>
        <button className="primary" disabled={!!snapshot.busy || saving || !bounds || !name.trim()}>Save style anchor</button>
      </div>
    </form>
  </Modal>;
}
function LearningScreen({
  module,
  selectedId,
  onSelect,
  onNew,
  onPaste,
}: {
  module: StudioModule;
  selectedId: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onPaste: () => void;
}) {
  const { snapshot, run } = useStudio(),
    [message, setMessage] = useState(""),
    [review, setReview] = useState(false),
    [anchorSession, setAnchorSession] = useState<LearningSession>();
  const sessions = [...snapshot.library.learn_sessions].filter((s) => (s.module || "scenes") === module).reverse(),
    session = sessions.find((x) => x.id === selectedId),
    last = session?.messages.filter((x) => x.role === "assistant").at(-1),
    scroll = useRef<HTMLDivElement>(null);
  const highlights = Array.isArray(last?.highlights)
    ? (last.highlights as {
        x: number;
        y: number;
        width: number;
        height: number;
        label?: string;
      }[])
    : [];
  const replies = Array.isArray(last?.quick_replies)
    ? (last.quick_replies as string[])
    : [];
  useEffect(() => {
    scroll.current?.scrollTo({
      top: scroll.current.scrollHeight,
      behavior: "smooth",
    });
  }, [session?.messages.length, snapshot.busy]);
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (
        ["INPUT", "TEXTAREA"].includes((event.target as HTMLElement)?.tagName)
      )
        return;
      if (event.clipboardData?.files.length) {
        event.preventDefault();
        onPaste();
      }
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [onPaste]);
  const send = async (text = message) => {
    const result = run("discussReference", { id: session!.id, message: text });
    setMessage("");
    await result;
  };
  return (
    <div className="learning-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">A CONVERSATION ABOUT WHAT YOU SEE</span>
          <h1>
            Learn from reference<span className="heading-dot">.</span>
          </h1>
          <Help summary="About reference learning"><p>Find the visual choices you want to carry into your own world.</p></Help>
        </div>
        {session && (
          <div className="row">
            <button disabled={!!snapshot.busy} onClick={onPaste}>
              <Copy size={16} />
              Paste image
            </button>
            <button
              className="primary"
              disabled={!!snapshot.busy}
              onClick={onNew}
            >
              <ImagePlus size={17} />
              Attach reference
            </button>
          </div>
        )}
      </div>
      <div className="learning-layout">
        <aside className="learning-sessions">
          <span className="eyebrow">SAVED CONVERSATIONS</span>
          {sessions.map((item) => (
            <button
              key={item.id}
              className={item.id === selectedId ? "selected" : ""}
              onClick={() => {
                onSelect(item.id);
                setMessage("");
              }}
            >
              <img src={imageUrl(item.reference_path)} alt="" />
              <span>
                <strong>{item.reference_name}</strong>
                <small>
                  {item.messages.length} messages · {date(item.created_at)}
                </small>
              </span>
            </button>
          ))}
        </aside>
        {session ? (
          <>
            <div className="reference-study">
              <div className="reference-study-heading">
                <span className="eyebrow">ORIGINAL REFERENCE</span>
                <strong>{session.reference_name}</strong>
              </div>
              <div className="reference-image">
                <img
                  src={imageUrl(session.reference_path)}
                  alt={session.reference_name}
                />
                {highlights.map((item, index) => (
                  <div
                    key={index}
                    className="reference-highlight"
                    style={{
                      left: item.x * 100 + "%",
                      top: item.y * 100 + "%",
                      width: item.width * 100 + "%",
                      height: item.height * 100 + "%",
                    }}
                  >
                    <span>{item.label || index + 1}</span>
                  </div>
                ))}
              </div>
              <p className="field-help">
                The marked areas illustrate the current discussion. Your
                reference image stays unchanged.
              </p>
              <button disabled={!!snapshot.busy} onClick={() => setAnchorSession(session)}>
                <ImagePlus size={15} />Save as style anchor
              </button>
              <p className="field-help">Choose a clean crop to use in future drawings. Saving an anchor uses no API credits.</p>
              <StyleAnchorManager />
              {session.instruction_proposals && (
                <div className="reference-preferences">
                  <span className="eyebrow">CONFIRMED STYLE PREFERENCES</span>
                  <p>{session.instruction_proposals}</p>
                  <button
                    disabled={!!snapshot.busy}
                    onClick={() => setReview(true)}
                  >
                    <BookOpen size={15} />
                    Review and save to guide
                  </button>
                </div>
              )}
            </div>
            <div className="discussion">
              <div className="discussion-heading">
                <span className="luna-icon">
                  <Sparkles size={17} />
                </span>
                <div>
                  <strong>Discuss with Luna</strong>
                  <small>Look closely. Make one choice at a time.</small>
                </div>
              </div>
              <div className="messages" ref={scroll}>
                {!session.messages.length && (
                  <div className="discussion-empty">
                    <MessageSquare size={29} />
                    <h3>What caught your eye?</h3>
                    <p>
                      Add a note, or let Luna study the reference and start the
                      conversation.
                    </p>
                    <button
                      disabled={!!snapshot.busy}
                      onClick={() => void send("")}
                    >
                      Study this reference
                      <Sparkles size={14} />
                    </button>
                  </div>
                )}
                {session.messages.map((item, index) => (
                  <article className={"message " + item.role} key={index}>
                    <span className="eyebrow">
                      {item.role === "assistant" ? "LUNA" : "YOU"}
                    </span>
                    <p>{item.text}</p>
                    {typeof item.example_path === "string" &&
                      item.example_path && (
                        <img
                          className="example-image"
                          src={imageUrl(item.example_path)}
                          alt="Generated style example"
                        />
                      )}
                  </article>
                ))}
                {snapshot.busy?.id === session.id && (
                  <div className="thinking">
                    <LoaderCircle size={16} className="spin" />
                    Luna is{" "}
                    {session.retry_sample
                      ? "creating an example"
                      : "looking closely"}
                    …
                  </div>
                )}
                {typeof session.save_review_message === "string" && session.save_review_message && <p className="field-help">{session.save_review_message}</p>}
                {session.last_error && (
                  <div className="error-text">
                    <p>{session.last_error}</p>
                    <button
                      disabled={!!snapshot.busy}
                      onClick={() =>
                        void run("discussReference", {
                          id: session.id,
                          message: "",
                          retry: true,
                        })
                      }
                    >
                      Retry discussion
                    </button>
                  </div>
                )}
              </div>
              {replies.length > 0 && !snapshot.busy && (
                <div className="quick-replies">
                  {replies.map((reply) => (
                    <button key={reply} onClick={() => void send(reply)}>
                      {reply}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="message-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
                }}
              >
                <textarea
                  aria-label="Message Luna"
                  rows={3}
                  placeholder="Tell Luna what you like, or ask about a detail…"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (message.trim() && !snapshot.busy) void send();
                    }
                  }}
                />
                <div>
                  <button
                    type="button"
                    disabled={!!snapshot.busy || !session.messages.length}
                    onClick={() =>
                      void run("discussReference", {
                        id: session.id,
                        message: "",
                        sample: true,
                      })
                    }
                  >
                    <WandSparkles size={14} />
                    Show an example
                  </button>
                  <button
                    className="primary"
                    disabled={!!snapshot.busy || !message.trim()}
                  >
                    Send
                    <ArrowUpRight size={16} />
                  </button>
                </div>
              </form>
              <small className="discussion-billing">
                Each turn and visual example uses your OpenAI API key.
              </small>
            </div>
          </>
        ) : (
          <div className="learning-empty">
            <Images size={52} />
            <h2>Bring an image worth studying.</h2>
            <p>
              Attach a PNG or paste image pixels from your clipboard.
              <br />
              Discuss the details and save the style choices you want to keep.
            </p>
            <div className="row">
              <button
                className="primary"
                disabled={!!snapshot.busy}
                onClick={onNew}
              >
                <ImagePlus size={16} />
                Choose a reference
              </button>
              <button disabled={!!snapshot.busy} onClick={onPaste}>
                Paste image
              </button>
            </div>
          </div>
        )}
      </div>
      {anchorSession && <LearningStyleAnchorDialog key={anchorSession.id} session={anchorSession} onClose={() => setAnchorSession(undefined)} />}
      {review && session && (
        <Modal
          title="Save reference preferences to the art guide"
          wide
          onClose={() => setReview(false)}
        >
          <div className="guide-review">
            <div>
              <span className="eyebrow">{module === "creatures" ? "CURRENT CREATURE GUIDE" : "CURRENT GLOBAL GUIDE"}</span>
              <pre>
                {
                  [...snapshot.library.guides]
                    .reverse()
                    .find((x) => x.scope === (module === "creatures" ? "creature" : "global"))?.text
                }
              </pre>
            </div>
            <div>
              <span className="eyebrow">PREFERENCES TO ADD</span>
              <pre>{session.instruction_proposals}</pre>
            </div>
          </div>
          <p className="field-help">
            Saving checks these preferences against the current guide. Covered rules are skipped; conflicts remain for review. New preferences create a guide version. This text check uses the API.
          </p>
          <div className="modal-actions">
            <button onClick={() => setReview(false)}>Cancel</button>
            <button
              className="primary"
              disabled={!!snapshot.busy}
              onClick={async () => {
                await run("applyLearning", session.id);
                setReview(false);
              }}
            >
              Save new guide version
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function GuideScreen({ sceneId, module }: { sceneId: string; module: StudioModule }) {
  const { snapshot, run, notify } = useStudio(),
    [scope, setScope] = useState<Guide["scope"]>(module === "creatures" ? "creature" : "global"),
    [text, setText] = useState(""),
    [historyId, setHistoryId] = useState(""),
    [mergeRuleIds, setMergeRuleIds] = useState<string[]>([]),
    [mergeProposal, setMergeProposal] = useState<{ guideId: string; ruleIds: string[]; originals: { text: string; applies_to: string }[]; mergedRule: string } | null>(null),
    [dirty, setDirty] = useState(false);
  const guides = [...snapshot.library.guides]
      .reverse()
      .filter(
        (x) =>
          x.scope === scope && (scope !== "scene" || x.scene_id === sceneId),
      ),
    current = guides[0],
    historical = guides.find((x) => x.id === historyId);
  const ruleSource = (source: NonNullable<Guide["rules"]>[number]["source"]) => {
    const library = snapshot.library;
    if (source.kind === "highlight") {
      const annotation = library.annotations.find((a) => a.id === source.id);
      return annotation ? `Highlighted feedback: ${annotation.comment}` : "Highlighted feedback";
    }
    if (source.kind === "reference") {
      const session = library.learn_sessions.find((s) => s.id === source.id);
      return session ? `Reference: ${session.reference_name}` : "Reference discussion";
    }
    if (source.kind === "score") {
      const feedback = library.feedback.find((f) => f.id === source.id);
      const practice = library.style_sessions.find((s) => s.id === source.id);
      const scene = library.scenes.find((s) => s.id === (feedback?.scene_id || practice?.scene_id));
      return `${practice ? "Style practice" : "Style feedback"}${scene ? `: ${scene.title}` : ""}${feedback?.score ? ` · ${feedback.score}/10` : ""}`;
    }
    return source.kind === "seed" ? "Original guide" : "Guide edit";
  };
  useEffect(() => {
    setText(current?.text || "");
    setDirty(false);
    setHistoryId("");
    setMergeRuleIds([]);
    setMergeProposal(null);
  }, [current?.id, scope, sceneId]);
  const activeRules = current?.rules?.filter((rule) => rule.status === "active") || [];
  const repeatedRules = useMemo(() => ruleRepeatReport(snapshot.library.annotations).rules,
    [snapshot.library.annotations]);
  const selectedTopic = activeRules.find((rule) => mergeRuleIds.includes(rule.id))?.applies_to.replace(/\s+/g, " ").trim().toLowerCase() || "";
  return (
    <div className="page guide-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">THE LANGUAGE OF YOUR WORLD</span>
          <h1>
            Art guide<span className="heading-dot">.</span>
          </h1>
          <Help summary="About the art guide"><p>Persistent instructions that shape every future image.</p></Help>
        </div>
        <button
          className="primary"
          disabled={!!snapshot.busy || !dirty || !text.trim()}
          onClick={async () => {
            await run("saveGuide", { text, scope, sceneId });
            notify("Saved a new art guide version.");
          }}
        >
          <Check size={16} />
          Save new version
        </button>
      </div>
      <div className="tabs guide-tabs">
        {(module === "creatures" ? ["creature", "scene"] as const : ["global", "environment", "scene"] as const).map((value) => (
          <button
            disabled={value === "scene" && !sceneId}
            className={value === scope ? "active" : ""}
            key={value}
            onClick={() => {
              if (
                dirty &&
                !window.confirm("Switch guides and discard your unsaved edits?")
              )
                return;
              setScope(value);
            }}
          >
            {value === "creature" ? "Creature drawing style" : value === "global"
              ? "Global drawing style"
              : value === "environment"
                ? "Environment profile"
                : module === "creatures" ? "Selected creature" : "Selected scene"}
          </button>
        ))}
      </div>
      <div className="guide-layout">
        <div className="guide-editor">
          <div className="editor-heading">
            <span className="eyebrow">{scope.toUpperCase()} INSTRUCTIONS</span>
            <span>
              {dirty
                ? "Unsaved edits"
                : current
                  ? `Saved ${date(current.created_at)}`
                  : "No guide yet"}
            </span>
          </div>
          <textarea
            aria-label="Art guide text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setDirty(true);
            }}
            spellCheck={false}
            placeholder="Write the reusable art instructions for this scope…"
          />
          <p className="field-help">
            Changes apply to future requests. Each saved request keeps its
            original guide snapshots.
          </p>
          {!!current?.rules?.length && <details className="rule-catalog">
            <summary>Preference sources and scope · {activeRules.length} active</summary>
            {current.rules.map((rule) => <p key={rule.id}>
              {rule.status === "active" && <label className="merge-rule-select">
                <input type="checkbox" aria-label={`Select rule: ${rule.text}`} checked={mergeRuleIds.includes(rule.id)}
                  disabled={!!snapshot.busy || dirty || !!historical || (!!selectedTopic && selectedTopic !== rule.applies_to.replace(/\s+/g, " ").trim().toLowerCase() && !mergeRuleIds.includes(rule.id))}
                  onChange={() => setMergeRuleIds((selected) => selected.includes(rule.id)
                    ? selected.filter((id) => id !== rule.id) : [...selected, rule.id])} />
                <span>Select for merge</span>
              </label>}
              <b>{rule.status === "active" ? rule.confidence === "inferred" ? "Inferred from scores" : "Explicit instruction" : rule.status === "superseded" ? "Replaced" : "Retired"}</b>
              <br />{rule.text}<br /><small>Applies to: {rule.applies_to}<br />{(rule.contributors?.length ? rule.contributors : [{ source: rule.source, applies_to: rule.applies_to, confidence: rule.confidence }])
                .map((item) => `${item.confidence === "inferred" ? "Score-inferred" : "Explicit"} · ${ruleSource(item.source)}`)
                .filter((value, index, all) => all.indexOf(value) === index).join("; ")}</small>
              {repeatedRules.filter((group) => group.rule_key === learnedRuleKey(rule.text)).map((group) => <small
                key={`${group.decision}:${group.rule_key}`} className={`rule-repeat-summary${group.flagged ? " flagged" : ""}`}>
                {group.decision === "covered" ? "Covered again" : "Conflict repeated"} in {group.distinct_scene_count} {group.distinct_scene_count === 1 ? "scene" : "scenes"} across {group.distinct_scene_revision_count} {group.distinct_scene_revision_count === 1 ? "version" : "versions"}
                {group.latest_date ? ` · latest ${date(group.latest_date)}` : ""}
                {group.flagged && <><br />Not changing the result. Consider a style anchor or the tile workflow.</>}
              </small>)}
              {rule.superseded_by && <small><br />Replaced by: {rule.superseded_by}</small>}
            </p>)}
          </details>}
          {activeRules.length >= 2 && <div className="merge-rule-actions">
            <button disabled={!!snapshot.busy || dirty || !!historical || mergeRuleIds.length < 2 || !current}
              onClick={async () => {
                if (!current) return;
                const selected = activeRules.filter((rule) => mergeRuleIds.includes(rule.id));
                const mergedRule = await run("requestGuideRuleMerge", {
                  guideId: current.id, ruleIds: selected.map((rule) => rule.id), scope, sceneId,
                });
                if (mergedRule) setMergeProposal({ guideId: current.id, ruleIds: selected.map((rule) => rule.id),
                  originals: selected.map(({ text, applies_to }) => ({ text, applies_to })), mergedRule });
              }}>
              Merge rules on this topic{mergeRuleIds.length >= 2 ? ` (${mergeRuleIds.length} selected)` : ""}
            </button>
            <span>{mergeRuleIds.length < 2 ? "Select two or more active rules with the same topic." : "Review the suggested wording before saving."}</span>
          </div>}
        </div>
        <aside className="guide-history">
          <span className="eyebrow">VERSION HISTORY</span>
          {guides.map((guide, index) => (
            <button
              className={guide.id === historyId ? "selected" : ""}
              key={guide.id}
              onClick={() => setHistoryId(guide.id)}
            >
              <span className="history-point" />
              <span>
                <strong>
                  Version {guides.length - index}
                  {index === 0 && <b>Current</b>}
                </strong>
                <small>{new Date(guide.created_at).toLocaleString()}</small>
                <small>
                  {guide.source_style_session_id
                    ? "Learned from practice"
                    : guide.source_annotation_id
                      ? "Learned from highlight"
                      : guide.source_feedback_id
                        ? "Learned from a kept version"
                        : guide.source_learning_session_id
                          ? "Learned from reference"
                          : guide.restored_from_id
                            ? "Restored revision"
                            : "Saved instructions"}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
          {!guides.length && (
            <p className="muted">
              Save instructions to start this guide’s history.
            </p>
          )}
        </aside>
      </div>
      {mergeProposal && <Modal title="Merge rules on this topic" wide onClose={() => setMergeProposal(null)}>
        <p>Compare the selected rules with the suggested wording. Saving creates a new guide version and marks the originals as replaced.</p>
        <div className="merge-rule-originals">
          {mergeProposal.originals.map((rule, index) => <div key={index}>
            <b>Original rule {index + 1}</b>
            <p>{rule.text}</p>
            <small>Applies to: {rule.applies_to}</small>
          </div>)}
        </div>
        <label className="merge-rule-editor">Suggested merged rule
          <textarea aria-label="Suggested merged rule" value={mergeProposal.mergedRule}
            onChange={(event) => setMergeProposal({ ...mergeProposal, mergedRule: event.target.value })} />
        </label>
        <div className="modal-actions">
          <button onClick={() => setMergeProposal(null)}>Discard</button>
          <button disabled={!!snapshot.busy || !mergeProposal.mergedRule.trim()} className="primary"
            onClick={async () => {
              const saved = await run("saveGuideRuleMerge", {
                guideId: mergeProposal.guideId, ruleIds: mergeProposal.ruleIds,
                mergedRule: mergeProposal.mergedRule, scope, sceneId,
              });
              if (saved) {
                setMergeProposal(null);
                setMergeRuleIds([]);
                setDirty(false);
                notify("Saved a new art guide version with the merged rule.");
              }
            }}>
            <Check size={16} /> Save merged rule
          </button>
        </div>
      </Modal>}
      {historical && (
        <Modal title="Art guide revision" wide onClose={() => setHistoryId("")}>
          {typeof historical.summary === "string" && historical.summary ? <p>{historical.summary}</p> : null}
          {Array.isArray(historical.evidence) ? historical.evidence.map((item, index) => (
            <p className="field-help" key={index}>{String((item as Record<string, unknown>).observation || "")}</p>
          )) : null}
          <pre className="prompt-text">{historical.text}</pre>
          <div className="modal-actions">
            <button onClick={() => setHistoryId("")}>Close</button>
            <button
              disabled={!!snapshot.busy || historical.id === current?.id}
              className="primary"
              onClick={async () => {
                await run("saveGuide", {
                  text: historical.text,
                  scope,
                  sceneId,
                  restoreId: historical.id,
                });
                setHistoryId("");
              }}
            >
              <Undo2 size={15} />
              Restore as a new version
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function SettingsScreen({ onCreated }: { onCreated: (id: string) => void }) {
  const { snapshot, run, notify } = useStudio(),
    { settings, busy } = snapshot;
  const [apiKey, setApiKey] = useState(""),
    [remember, setRemember] = useState(settings.rememberKey),
    [randomModule, setRandomModule] = useState<StudioModule | null>(null);
  return (
    <div className="page settings-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">MAKE ROOM FOR YOUR WORK</span>
          <h1>
            Studio settings<span className="heading-dot">.</span>
          </h1>
          <Help summary="About settings"><p>Your connection, local library, and working preferences.</p></Help>
        </div>
      </div>
      <section className="settings-section appearance-section">
        <div><h2>Workspace appearance</h2><p>Your layout, remembered between launches.</p></div>
        <AppearancePanel />
      </section>
      <section className="settings-section">
        <div>
          <span className="eyebrow">01 / CONNECTION</span>
          <h2>OpenAI API</h2>
          <p>Use your own key for image generation and visual discussions.</p>
        </div>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            await run("saveSettings", {
              apiKey: apiKey || undefined,
              rememberKey: remember,
            });
            setApiKey("");
          }}
        >
          <span
            className={
              "connection-badge " + (settings.hasKey ? "connected" : "")
            }
          >
            {settings.hasKey ? <Check size={14} /> : <Settings2 size={14} />}
            {settings.hasKey ? "API key connected" : "No API key connected"}
          </span>
          <label>
            API key
            <input
              aria-label="OpenAI API key"
              type="password"
              autoComplete="off"
              placeholder={
                settings.hasKey
                  ? "A key is already configured. Enter a new one to replace it."
                  : "sk-…"
              }
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Remember key securely on this computer
          </label>
          <p className="field-help">
            {settings.secureStorage
              ? "Remembered keys are encrypted using your operating system’s secure storage."
              : "Secure storage is unavailable. Disable remembering to use a session-only key."}
          </p>
          <div className="row">
            <button className="primary" disabled={!!busy}>
              <Check size={15} />
              Save connection
            </button>
            <button
              type="button"
              disabled={!!busy || !settings.hasKey}
              onClick={() =>
                void run("saveSettings", {
                  rememberKey: remember,
                  clearKey: true,
                })
              }
            >
              Clear key
            </button>
          </div>
          <p className="field-help">
            API requests are billed separately from ChatGPT subscriptions.
          </p>
        </form>
      </section>
      <section className="settings-section">
        <div>
          <span className="eyebrow">02 / LOCAL STORAGE</span>
          <h2>Your image library</h2>
          <p>
            Original PNGs, frozen prompts, guide revisions, and conversations.
          </p>
        </div>
        <div>
          <label>
            Active library folder
            <div className="path-display">{settings.libraryPath}</div>
          </label>
          <div className="row wrap">
            <button
              disabled={!!busy}
              onClick={() => void run("selectLibrary", undefined)}
            >
              <FolderOpen size={16} />
              Open or create library
            </button>
            <button
              disabled={!!busy}
              onClick={async () => {
                await run("importGodot", undefined);
              }}
            >
              <Copy size={16} />
              Copy a Godot library
            </button>
          </div>
          <Help summary="Library details"><p className="field-help">
            The copy opens separately in this app. Your original Godot library
            remains available. Close Godot before copying so its latest records
            are included.
          </p>
          {settings.canImportGodot && (
            <div className="detected-library">
              <span className="eyebrow">GODOT LIBRARY FOUND</span>
              <p>{settings.godotLibraryPath}</p>
            </div>
          )}
          <p className="field-help">
            When opening the same folder directly, run one version of the app at
            a time. Outside changes are detected before writing.
          </p></Help>
        </div>
      </section>
      <section className="settings-section">
        <div>
          <span className="eyebrow">03 / RANDOM GENERATION</span>
          <h2>Your option lists</h2>
          <p>Customize the choices behind Random scene and Random creature.</p>
        </div>
        <div><div className="row wrap"><button onClick={() => setRandomModule("scenes")}><Settings2 size={16} />Edit scene options</button><button onClick={() => setRandomModule("creatures")}><Settings2 size={16} />Edit creature options</button></div><p className="field-help">Manage settings, species, professions, frequencies, output sizes and default design notes. You can also open these controls from either Random button.</p></div>
      </section>
      {randomModule && <RandomStudio module={randomModule} edit onClose={() => setRandomModule(null)} onCreated={onCreated} />}
      <section className="settings-section">
        <div>
          <span className="eyebrow">04 / GENERATION</span>
          <h2>Models and output</h2>
          <p>The same model choices and artwork rules as your Godot app.</p>
        </div>
        <div className="model-details">
          <div>
            <span>Main model</span>
            <code>{MAIN_MODEL}</code>
          </div>
          <div>
            <span>Image tool</span>
            <code>{IMAGE_MODEL}</code>
          </div>
          <div>
            <span>Output</span>
            <strong>One PNG · Medium quality</strong>
          </div>
          <div>
            <span>Request storage</span>
            <strong>Local snapshots · Provider store: false</strong>
          </div>
          <p className="field-help">
            Landscape, square, and portrait requests use the corresponding
            supported output size. Images remain immutable after import.
          </p>
        </div>
      </section>
    </div>
  );
}
function UsageScreen() {
  const { snapshot } = useStudio(),
    { library } = snapshot;
  const ledger = collectUsageLedger(library);
  const records = ledger.entries;
  const localDay = (text: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(text));
  const today = localDay(new Date().toISOString()),
    month = today.slice(0, 7),
    localDate = new Date(today + "T00:00:00Z"),
    weekday = localDate.getUTCDay(),
    weekStart = new Date(localDate.getTime() - ((weekday + 6) % 7) * 86400000)
      .toISOString()
      .slice(0, 10);
  const periods = [
    ["Today", records.filter((x) => x.createdAt && localDay(x.createdAt) === today)],
    [
      "This week",
      records.filter(
        (x) => x.createdAt && localDay(x.createdAt) >= weekStart && localDay(x.createdAt) <= today,
      ),
    ],
    [
      "This month",
      records.filter((x) => x.createdAt && localDay(x.createdAt).startsWith(month)),
    ],
    ["All time", records],
  ] as const;
  const formatTokens = (value: number | null) =>
    value === null ? "Unavailable" : value.toLocaleString();
  const tokenTotal = (summary: ReturnType<typeof summarizeUsage>) => {
    const { inputTokens, outputTokens, fieldTotals } = summary.responseUsage;
    if (inputTokens !== null || outputTokens !== null)
      return (inputTokens ?? 0) + (outputTokens ?? 0);
    return fieldTotals.total_tokens ?? null;
  };
  const formatScope = (scope: (typeof records)[number]["responseUsage"]) => {
    if (scope.availability === "unavailable") return "Usage unavailable";
    if (scope.availability === "not_applicable") return "Not applicable";
    if (scope.inputTokens !== null || scope.outputTokens !== null)
      return "in " + formatTokens(scope.inputTokens) + " / out " + formatTokens(scope.outputTokens);
    const total = scope.fields.total_tokens;
    return total === undefined ? "Usage recorded" : total.toLocaleString() + " total";
  };
  const allTime = summarizeUsage(records, ledger);
  return (
    <div className="page usage-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">A CLEAR VIEW OF YOUR ACTIVITY</span>
          <h1>
            Studio usage<span className="heading-dot">.</span>
          </h1>
          <Help summary="About usage records"><p>Local records, grouped in São Paulo time.</p></Help>
          <p className="field-help">
            {ledger.duplicateResponseRecords.toLocaleString()} duplicate response records removed ·{" "}
            {ledger.inconsistentDuplicateRecords.toLocaleString()} inconsistent duplicate groups flagged
          </p>
        </div>
      </div>
      <div className="usage-cards">
        {periods.map(([label, items]) => {
          const summary = summarizeUsage(items, ledger);
          const total = tokenTotal(summary);
          return (
            <div key={label}>
              <span className="eyebrow">{label.toUpperCase()}</span>
              <strong>
                {summary.requestCount.toLocaleString()}
                <small>requests</small>
              </strong>
              <p>{formatTokens(total)} response tokens reported</p>
              <span className="muted small">
                {summary.costEstimates.totalUsd !== null &&
                summary.costEstimates.completeRequests === summary.requestCount
                  ? "$" + summary.costEstimates.totalUsd.toFixed(4) + " complete estimate"
                  : "Cost unavailable"}
              </span>
              <span className="muted small">
                {summary.responseUsage.recordedRequests.toLocaleString()} response usage recorded ·{" "}
                {summary.responseUsage.unavailableRequests.toLocaleString()} unavailable
              </span>
            </div>
          );
        })}
      </div>
      <Help summary="How usage is counted" className="usage-help">
        <p>
          Response (main model) and image-tool usage are separate accounting scopes. A recorded zero differs from unavailable usage;
          missing measurements are not treated as zero. These local records may omit provider usage and are not
          an account bill. Dollar estimates appear only when every request has a complete estimate; no image price is inferred.
          Cached input: {formatTokens(allTime.responseUsage.cacheReadTokens)} across{" "}
          {allTime.responseUsage.cacheReadRequests.toLocaleString()} requests · cache writes:{" "}
          {formatTokens(allTime.responseUsage.cacheWriteTokens)} across{" "}
          {allTime.responseUsage.cacheWriteRequests.toLocaleString()} requests. Image-tool usage:{" "}
          {allTime.toolUsage.unavailableRequests.toLocaleString()} unavailable and{" "}
          {allTime.toolUsage.notApplicableRequests.toLocaleString()} not applicable.
        </p>
      </Help>
      <h2 className="section-title">Recent activity</h2>
      <div className="activity-table">
        <div className="activity-header">
          <span>Request</span>
          <span>Type / result</span>
          <span>Response / image-tool usage</span>
          <span>Date</span>
        </div>
        {records
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 40)
          .map((item) => (
            <div key={item.key}>
              <span>
                <Sparkles size={15} />
                {item.title}
              </span>
              <span>
                {usageCategoryLabel(item.category)} · {item.status.replaceAll("_", " ")}
              </span>
              <span>
                Response {formatScope(item.responseUsage)} · image tool {formatScope(item.toolUsage)}
                {item.responseUsage.cacheReadTokens !== null
                  ? " · cached " + item.responseUsage.cacheReadTokens.toLocaleString()
                  : ""}
              </span>
              <span>
                {item.createdAt ? new Date(item.createdAt).toLocaleString(undefined, {
                  timeZone: "America/Sao_Paulo",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                }) : "Date unavailable"}
              </span>
            </div>
          ))}
        {!records.length && (
          <p className="muted empty-activity">
            Your API activity will appear here after the first request.
          </p>
        )}
      </div>
    </div>
  );
}
