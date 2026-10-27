import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-ai-review-ui-"));
const output = path.resolve("test-results/ai-review");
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
    globalThis.reviewUiProviderCalls = 0;
    globalThis.fetch = async () => { globalThis.reviewUiProviderCalls++; throw Error("Provider calls are disabled in this UI check."); };
  }, fixture);
  page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  page.on("pageerror", error => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
}
async function close() { if (app) { const current = app; app = null; await current.close(); } }
async function openScene() { await page.locator(".scene-card").filter({ hasText: "AI review layout" }).click(); }
async function size(width, height) {
  const contentWidth = await app.evaluate(({ BrowserWindow }, { width, height }) => {
    const window = BrowserWindow.getAllWindows()[0];
    window.setContentSize(width, height);
    return window.getContentSize()[0];
  }, { width, height });
  await page.waitForFunction(width => innerWidth === width, contentWidth);
}
async function bounds() {
  return page.evaluate(() => {
    const box = selector => document.querySelector(selector)?.getBoundingClientRect().toJSON();
    return { image: box(".viewer"), review: box(".ai-review-panel"), versions: box(".version-history-panel") };
  });
}
const select = index => page.locator(".revision-card").nth(index).click();
try {
  await launch();
  await page.evaluate(async () => {
    const sceneId = await window.studio.invoke("createScene", { title: "AI review layout", brief: "A medieval courtyard.", tags: [], aspect: "1536x1024" });
    let parentId = "";
    for (let i = 0; i < 6; i++) parentId = await window.studio.invoke("importPng", { sceneId, parentId });
  });
  await close();
  const manifest = path.join(data, "library", "library.json");
  const library = JSON.parse(fs.readFileSync(manifest, "utf8"));
  const scene = library.scenes[0], parent = library.revisions[0];
  const labels = ["Shading depth", "Material contrast", "Small hardware", "Decorative trim", "Foliage layering", "Shadow softness", "Rock facets", "Shape abstraction", "Wall height", "Terrain overlay", "Prop isolation", "Tree crowns"];
  const annotations = labels.map((label, index) => ({ id: `finding-${index}`, created_at: scene.created_at,
    scene_id: scene.id, revision_id: parent.id, label, region_label: label, comment: `Simplify ${label.toLowerCase()} while preserving the composition.`,
    instruction: `Use flatter, clearer ${label.toLowerCase()}.`, status: "applied", points: [{ x: .1, y: .1 }, { x: .3, y: .3 }],
    slider_targets: {}, turns: [], excluded_from_refinement: false }));
  library.annotations.push(...annotations);
  const states = ["needs_changes", "passed", "failed", "unchecked", "uncertain"];
  for (let i = 0; i < states.length; i++) {
    const revision = library.revisions[i + 1], state = states[i];
    const corrections = annotations.map((annotation, index) => ({ annotation_id: annotation.id,
      status: state === "passed" ? "satisfied" : state === "uncertain" ? "uncertain" : ["unmet", "uncertain", "satisfied"][index % 3],
      evidence: `${annotation.label} ${index % 3 === 2 || state === "passed" ? "has the requested simpler shapes and clearer separation." : "still needs comparison against the requested appearance."}`,
      repair_instruction: `Simplify the ${annotation.label.toLowerCase()}.`, remaining_regions: [{ x: .1, y: .1, width: .2, height: .2 }] }));
    const job = { id: revision.job_id, created_at: scene.created_at, scene_id: scene.id, parent_id: parent.id,
      targets: revision.targets, note: "Keep the broad shapes and quiet surface details.", prompt: "UI fixture", references: [], guide_ids: [], reference_ids: [],
      state: "imported", result_revision_id: revision.id, scene_snapshot: scene, annotation_ids: annotations.map(a => a.id), annotation_snapshots: annotations,
      automatic_correction: { root_job_id: revision.job_id, attempt: 0, limit: 3, stop_reason: state === "passed" ? "passed" : "review_required" } };
    if (state !== "unchecked") job.correction_review = { id: `check-${i}`, created_at: scene.created_at, status: state === "failed" ? "failed" : state,
      corrections: state === "failed" ? [] : corrections, ...(state === "failed" ? { error: "Saved test check could not finish." } : {}),
      disagreements: state === "needs_changes" ? [annotations[1].id] : [],
      assessments: ["overview", "detail"].map(pass => ({ pass, status: state === "passed" ? "passed" : "needs_changes", corrections: corrections.map((c, index) => ({ ...c, status: index === 1 ? pass === "overview" ? "satisfied" : "unmet" : c.status })) })) };
    Object.assign(library.jobs.find(item => item.id === revision.job_id), job);
  }
  fs.writeFileSync(manifest, JSON.stringify(library));
  await launch(); await openScene(); await size(1920, 1080); await select(1);
  await page.getByRole("heading", { name: "Needs changes", exact: true }).waitFor();
  assert.equal(await page.locator(".review-findings > .correction-item").count(), 8);
  assert.equal(await page.locator(".workspace-images .correction-check").count(), 0);
  assert.equal(await page.locator(".review-run-details").evaluate(d => d.open), false);
  assert.equal(await page.locator(".review-context").evaluate(d => d.open), false);
  assert.equal(await page.locator(".correction-detail[open]").count(), 0);
  const initial = await bounds();
  assert.ok(initial.review.x >= initial.image.right);
  assert.ok(initial.versions.x >= initial.review.right);
  assert.ok(initial.review.width > initial.versions.width);
  const filters = page.getByRole("group", { name: "Filter review findings" });
  await filters.getByRole("button", { name: /^All / }).click();
  await page.waitForFunction(() => document.querySelectorAll(".review-findings > .correction-item").length === 12);
  assert.equal(await page.locator(".review-findings > .correction-item").count(), 12);
  await filters.getByRole("button", { name: /^Satisfied / }).click();
  await page.waitForFunction(() => document.querySelectorAll(".review-findings > .correction-item").length === 4);
  assert.equal(await page.locator(".review-findings > .correction-item").count(), 4);
  assert.equal(await page.locator(".review-findings > .correction-item > .review-finding-heading > .review-status.positive").count(), 4);
  await filters.getByRole("button", { name: /^Needs attention / }).click();
  await page.waitForFunction(() => document.querySelectorAll(".review-findings > .correction-item").length === 8);
  await page.screenshot({ path: path.join(output, "review-1920.png") });
  await page.locator(".correction-detail > summary").first().click();
  const disputed = page.locator(".correction-item").filter({ has: page.getByRole("heading", { name: "Material contrast", exact: true }) });
  await disputed.locator(".correction-detail > summary").click();
  assert.equal(await disputed.locator(".correction-evidence .review-status.positive").count(), 1);
  assert.equal(await disputed.locator(".correction-evidence .review-status.negative").count(), 1);
  await page.getByText("Request & run details", { exact: true }).click();
  await page.getByText("Review context & method", { exact: true }).click();
  const expanded = await bounds();
  assert.equal(expanded.image.height, initial.image.height);
  assert.equal(expanded.image.width, initial.image.width);
  await page.locator(".ai-review-panel").evaluate(panel => { panel.scrollTop = panel.scrollHeight; });
  assert.ok(await page.locator(".ai-review-panel").evaluate(panel => panel.scrollTop > 0));
  assert.equal((await bounds()).image.height, initial.image.height);
  await page.getByRole("button", { name: "Hide AI review", exact: true }).click();
  assert.equal(await page.locator(".ai-review-panel").count(), 0);
  assert.ok((await bounds()).image.width > initial.image.width);
  assert.equal((await bounds()).image.height, initial.image.height);
  await page.getByRole("button", { name: "Show AI review", exact: true }).click();
  for (const width of [1600, 1366, 1080]) {
    await size(width, 900);
    const layout = await bounds();
    assert.ok(layout.image.width >= 300, `canvas remains usable at ${width}`);
    assert.ok(layout.review.x >= layout.image.right, `review stays beside image at ${width}`);
    assert.ok(layout.review.height > 500, `review keeps independent full height at ${width}`);
    await page.screenshot({ path: path.join(output, `review-${width}.png`) });
    await page.getByRole("button", { name: "Hide AI review", exact: true }).click();
    await page.locator(".ai-review-panel").waitFor({ state: "detached" });
    const hidden = await bounds();
    assert.ok(hidden.image.width > layout.image.width, `hiding the review grows the image at ${width}`);
    assert.ok(hidden.image.height >= layout.image.height, `hiding the review never reduces canvas height at ${width}`);
    await page.getByRole("button", { name: "Show AI review", exact: true }).click();
    await page.locator(".ai-review-panel").waitFor();
  }
  await size(1600, 1050);
  await select(2); await page.getByRole("heading", { name: "Changes satisfied", exact: true }).waitFor();
  assert.equal(await page.locator(".review-findings > .correction-item").count(), 12);
  await select(3); await page.getByRole("heading", { name: "Check failed", exact: true }).waitFor();
  await page.getByText("Saved test check could not finish.", { exact: true }).waitFor();
  await select(4); await page.getByRole("heading", { name: "Ready to check", exact: true }).waitFor();
  await select(5); await page.getByRole("heading", { name: "Needs your review", exact: true }).waitFor();
  await select(1);
  await page.getByRole("button", { name: "Edit Shading depth instruction", exact: true }).click();
  await page.waitForFunction(() => document.activeElement?.id === "correction-instruction-finding-0");
  await select(0); assert.equal(await page.locator(".ai-review-panel").count(), 0);
  await select(1); await page.getByRole("heading", { name: "Needs changes", exact: true }).waitFor();
  await page.getByRole("button", { name: "Hide AI review", exact: true }).click();
  const saved = JSON.parse(fs.readFileSync(manifest, "utf8"));
  await close(); await launch(); await openScene(); await select(1);
  assert.equal(await page.getByRole("button", { name: "Show AI review", exact: true }).count(), 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(manifest, "utf8")), saved, "review UI preserves saved artwork and checks");
  assert.equal(await app.evaluate(() => globalThis.reviewUiProviderCalls), 0);
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(output, "result.json"), JSON.stringify({ passed: true, statuses: states, widths: [1920, 1600, 1366, 1080],
    filters: true, independent_scroll: true, canvas_preserved: true, instruction_action: true, toggle_persisted: true, paid_calls: 0, errors }, null, 2));
  process.stdout.write("AI review UI passed: five states, filters, independent scrolling, unchanged canvas, instruction editing, version switching, persistent toggle and 1080–1920px layouts. No provider calls.\n");
} catch (error) {
  if (page && !page.isClosed()) {
    await page.screenshot({ path: path.join(output, "failure.png") });
    process.stderr.write(JSON.stringify(await page.evaluate(async () => {
      const snapshot = await window.studio.invoke("snapshot", undefined);
      return { text: document.body.innerText.slice(-4000), jobs: snapshot.library.jobs.map(j => ({ id: j.id, state: j.state, review: j.correction_review?.status })),
        revisions: snapshot.library.revisions.map(r => ({ id: r.id, job: r.job_id })) };
    }), null, 2) + "\n");
  }
  process.stderr.write(JSON.stringify(errors) + "\n");
  throw error;
} finally {
  await close();
  assert.equal(path.dirname(path.resolve(data)).toLowerCase(), path.resolve(os.tmpdir()).toLowerCase());
  assert.ok(path.basename(data).startsWith("stronghold-ai-review-ui-"));
  fs.rmSync(data, { recursive: true, force: true });
}
