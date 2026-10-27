import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-clothing-ui-"));
const fixture = path.resolve("tests/fixtures/stronghold-ruins.png");
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "clothing-ui-test-key" };
delete env.ELECTRON_RUN_AS_NODE;
let app, page;
const errors = [];
const snapshot = () => page.evaluate(() => window.studio.invoke("snapshot", undefined));
async function idle() {
  await page.waitForFunction(async () => !(await window.studio.invoke("snapshot", undefined)).busy);
}
async function launch() {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env });
  await app.evaluate(({ BrowserWindow, app }) => {
    const hide = (window) => {
      window.webContents.setBackgroundThrottling(false);
      window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true);
    };
    BrowserWindow.getAllWindows().forEach(hide);
    app.on("browser-window-created", (_, window) => hide(window));
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
}
async function screenshot(name) {
  const encoded = await app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString("base64"));
  fs.mkdirSync("test-results", { recursive: true });
  fs.writeFileSync(`test-results/${name}.png`, Buffer.from(encoded, "base64"));
}
try {
  await launch();
  await app.evaluate((_, base64) => {
    globalThis.clothingRequests = [];
    globalThis.fetch = async (url, options) => {
      assertResponseUrl(url);
      const body = JSON.parse(options.body);
      if (!body.tools || body.tools[0].background !== "transparent") throw Error("Expected one transparent image request");
      globalThis.clothingRequests.push(body);
      return new Response(JSON.stringify({ id: "clothing-ui-mock", status: "completed", usage: {},
        output: [{ type: "image_generation_call", result: base64 }] }), { status: 200 });
    };
    function assertResponseUrl(url) {
      if (url !== "https://api.openai.com/v1/responses") throw Error("Unexpected network request");
    }
  }, fs.readFileSync(fixture).toString("base64"));
  await page.getByRole("button", { name: "Creatures", exact: true }).click();
  for (const [kind, species, profession, aspect] of [
    ["pawn", "human", "blacksmith", "768x512"], ["monster", "lich", undefined, "1536x1024"],
  ]) {
    const sourceId = await page.evaluate((input) => window.studio.invoke("createCreature", input), {
      title: `${kind} clothing source`, kind, species, profession, gender: "female", aspect, random: true,
    });
    await idle();
    await page.getByRole("button", { name: new RegExp(`${kind} clothing source`) }).click();
    await page.getByRole("heading", { name: `${kind} clothing source`, exact: true }).waitFor();
    const before = await snapshot();
    const source = before.library.revisions.findLast((revision) => revision.scene_id === sourceId);
    const requestsBefore = await app.evaluate(() => globalThis.clothingRequests.length);
    await screenshot(`clothing-${kind}-action`);
    await page.getByRole("button", { name: "Separate clothing", exact: true }).click();
    await idle();
    await page.getByRole("heading", { name: /All clothing/, exact: false }).waitFor();
    assert.equal(await page.getByLabel("Clothing piece").count(), 0);
    assert.equal(await page.getByRole("dialog").count(), 0);
    const after = await snapshot();
    assert.equal(after.library.scenes.length, before.library.scenes.length + 1);
    assert.equal(after.library.jobs.length, before.library.jobs.length + 1);
    assert.equal(after.library.revisions.length, before.library.revisions.length + 1);
    const scene = after.library.scenes.at(-1), job = after.library.jobs.at(-1), revision = after.library.revisions.at(-1);
    assert.equal(scene.creature.equipment, "all");
    assert.equal(scene.creature.kind, kind);
    assert.equal(scene.creature.source_revision_id, source.id);
    assert.equal(revision.width, 960); assert.equal(revision.height, 1440);
    assert.equal(job.state, "imported");
    assert.match(job.prompt, /exactly ONE PNG containing ALL five clothing categories/);
    assert.match(job.prompt, /do not invent garments or collapse empty rows/);
    assert.match(job.prompt_structure.developer_policy, /COMPLETE CLOTHING SHEET EXCEPTION/);
    const requests = await app.evaluate(() => globalThis.clothingRequests);
    assert.equal(requests.length, requestsBefore + 1);
    assert.equal(requests.at(-1).tools[0].size, "1024x1536");
    assert.equal(requests.at(-1).tools[0].action, "edit");
    assert.deepEqual(after.library.revisions.find((revision) => revision.id === source.id), source);
    const output = path.join(data, `${kind}-clothing.png`);
    await app.evaluate(({ dialog }, output) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: output });
    }, output);
    await page.getByRole("button", { name: "Export PNG", exact: true }).click();
    await page.waitForFunction(() => document.querySelector(".toast")?.textContent.includes("Exported PNG"));
    const { sheet_layout: layout } = JSON.parse(fs.readFileSync(output + ".json", "utf8"));
    assert.equal(layout.cells.length, 15);
    assert.deepEqual(layout.equipment_rows, ["headwear", "torso", "cloak", "apron", "belt"]);
    assert.deepEqual(layout.cells.at(-1), { direction: "south", equipment: "belt", x: 640, y: 1152, width: 320, height: 288 });
    await screenshot(`clothing-${kind}-result`);
    await page.getByRole("button", { name: /Creature library/ }).click();
  }
  await app.close(); app = null;
  await launch();
  const restored = await snapshot();
  assert.equal(restored.library.scenes.filter((scene) => scene.creature?.equipment === "all").length, 2);
  assert.equal(restored.library.revisions.length, 4);
  assert.deepEqual(errors, []);
  console.log("Clothing checks passed: one click, one image, all five categories, pawn and monster, 15 exported frames, restart persistence.");
} catch (error) {
  if (app) await screenshot("clothing-failure").catch(() => {});
  throw error;
} finally {
  if (app) await app.close();
  const resolved = path.resolve(data);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("stronghold-clothing-ui-"))
    throw Error("Unexpected temporary test directory");
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
