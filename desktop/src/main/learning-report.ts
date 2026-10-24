import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { Annotation, Library, Scene } from "../shared/types";

const sha256 = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const wallTerm = /\bwalls?\b/i;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";

export interface WallLearningSceneCount {
  scene_id: string;
  scene_title: string;
  scene_created_at: string;
  week_start_utc: string;
  wall_notes: number;
  completed_no_change: number;
  review_decisions: Record<string, number>;
}

export interface WallLearningWeekCount {
  week_start_utc: string;
  scenes_created: number;
  scenes_with_wall_notes: number;
  wall_notes: number;
  completed_no_change: number;
  wall_notes_per_scene: number;
  review_decisions: Record<string, number>;
}

export interface WallLearningReport {
  schemaVersion: 1;
  generatedAt: string;
  sourceManifestSha256: string;
  sourceManifestReadOnlyVerified: boolean;
  method: string[];
  totals: {
    scenes: number;
    scenes_with_wall_notes: number;
    wall_notes: number;
    completed_no_change: number;
    unmatched_wall_notes: number;
    first_wall_note_created_at: string;
    last_wall_note_created_at: string;
    review_decisions: Record<string, number>;
  };
  byScene: WallLearningSceneCount[];
  byWeek: WallLearningWeekCount[];
}

export interface WrittenWallLearningReport {
  jsonPath: string;
  markdownPath: string;
  report: WallLearningReport;
}

function isWithin(parent: string, candidate: string) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative));
}

/** Resolve a not-yet-created output path through its closest existing ancestor. */
function canonicalPotentialPath(value: string): string {
  let cursor = path.resolve(value);
  const missing: string[] = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    missing.unshift(path.basename(cursor));
    cursor = parent;
  }
  return path.resolve(fs.realpathSync(cursor), ...missing);
}

function weekStartUtc(createdAt: string): string {
  const timestamp = Date.parse(createdAt);
  if (!Number.isFinite(timestamp)) return "unknown";
  const date = new Date(timestamp);
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - daysSinceMonday);
  return date.toISOString().slice(0, 10);
}

function wallRelated(annotation: Annotation): boolean {
  if (wallTerm.test(clean(annotation.comment))) return true;
  const turns = Array.isArray(annotation.turns) ? annotation.turns : [];
  return turns.some((turn) => turn && clean(turn.role).toLowerCase() === "user" && wallTerm.test(clean(turn.text)));
}

function addDecision(counts: Record<string, number>, annotation: Annotation) {
  const decision = clean(annotation.global_rule_review_decision) || "not_recorded";
  counts[decision] = (counts[decision] || 0) + 1;
}

function mergeCounts(target: Record<string, number>, source: Record<string, number>) {
  for (const [decision, count] of Object.entries(source)) target[decision] = (target[decision] || 0) + count;
}

