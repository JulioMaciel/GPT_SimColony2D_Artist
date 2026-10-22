import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-review-ui-"));
const fixture = path.resolve("tests/fixtures/stronghold-ruins.png");
const output = path.resolve("test-results/reviews");
const importedFile = path.join(data, "review-fixture.json"), exportedFile = path.join(data, "review-results.json");
fs.mkdirSync(output, { recursive: true });
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "" };
delete env.ELECTRON_RUN_AS_NODE;
const errors = [];
let app, page;
async function launch() {
  app = await electron.launch({ executablePath: electronPath, args: ["."], cwd: process.cwd(), env, timeout: 30000 });
  await app.evaluate(({ BrowserWindow, dialog }, { fixture, importedFile, exportedFile }) => {
    for (const window of BrowserWindow.getAllWindows()) { window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true); window.webContents.setBackgroundThrottling(false); }
    dialog.showOpenDialog = async (_window, options) => ({ canceled: false, filePaths: [options.title === "Import art review set" ? importedFile : fixture] });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: exportedFile });
    globalThis.fetch = async () => { throw Error("No provider requests are allowed in the review UI check."); };
  }, { fixture, importedFile, exportedFile });
  page = await app.firstWindow();
  page.on("pageerror", error => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
}
async function close() { if (app) { const current = app; app = null; await current.close(); } }
const snapshot = () => page.evaluate(() => window.studio.invoke("snapshot", undefined));
try {
  await launch();
  const revisions = await page.evaluate(async () => {
    const sceneId = await window.studio.invoke("createScene", { title: "Review UI fixture", brief: "A stone courtyard with readable low walls.", tags: [], aspect: "1536x1024" });
    const first = await window.studio.invoke("importPng", { sceneId, parentId: "" });
    const second = await window.studio.invoke("importPng", { sceneId, parentId: first });
    return { sceneId, first, second };
  });
  await page.locator(".scene-card").filter({ hasText: "Review UI fixture" }).click();
  assert.equal(await page.getByTitle("Single image").getAttribute("class"), "active");
  await page.getByRole("button", { name: "Review comparison", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Original request").fill("Lower this wall while keeping the cap and both masonry faces.");
  await page.getByRole("button", { name: "Create comparison", exact: true }).click();
  await page.getByRole("heading", { name: "Reviews." }).waitFor();
  await page.getByRole("radio", { name: "B is better", exact: true }).check();
  await page.getByLabel("Your reasoning (optional)").fill("UI test judgment only: B keeps the intended cap.");
  await page.getByRole("button", { name: "Save answer", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".art-review-save p")?.textContent.startsWith("Saved"));
  const saved = await snapshot(), case0 = saved.artReviews[0].cases[0];
  assert.equal(case0.judgments.length, 1);
  assert.equal(case0.a.image.revision_id, revisions.first);
  assert.equal(case0.b.image.revision_id, revisions.second);
  assert.equal(saved.library.feedback.length, 0);
  assert.equal(await page.getByTitle("Side by side").getAttribute("class"), "active");
  assert.equal(await page.getByText("Image unavailable", { exact: true }).count(), 0);
  await page.locator(".art-review-page").evaluate(element => { element.scrollTop = 0; });
  await page.screenshot({ path: path.join(output, "image-comparison.png"), fullPage: true });
  const source = fs.readFileSync(fixture).toString("base64");
  fs.writeFileSync(importedFile, JSON.stringify({ schema: "stronghold-art-review/v1", title: "Prepared review fixture", provenance: { run_id: "isolated-ui-check" },
    assets: { source: { png_base64: source } }, cases: [
      { id: "image", title: "Image sample", kind: "images", request: "Keep the courtyard layout fixed.", a: { label: "A sample", image: "source" }, b: { label: "B sample", image: "source" } },
      { id: "interpretation", title: "Interpretation sample", kind: "interpretations", request: "Lower every matching wall while preserving both faces.", source_image: "source", a: { label: "Overview", text: "Lower only the highlighted wall." }, b: { label: "Detail", text: "Lower every matching wall; retain both side faces." }, details: [{ label: "Source detail", image: "source" }], criteria: ["Preserve the requested scope and camera."] },
    ] }));
  await page.getByRole("button", { name: "Import review set", exact: true }).click();
  await page.getByRole("heading", { name: "Image sample", exact: true }).waitFor();
  await page.getByRole("radio", { name: "Neither works", exact: true }).check();
  await page.getByRole("button", { name: "Save & next", exact: true }).click();
  await page.getByRole("heading", { name: "Interpretation sample", exact: true }).waitFor();
  assert.equal(await page.getByText("Lower every matching wall; retain both side faces.", { exact: true }).count(), 1);
  await page.getByRole("radio", { name: "Only B preserves my request", exact: true }).waitFor();
  await page.getByRole("radio", { name: "Unsure", exact: true }).check();
  await page.getByLabel("Your reasoning (optional)").fill("Need a clearer view of the far wall.");
  await page.getByRole("button", { name: "Save answer", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".art-review-save p")?.textContent.startsWith("Saved"));
  await page.getByText("2 of 2 answered", { exact: true }).waitFor();
  await page.getByText("1 marked unsure", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Enlarge Source detail", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  await page.getByRole("button", { name: "Close review dialog", exact: true }).click();
  await page.locator(".art-review-page").evaluate(element => { element.scrollTop = 0; });
  await page.screenshot({ path: path.join(output, "interpretation-review.png"), fullPage: true });
  await page.getByRole("button", { name: "Export reviews & answers", exact: true }).click();
  await page.getByText("Review evidence and answers exported.", { exact: true }).waitFor();
  const exported = JSON.parse(fs.readFileSync(exportedFile, "utf8"));
  assert.deepEqual(exported.results.cases.map(item => item.judgments.at(-1).verdict), ["neither", "unsure"]);
  assert.equal(exported.results.source, "human_desktop");
  const prior = await snapshot();
  const manifest = fs.readFileSync(path.join(data, "library", "library.json"));
  await page.getByLabel("Your reasoning (optional)").fill("Unsaved draft retained when the app closes.");
  await close();
  await launch();
  await page.getByRole("button", { name: /^Reviews/ }).click();
  await page.getByRole("heading", { name: "Interpretation sample", exact: true }).waitFor();
  assert.equal(await page.getByLabel("Your reasoning (optional)").inputValue(), "Unsaved draft retained when the app closes.");
  await page.waitForFunction(() => document.querySelector(".art-review-save>p")?.textContent.startsWith("Draft — save your answer when ready."));
  const reopened = await snapshot();
  assert.deepEqual(reopened.artReviews, prior.artReviews);
  assert.deepEqual(fs.readFileSync(path.join(data, "library", "library.json")), manifest);
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(output, "result.json"), JSON.stringify({ passed: true, image_review: true, interpretation_review: true, import_export: true,
    answer_history_reopen: true, draft_resume: true, library_unchanged: true, paid_calls: 0, errors }, null, 2));
  process.stdout.write("Review UI check passed: image comparison, interpretation evidence, answers, export, reopen, draft resume and untouched library. No provider calls.\n");
} finally {
  await close();
  assert.equal(path.dirname(path.resolve(data)).toLowerCase(), path.resolve(os.tmpdir()).toLowerCase());
  assert.ok(path.basename(data).startsWith("stronghold-review-ui-"));
  fs.rmSync(data, { recursive: true, force: true });
}
