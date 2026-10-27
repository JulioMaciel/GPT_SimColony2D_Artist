import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "haunted-workflow-ui-"));
const output = path.resolve("test-results/haunted-workflow");
const fixture = path.resolve("tests/fixtures/stronghold-ruins.png");
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "" };
delete env.ELECTRON_RUN_AS_NODE;
fs.mkdirSync(output, { recursive: true });
let app, page;
const errors = [];
async function launch() {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env, timeout: 30000 });
  await app.evaluate(({ BrowserWindow, dialog }, fixture) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true);
      window.webContents.setBackgroundThrottling(false);
    }
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] });
    globalThis.workflowProviderCalls = 0;
    globalThis.fetch = async () => { globalThis.workflowProviderCalls++; throw Error("Offline workflow UI check"); };
  }, fixture);
  page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
}
async function close() { if (app) { const current = app; app = null; await current.close(); } }
async function openScene() { await page.locator(".scene-card").filter({ hasText: "Haunted workflow" }).click(); }
const select = index => page.locator(".revision-card").nth(index).click();
try {
  await launch();
  await page.evaluate(async () => {
    const sceneId = await window.studio.invoke("createScene", { title: "Haunted workflow", brief: "A roofless moorland shelter.", tags: [], aspect: "1536x1024" });
    let parentId = "";
    for (let i = 0; i < 3; i++) parentId = await window.studio.invoke("importPng", { sceneId, parentId });
  });
  await close();
  const manifest = path.join(data, "library", "library.json");
  const library = JSON.parse(fs.readFileSync(manifest, "utf8"));
  const scene = library.scenes[0], [v1, v2, v3] = library.revisions;
  const j2 = library.jobs.find(job => job.id === v2.job_id), j3 = library.jobs.find(job => job.id === v3.job_id);
  delete j2.wall_mode; delete j3.wall_mode;
  const keys = ["outlines", "wall_faces", "wall_height", "rock_facets"];
  const targets = { ...v1.targets, outlines: 65, wall_faces: 25, wall_height: 15, rock_facets: -10 };
  const controls = keys.map(key => ({ id: `control-${key}`, control_key: key, revision_id: v1.id,
    from_value: v1.targets[key], to_value: targets[key], comment: `Adjust ${key}.`, instruction: `Adjust ${key}.`,
    label: key, turns: [], status: "ready" }));
  const marks = ["Region 01", "Region 02"].map((label, i) => ({ id: `haunted-highlight-${i}`, created_at: scene.created_at,
    scene_id: scene.id, revision_id: v2.id, image_path: v2.image_path, image_hash: v2.sha256,
    guide_path: v2.image_path, points: [{ x: .2, y: .1 }, { x: .4, y: .1 }, { x: .4, y: .4 }, { x: .2, y: .4 }],
    comment: i ? "Remove the small bush" : "Make the top of the vertical walls thinner so their left and right faces are visible",
    instruction: i ? "Remove the small bush" : "Make the top of the vertical walls thinner so their left and right faces are visible",
    status: "ready", label, region_label: label, turns: [], slider_targets: {}, base_targets: v2.targets,
    clarifying_question: "", analysis_error: "", excluded_from_refinement: false }));
  library.annotations.push(...marks);
  const correction = id => ({ annotation_id: id, status: "unmet", evidence: "The requested feature remains incomplete.",
    repair_instruction: "Finish the requested change.", remaining_regions: [{ x: .2, y: .1, width: .2, height: .3 }],
    progress: { version: 1, outcome: "unchanged", evidence: "The requested feature is unchanged from Parent to Generated." } });
  Object.assign(j2, { control_requests: controls, targets, wall_convention: { id: "two-face-wall/v1", mode: "broad-faces" },
    correction_review: { id: "failed-format-review", created_at: scene.created_at, status: "uncertain", corrections: [],
      error: "The correction check returned invalid remaining-defect locations.", assessments: ["overview", "detail"].map(pass => ({ pass,
        status: "failed", prompt: "old format", corrections: [], error: "The correction check returned invalid remaining-defect locations.",
        response_text: JSON.stringify({ corrections: controls.map(control => ({ ...correction(control.id), remaining_regions: [[.2, .1, .2, .3]] })) }) })) } });
  Object.assign(j3, { control_requests: controls, targets, annotation_ids: [marks[0].id], annotation_snapshots: [marks[0]],
    include_style_changes: true, control_intent: { version: 1, selected_targets: targets, overrides: {}, choices: Object.fromEntries(keys.map(key => [key, "submit"])), include_all: true, controls: [] },
    automatic_correction: { root_job_id: j3.id, attempt: 0, limit: 3, stop_reason: "review_required" },
    correction_review: { id: "old-result-review", created_at: scene.created_at, status: "needs_changes",
      corrections: [correction(marks[0].id), ...controls.map(control => correction(control.id))] } });
  v2.targets = targets; v3.targets = targets;
  library.refinement_drafts = [{ id: "legacy-draft", scene_id: scene.id, revision_id: v3.id, created_at: scene.created_at,
    updated_at: scene.updated_at, targets, note: "", annotation_ids: [], control_choices: {}, include_style_changes: true }];
  fs.writeFileSync(manifest, JSON.stringify(library));
  await launch(); await openScene(); await select(2);
  await page.getByRole("radio", { name: "Broad faces", exact: true }).waitFor();
  assert.equal(await page.getByRole("radio", { name: "Broad faces", exact: true }).isChecked(), true);
  await page.locator(".control-intent-summary").waitFor();
  assert.equal(await page.locator(".control-intent-summary > label input[type=checkbox]").isChecked(), false);
  assert.match(await page.locator(".control-intent-summary").innerText(), /0 will run; 4 will stay pending/);
  await page.getByText("Refinement options", { exact: true }).click();
  assert.equal(await page.getByRole("checkbox", { name: /Run the two correction checks in parallel/ }).isChecked(), true);
  await page.getByRole("radio", { name: "Thin faces", exact: true }).check();
  await page.waitForFunction(async revisionId => (await window.studio.invoke("snapshot")).library.refinement_drafts.some(draft => draft.revision_id === revisionId && draft.wall_mode === "thin-faces"), v3.id);
  await select(0); await select(2);
  assert.equal(await page.getByRole("radio", { name: "Thin faces", exact: true }).isChecked(), true);
  await page.getByRole("radio", { name: "Existing wall behavior", exact: true }).check();
  await page.waitForFunction(async revisionId => (await window.studio.invoke("snapshot")).library.refinement_drafts.some(draft => draft.revision_id === revisionId && draft.wall_mode === ""), v3.id);
  await select(0); await select(2);
  await page.waitForFunction(() => document.querySelector('input[aria-label="Existing wall behavior"]')?.checked);
  await page.getByRole("radio", { name: "Broad faces", exact: true }).check();
  await page.locator(".control-intent-summary > label input[type=checkbox]").check();
  await page.waitForFunction(async revisionId => (await window.studio.invoke("snapshot")).library.refinement_drafts.some(draft => draft.revision_id === revisionId && draft.control_scope && draft.include_style_changes), v3.id);
  await close(); await launch(); await openScene(); await select(2);
  assert.equal(await page.getByRole("radio", { name: "Broad faces", exact: true }).isChecked(), true);
  assert.match(await page.locator(".control-intent-summary").innerText(), /4 will run; 0 will stay pending/);
  await page.getByRole("combobox", { name: "Correction focus", exact: true }).selectOption(marks[0].id);
  await page.waitForFunction(() => document.querySelector(".control-intent-summary")?.textContent.includes("0 will run; 4 will stay pending"));
  await page.screenshot({ path: path.join(output, "focused-workflow.png") });
  await select(1);
  await page.getByRole("button", { name: "Recover saved review (no API call)", exact: true }).click();
  await page.getByRole("heading", { name: "Needs changes", exact: true }).waitFor();
  assert.equal(await app.evaluate(() => globalThis.workflowProviderCalls), 0);
  const recovered = await page.evaluate(async () => {
    const { library } = await window.studio.invoke("snapshot");
    return library.jobs.find(job => job.id === library.revisions[1].job_id);
  });
  assert.equal(recovered.correction_review.status, "needs_changes");
  await select(2);
  await page.getByRole("button", { name: "Repair only Region 01", exact: true }).click();
  await page.waitForFunction(async () => (await window.studio.invoke("snapshot")).library.jobs.some(job => job.correction_only));
  const repair = await page.evaluate(async () => (await window.studio.invoke("snapshot")).library.jobs.find(job => job.correction_only));
  assert.equal(repair.control_requests, undefined);
  assert.equal(repair.deferred_controls.length, 4);
  assert.equal(repair.wall_convention.mode, "broad-faces");
  assert.equal(repair.generation_strategy, "masked_edit");
  assert.deepEqual(repair.annotation_ids, [marks[0].id]);
  assert.deepEqual(errors, []);
  process.stdout.write("Workflow UI passed: scoped controls, saved wall modes and reset, restart, focus, offline review recovery, and wall-only repair. Paid API calls: 0.\n");
} catch (error) {
  if (page && !page.isClosed()) {
    await page.screenshot({ path: path.join(output, "failure.png") });
    process.stderr.write((await page.locator("body").innerText()).slice(-5000) + "\n");
  }
  throw error;
} finally {
  await close();
  assert.equal(path.dirname(data), os.tmpdir()); assert.ok(path.basename(data).startsWith("haunted-workflow-ui-"));
  fs.rmSync(data, { recursive: true, force: true });
}
