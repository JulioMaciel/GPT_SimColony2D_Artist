import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-sample-picker-"));
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "offline-sample-picker-test" };
delete env.ELECTRON_RUN_AS_NODE;
let app;
const errors = [];
try {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env });
  await app.evaluate(({ BrowserWindow }) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.setBackgroundThrottling(false); window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true);
    }
  });
  await app.evaluate((_electron, fixture) => {
    globalThis.sampleRequests = [];
    globalThis.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses") throw Error("Unexpected request");
      const payload = JSON.parse(options.body);
      if (!payload.tools?.some((tool) => tool.type === "image_generation")) throw Error("Unexpected text request");
      globalThis.sampleRequests.push(payload.input.flatMap((message) => message.content || []).filter((item) => item.type === "input_text").map((item) => item.text));
      return new Response(JSON.stringify({ id: `offline-${globalThis.sampleRequests.length}`, status: "completed", output: [{ type: "image_generation_call", result: fixture }], usage: {} }), { headers: { "Content-Type": "application/json" } });
    };
  }, fs.readFileSync("tests/fixtures/stronghold-ruins.png").toString("base64"));
  const page = await app.firstWindow();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
  await page.getByRole("button", { name: "New scene", exact: true }).first().click();
  const creation = page.getByRole("dialog", { name: "Create a new scene", exact: true });
  await creation.getByLabel("Scene name").fill("Sample comparison abbey");
  await creation.getByLabel("Scene brief").fill("A medieval abbey with connected rocks and clear rooms.");
  await creation.getByRole("button", { name: "Create scene", exact: true }).click();
  await page.getByRole("button", { name: "Generate with Luna", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Choose scene samples", exact: true });
  await picker.waitFor();
  assert.equal(await picker.getByRole("checkbox").count(), 7);
  assert.equal(await app.evaluate(() => globalThis.sampleRequests.length), 0);
  await page.waitForFunction(() => [...document.querySelectorAll(".scene-sample-preview img")].every((image) => image.complete && image.naturalWidth > 0));
  await picker.getByRole("button", { name: "Select all seven" }).click();
  assert.equal(await picker.getByRole("checkbox", { checked: true }).count(), 7);
  await picker.getByRole("button", { name: "No samples", exact: true }).click();
  assert.equal(await picker.getByRole("checkbox", { checked: true }).count(), 0);
  await picker.getByRole("button", { name: "Back", exact: true }).click();
  assert.equal(await app.evaluate(() => globalThis.sampleRequests.length), 0);
  await page.getByRole("button", { name: "Generate with Luna", exact: true }).click();
  await picker.getByRole("checkbox", { name: "4. Medieval village", exact: true }).check();
  await picker.getByRole("checkbox", { name: "7. Rock formation", exact: true }).check();
  await picker.getByText("2 samples · est. +$0.011–$0.025 per drawing", { exact: true }).waitFor();
  await picker.getByRole("button", { name: "Preview sample 4: Medieval village" }).click();
  const preview = page.getByRole("dialog", { name: "Sample 4: Medieval village", exact: true });
  await preview.waitFor();
  await preview.getByRole("button", { name: "Back to samples", exact: true }).click();
  fs.mkdirSync("test-results", { recursive: true });
  const window = await app.browserWindow(page);
  await picker.evaluate((el) => el.scrollTo(0, 0));
  fs.writeFileSync("test-results/scene-samples-picker.png", Buffer.from(await window.evaluate(async (window) =>
    (await window.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG().toString("base64")), "base64"));
  await window.evaluate((window) => window.setSize(1080, 700));
  await picker.getByRole("button", { name: "Generate with 2 samples", exact: true }).scrollIntoViewIfNeeded();
  assert.equal(await picker.evaluate((el) => el.scrollWidth > el.clientWidth + 1), false);
  fs.writeFileSync("test-results/scene-samples-picker-compact.png", Buffer.from(await window.evaluate(async (window) =>
    (await window.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG().toString("base64")), "base64"));
  await picker.getByRole("button", { name: "Generate with 2 samples", exact: true }).click();
  await page.waitForFunction(async () => { const s = await window.studio.invoke("snapshot", undefined); return !s.busy && s.library.revisions.length === 1; });
  let snapshot = await page.evaluate(() => window.studio.invoke("snapshot", undefined));
  assert.deepEqual(snapshot.library.jobs.at(-1).scene_sample_ids, ["scene-sample-4", "scene-sample-7"]);
  assert.equal(snapshot.library.jobs.at(-1).references.some((ref) => /master/i.test(ref.role)), false);
  const sent = await app.evaluate(() => globalThis.sampleRequests[0].join("\n"));
  assert.match(sent, /SCENE STYLE SAMPLE — 4\. Medieval village/);
  assert.match(sent, /SCENE STYLE SAMPLE — 7\. Rock formation/);
  assert.doesNotMatch(sent, /SCENE STYLE SAMPLE — 5\./);
  await page.getByText(/Scene samples: 4\. Medieval village · 7\. Rock formation/).waitFor();
  await page.getByRole("button", { name: "References 2", exact: true }).click();
  const sentPanel = page.getByRole("region", { name: "References sent with this drawing" });
  await sentPanel.getByText("Sent with this drawing · 2", { exact: true }).waitFor();
  assert.equal(await sentPanel.getByText("Selected scene sample · sent", { exact: true }).count(), 2);
  await page.waitForFunction(() => [...document.querySelectorAll(".sent-drawing-references img")].every((image) => image.complete && image.naturalWidth > 0));
  await window.evaluate((window) => window.setSize(1600, 1050));
  await sentPanel.scrollIntoViewIfNeeded();
  fs.writeFileSync("test-results/scene-samples-sent-references.png", Buffer.from(await window.evaluate(async (window) =>
    (await window.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG().toString("base64")), "base64"));
  await page.getByRole("button", { name: "New random scene", exact: true }).click();
  const random = page.getByRole("dialog", { name: "Random scene", exact: true });
  await random.getByRole("button", { name: "Draw this preview", exact: true }).click();
  await picker.waitFor();
  assert.equal(await picker.getByRole("checkbox", { checked: true }).count(), 0);
  await picker.getByRole("button", { name: "Back", exact: true }).click();
  snapshot = await page.evaluate(() => window.studio.invoke("snapshot", undefined));
  assert.equal(snapshot.library.scenes.length, 1);
  assert.equal(await app.evaluate(() => globalThis.sampleRequests.length), 1);
  await random.getByRole("button", { name: "Draw this preview", exact: true }).click();
  await picker.getByRole("button", { name: "Generate without samples", exact: true }).click();
  await page.waitForFunction(async () => { const s = await window.studio.invoke("snapshot", undefined); return !s.busy && s.library.revisions.length === 2; });
  snapshot = await page.evaluate(() => window.studio.invoke("snapshot", undefined));
  assert.deepEqual(snapshot.library.jobs.at(-1).scene_sample_ids, []);
  await page.getByRole("button", { name: "Practice drawing style", exact: true }).click();
  await picker.waitFor();
  await picker.getByRole("checkbox", { name: "2. Clean interiors", exact: true }).check();
  await picker.getByRole("button", { name: "Generate with 1 sample", exact: true }).click();
  await page.waitForFunction(async () => { const s = await window.studio.invoke("snapshot", undefined); return !s.busy && s.library.revisions.length === 3; });
  snapshot = await page.evaluate(() => window.studio.invoke("snapshot", undefined));
  assert.deepEqual(snapshot.library.jobs.at(-1).scene_sample_ids, ["scene-sample-2"]);
  assert.equal(await app.evaluate(() => globalThis.sampleRequests.length), 3);
  assert.deepEqual(errors, []);
  console.log("Scene sample picker passed: manual, random, practice, preview, cancel, baseline, costs, frozen payload and compact layout. All provider responses were simulated.");
} finally {
  await app?.close();
  // Only remove the uniquely created, verified temporary test workspace.
  if (path.dirname(path.resolve(data)) !== path.resolve(os.tmpdir()) || !path.basename(data).startsWith("stronghold-sample-picker-")) throw Error("Unexpected test cleanup path");
  fs.rmSync(data, { recursive: true, force: true });
}