/** Count wall-related annotation records and their saved learning outcomes without mutating the library. */
export function buildWallLearningReport(
  library: Pick<Library, "scenes" | "annotations">,
  sourceManifestSha256 = "",
  generatedAt = new Date().toISOString(),
  sourceManifestReadOnlyVerified = true,
): WallLearningReport {
  const scenes = (Array.isArray(library.scenes) ? library.scenes : [])
    .filter((scene): scene is Scene => !!scene && typeof scene.id === "string")
    .slice()
    .sort((a, b) => {
      const aTime = Date.parse(a.created_at), bTime = Date.parse(b.created_at);
      const aValid = Number.isFinite(aTime), bValid = Number.isFinite(bTime);
      if (aValid && bValid && aTime !== bTime) return aTime - bTime;
      if (aValid !== bValid) return aValid ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
  const byId = new Map<string, WallLearningSceneCount>();
  for (const scene of scenes) byId.set(scene.id, {
    scene_id: scene.id,
    scene_title: clean(scene.title),
    scene_created_at: clean(scene.created_at),
    week_start_utc: weekStartUtc(clean(scene.created_at)),
    wall_notes: 0,
    completed_no_change: 0,
    review_decisions: {},
  });

  let wallNotes = 0;
  let completedNoChange = 0;
  let unmatchedWallNotes = 0;
  const reviewDecisions: Record<string, number> = {};
  const noteDates: string[] = [];
  const annotations = Array.isArray(library.annotations) ? library.annotations : [];
  for (const annotation of annotations) {
    if (!annotation || !wallRelated(annotation)) continue;
    wallNotes++;
    const createdAt = clean(annotation.created_at);
    if (createdAt && Number.isFinite(Date.parse(createdAt))) noteDates.push(createdAt);
    addDecision(reviewDecisions, annotation);
    if (annotation.global_guide_learning_status === "completed_no_change") completedNoChange++;
    const scene = byId.get(clean(annotation.scene_id));
    if (!scene) {
      unmatchedWallNotes++;
      continue;
    }
    scene.wall_notes++;
    if (annotation.global_guide_learning_status === "completed_no_change") scene.completed_no_change++;
    addDecision(scene.review_decisions, annotation);
  }

  const byScene = [...byId.values()];
  const weeks = new Map<string, WallLearningWeekCount>();
  for (const scene of byScene) {
    let week = weeks.get(scene.week_start_utc);
    if (!week) {
      week = {
        week_start_utc: scene.week_start_utc,
        scenes_created: 0,
        scenes_with_wall_notes: 0,
        wall_notes: 0,
        completed_no_change: 0,
        wall_notes_per_scene: 0,
        review_decisions: {},
      };
      weeks.set(scene.week_start_utc, week);
    }
    week.scenes_created++;
    week.wall_notes += scene.wall_notes;
    week.completed_no_change += scene.completed_no_change;
    if (scene.wall_notes) week.scenes_with_wall_notes++;
    mergeCounts(week.review_decisions, scene.review_decisions);
  }
  const byWeek = [...weeks.values()].sort((a, b) => a.week_start_utc.localeCompare(b.week_start_utc));
  for (const week of byWeek)
    week.wall_notes_per_scene = week.scenes_created ? week.wall_notes / week.scenes_created : 0;

  const sortedDates = noteDates.sort();
  return {
    schemaVersion: 1,
    generatedAt,
    sourceManifestSha256,
    sourceManifestReadOnlyVerified,
    method: [
      "Count each annotation once when its comment or any user turn contains the whole word wall or walls, case-insensitively.",
      "Assign notes to their scene and its UTC creation week (weeks start Monday); keep scenes with zero wall notes in the denominator for notes per new scene.",
      "Count completed_no_change from global_guide_learning_status and report global_rule_review_decision values beside those outcomes.",
      "Annotations that refer to a missing scene remain in the total and are listed as unmatched; they are excluded from scene-week rates.",
      "Read the selected manifest directly. The report does not open, migrate, recover or save the library.",
    ],
    totals: {
      scenes: byScene.length,
      scenes_with_wall_notes: byScene.filter((scene) => scene.wall_notes > 0).length,
      wall_notes: wallNotes,
      completed_no_change: completedNoChange,
      unmatched_wall_notes: unmatchedWallNotes,
      first_wall_note_created_at: sortedDates[0] || "",
      last_wall_note_created_at: sortedDates.at(-1) || "",
      review_decisions: reviewDecisions,
    },
    byScene,
    byWeek,
  };
}

function markdown(report: WallLearningReport) {
  const dates = report.totals.first_wall_note_created_at && report.totals.last_wall_note_created_at
    ? `${report.totals.first_wall_note_created_at.slice(0, 10)} to ${report.totals.last_wall_note_created_at.slice(0, 10)}`
    : "unavailable";
  const noteLabel = report.totals.wall_notes === 1 ? "wall-related note" : "wall-related notes";
  const sceneLabel = report.totals.scenes_with_wall_notes === 1 ? "scene" : "scenes";
  const decisions = (values: Record<string, number>) => Object.keys(values).length
    ? Object.entries(values).sort(([a], [b]) => a.localeCompare(b)).map(([key, count]) => `${key}: ${count}`).join(", ")
    : "—";
  const sceneRows = report.byScene.map((scene) =>
    `| ${scene.scene_created_at.slice(0, 10) || "Unknown"} | ${scene.week_start_utc} | ${scene.scene_title.replaceAll("|", "\\|")} | ${scene.wall_notes} | ${scene.completed_no_change} | ${decisions(scene.review_decisions)} |`);
  const weekRows = report.byWeek.map((week) =>
    `| ${week.week_start_utc} | ${week.scenes_created} | ${week.scenes_with_wall_notes} | ${week.wall_notes} | ${week.completed_no_change} | ${week.wall_notes_per_scene.toFixed(2)} | ${decisions(week.review_decisions)} |`);
  return [
    "# Wall learning report",
    "",
    `Generated: ${report.generatedAt}`,
    `Source manifest SHA-256: \`${report.sourceManifestSha256}\``,
    `Source unchanged during collection: ${report.sourceManifestReadOnlyVerified ? "yes" : "no; inspect the source before relying on this report"}`,
    "",
    "## Current baseline",
    "",
    `**${report.totals.wall_notes} ${noteLabel} across ${report.totals.scenes_with_wall_notes} ${sceneLabel}**; ${report.totals.completed_no_change} ended with \`completed_no_change\`. Wall-note creation dates: ${dates}.`,
    `Library scenes included in the per-scene and weekly tables: ${report.totals.scenes}. Unmatched wall notes: ${report.totals.unmatched_wall_notes}.`,
    "",
    "The success signal is wall notes per newly created scene. Read the weekly rate over at least five scenes; one scene is not evidence of a trend. Weeks are based on scene creation dates, Monday through Sunday in UTC.",
    "",
    "## Weekly trend",
    "",
    "| Week starts (UTC) | Scenes created | Scenes with wall notes | Wall notes | Completed no change | Wall notes per scene | Review decisions |",
    "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ...(weekRows.length ? weekRows : ["| — | 0 | 0 | 0 | 0 | 0.00 | — |"]),
    "",
    "## Scene counts in creation order",
    "",
    "| Created (UTC) | Week starts (UTC) | Scene | Wall notes | Completed no change | Review decisions |",
    "| --- | --- | --- | ---: | ---: | --- |",
    ...(sceneRows.length ? sceneRows : ["| — | — | No scenes | 0 | 0 | — |"]),
    "",
    "## Method",
    "",
    ...report.method.map((item) => `- ${item}`),
    "",
  ].join("\n");
}

/** Read and report a manifest without opening it through LibraryStore. */
export function writeWallLearningReport(sourceManifestPath: string, outputDirectory: string): WrittenWallLearningReport {
  if (!sourceManifestPath?.trim() || !outputDirectory?.trim())
    throw new Error("Provide both a source manifest file and an explicit output folder.");
  const sourcePath = path.resolve(sourceManifestPath);
  const outputPath = path.resolve(outputDirectory);
  if (!fs.statSync(sourcePath).isFile()) throw new Error("The source path must be a library manifest file.");
  const libraryRoot = fs.realpathSync(path.dirname(sourcePath));
  const canonicalOutput = canonicalPotentialPath(outputPath);
  if (isWithin(libraryRoot, canonicalOutput)) throw new Error("Choose an output folder outside the production library.");

  const sourceBytes = fs.readFileSync(sourcePath);
  const sourceManifestSha256 = sha256(sourceBytes);
  let parsed: unknown;
  try { parsed = JSON.parse(sourceBytes.toString("utf8")); }
  catch { throw new Error("The source manifest is not valid JSON."); }
  if (!isRecord(parsed) || !Array.isArray(parsed.scenes) || !Array.isArray(parsed.annotations))
    throw new Error("The selected manifest must contain scene and annotation collections.");
  const generatedAt = new Date().toISOString();
  const sourceManifestReadOnlyVerified = sha256(fs.readFileSync(sourcePath)) === sourceManifestSha256;
  const report = buildWallLearningReport(parsed as unknown as Library, sourceManifestSha256, generatedAt, sourceManifestReadOnlyVerified);

  fs.mkdirSync(outputPath, { recursive: true });
  const safeTimestamp = generatedAt.replaceAll(":", "-").replaceAll(".", "-");
  const base = `wall-learning-${safeTimestamp}`;
  const jsonPath = path.join(outputPath, `${base}.json`);
  const markdownPath = path.join(outputPath, `${base}.md`);
  fs.writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
  fs.writeFileSync(markdownPath, markdown(report), { flag: "wx" });
  return { jsonPath, markdownPath, report };
}
