import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-terrain-ui-"));
const fixture = path.resolve("tests/fixtures/stronghold-ruins.png"), destination = path.join(data, "grass.png");
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "" };
delete env.ELECTRON_RUN_AS_NODE;
const errors = []; let app;
async function launch() {
  app = await electron.launch({ executablePath: electronPath, args: ["."], cwd: process.cwd(), env, timeout: 30000 });
  await app.evaluate(({ app, BrowserWindow }) => {
    const hide = (window) => { window.webContents.setBackgroundThrottling(false); window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true); };
    for (const window of BrowserWindow.getAllWindows()) hide(window);
    app.on("browser-window-created", (_event, window) => hide(window));
  });
  const page = await app.firstWindow();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
  return page;
}
const snapshot = (page) => page.evaluate(() => window.studio.invoke("snapshot", undefined));
async function idle(page) {
  await page.waitForFunction(async () => !(await window.studio.invoke("snapshot", undefined)).busy);
  await page.waitForTimeout(150);
}
async function capture(page, filename) {
  fs.mkdirSync("test-results", { recursive: true });
  const window = await app.browserWindow(page);
  const base64 = await window.evaluate(async (window) => (await window.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG().toString("base64"));
  fs.writeFileSync(filename, Buffer.from(base64, "base64"));
}
try {
  const page = await launch();
  await app.evaluate(({ dialog, nativeImage }, { fixture, destination, base64 }) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination });
    const square = nativeImage.createFromBuffer(Buffer.from(base64, "base64")).resize({ width: 1024, height: 1024 }).toPNG();
    globalThis.terrainCalls = [];
    globalThis.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses") throw Error("Unexpected network request");
      const request = JSON.parse(options.body); globalThis.terrainCalls.push(request);
      const tool = request.tools?.find((tool) => tool.type === "image_generation");
      if (!tool || tool.size !== "1024x1024") throw Error("Terrain must request a square image");
      const bytes = globalThis.terrainCalls.length === 1 ? Buffer.from(base64, "base64") : square;
      return new Response(JSON.stringify({ id: "mock-terrain", status: "completed", usage: { input_tokens: 20, output_tokens: 30 },
        output: [{ type: "image_generation_call", result: bytes.toString("base64"), usage: { output_tokens: 10 } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } });
    };
  }, { fixture, destination, base64: fs.readFileSync(fixture).toString("base64") });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("OpenAI API key").fill("terrain-ui-test");
  await page.getByLabel("Remember key securely on this computer").uncheck();
  await page.getByRole("button", { name: "Save connection" }).click();
  await page.getByRole("button", { name: "New scene", exact: true }).first().click();
  await page.getByLabel("Scene name").fill("Meadow terrain source");
  await page.getByLabel("Scene brief").fill("A medieval meadow with dark grass beside an abbey.");
  await page.getByRole("button", { name: "Create scene", exact: true }).click();
  await page.getByRole("button", { name: "Import a PNG instead" }).click();
  await page.locator(".revision-card").waitFor();
  await page.waitForFunction(() => !document.querySelector(".viewer-empty"));
  await page.waitForTimeout(200);
  const before = await snapshot(page), source = before.library.scenes[0], original = before.library.revisions[0];
  const originalBytes = fs.readFileSync(original.image_path);
  await page.getByRole("button", { name: "Highlight region", exact: true }).click();
  const box = await page.locator("canvas").boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx - 45, cy - 35); await page.mouse.down();
  await page.mouse.move(cx + 45, cy - 35, { steps: 8 }); await page.mouse.move(cx + 45, cy + 35, { steps: 8 });
  await page.mouse.move(cx - 45, cy + 35, { steps: 8 }); await page.mouse.up();
  await page.getByRole("button", { name: "Draw seamless terrain", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Generate 1024 × 1024 texture", exact: true }).isEnabled(), true);
  await page.getByLabel("Terrain description (optional)").fill("Dark grass only, preserving the muted green palette.");
  await page.getByRole("button", { name: "Correct this region", exact: true }).click();
  assert.equal(await page.getByLabel("Your comment").inputValue(), "");
  await page.getByRole("button", { name: "Draw seamless terrain", exact: true }).click();
  assert.equal(await page.getByLabel("Terrain description (optional)").inputValue(), "Dark grass only, preserving the muted green palette.");
  await capture(page, "test-results/terrain-selection.png");
  await page.getByRole("button", { name: "Generate 1024 × 1024 texture", exact: true }).click();
  await page.getByRole("heading", { name: "Meadow terrain source · Seamless terrain", exact: true }).waitFor();
  await idle(page);
  await page.getByText(/provider returned a terrain image that is not 1024/).waitFor();
  await page.getByRole("button", { name: "Retry request", exact: true }).click(); await idle(page);
  await page.getByText("1024 × 1024 PNG", { exact: true }).waitFor();
  assert.equal(await page.locator('[data-control="density"]').count(), 0);
  assert.equal(await page.locator('[data-control="texture"]').count(), 1);
  await page.getByRole("button", { name: "References 3", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Remove reference", exact: true }).count(), 0);
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  await page.getByRole("button", { name: "Repeat preview", exact: true }).click();
  await page.getByText(/3 × 3 repeat/).waitFor();
  await capture(page, "test-results/terrain-repeat.png");
  const first = await snapshot(page), terrain = first.library.scenes.find((scene) => scene.terrain), tile = first.library.revisions.find((r) => r.scene_id === terrain.id);
  assert.equal(first.library.annotations.length, 0);
  assert.equal(terrain.terrain.source_revision_id, original.id);
  assert.equal(first.library.revisions.filter((r) => r.scene_id === source.id).length, 1);
  assert.deepEqual(fs.readFileSync(original.image_path), originalBytes);
  const edges = await app.evaluate(({ nativeImage }, file) => {
    const image = nativeImage.createFromPath(file), size = image.getSize(), pixels = image.toBitmap();
    for (let at = 0; at < 1024; at++) {
      if (!pixels.subarray(at * 4096, at * 4096 + 4).equals(pixels.subarray(at * 4096 + 4092, at * 4096 + 4096))) return { ok: false, reason: "horizontal" };
      if (!pixels.subarray(at * 4, at * 4 + 4).equals(pixels.subarray(1023 * 4096 + at * 4, 1023 * 4096 + at * 4 + 4))) return { ok: false, reason: "vertical" };
    }
    return { ok: true, size, opaque: pixels.every((v, i) => i % 4 !== 3 || v === 255) };
  }, tile.image_path);
  assert.equal(edges.ok, true); assert.deepEqual(edges.size, { width: 1024, height: 1024 }); assert.equal(edges.opaque, true);
  await page.getByRole("button", { name: "Export PNG", exact: true }).click();
  await page.getByText("Exported PNG, provenance, and prompt.", { exact: true }).waitFor();
  assert.deepEqual(fs.readFileSync(destination), fs.readFileSync(tile.image_path));
  assert.equal(JSON.parse(fs.readFileSync(destination + ".json", "utf8")).terrain.source_revision_id, original.id);
  await page.getByRole("button", { name: "Single", exact: true }).click();
  await page.getByLabel("Edit instruction", { exact: true }).fill("Finer grass marks.");
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click(); await idle(page);
  assert.equal((await snapshot(page)).library.revisions.filter((r) => r.scene_id === terrain.id).length, 2);
  const calls = await app.evaluate(() => globalThis.terrainCalls);
  assert.equal(calls.length, 3); assert.equal(calls[0].tools[0].action, "generate"); assert.equal(calls[2].tools[0].action, "edit");
  assert.ok(calls.every((request) => request.input[0].content[0].text.includes("ground texture")));
  await page.getByRole("button", { name: "Open source scene", exact: true }).click();
  await page.getByRole("heading", { name: source.title, exact: true }).waitFor();
  await app.close(); app = null;
  const reopened = await launch(), saved = await snapshot(reopened);
  assert.equal(saved.library.scenes.find((scene) => scene.id === terrain.id).terrain.source_sha256, original.sha256);
  assert.equal(saved.library.revisions.filter((r) => r.scene_id === terrain.id).length, 2);
  await reopened.locator(".scene-card").filter({ hasText: terrain.title }).click();
  await reopened.getByText("1024 × 1024 PNG", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Terrain UI passed: selection, wrong-size recovery, generation/refinement, native PNG edges, repeat preview, export and persistence. No live API requests.");
} catch (error) {
  if (app) { const page = app.windows()[0]; if (page) await capture(page, "test-results/terrain-failure.png").catch(() => {}); }
  throw error;
} finally {
  if (app) await app.close();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
