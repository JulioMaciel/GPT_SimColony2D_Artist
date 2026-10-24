import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-random-ui-"));
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "" };
delete env.ELECTRON_RUN_AS_NODE;
const errors = [];
let app, page;
async function launch() {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env, timeout: 30000 });
  await app.evaluate(({ BrowserWindow, app }) => {
    const hide = (window) => { window.webContents.setBackgroundThrottling(false); window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true); };
    BrowserWindow.getAllWindows().forEach(hide); app.on("browser-window-created", (_, window) => hide(window));
  });
  page = await app.firstWindow(); page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
  const base64 = fs.readFileSync("tests/fixtures/stronghold-ruins.png").toString("base64");
  await app.evaluate((_, base64) => {
    globalThis.randomRequests = [];
    globalThis.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses") throw Error("Unexpected network request");
      const body = JSON.parse(options.body); globalThis.randomRequests.push(body);
      return new Response(JSON.stringify({ id: "random-ui-mock", status: "completed", output: [
        { type: "message", content: [{ type: "output_text", text: "{}" }] },
        ...(body.tools ? [{ type: "image_generation_call", result: base64 }] : []),
      ], usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200 });
    };
  }, base64);
}
const snapshot = () => page.evaluate(() => window.studio.invoke("snapshot", undefined));
const button = (name) => page.getByRole("button", { name, exact: true });
const dialog = () => page.getByRole("dialog");
const inViewport = (locator) => locator.evaluate((element) => { const rect = element.getBoundingClientRect(); return rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= innerWidth; });
async function screenshot(name) {
  await page.evaluate(async () => { await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
  fs.mkdirSync("test-results", { recursive: true });
  const png = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString("base64"));
  fs.writeFileSync(`test-results/random-${name}.png`, Buffer.from(png, "base64"));
}
async function addOption(name, description) {
  await button("Add option").click();
  const row = page.locator(".random-option-row").last();
  const nameInput = row.getByRole("textbox", { name: /^Option name/ });
  await nameInput.fill(""); await nameInput.pressSequentially(name);
  assert.equal(await nameInput.inputValue(), name);
  await page.getByLabel("Search random options").fill(name);
  const edited = page.locator(".random-option-row");
  await edited.locator("summary").click();
  await edited.getByRole("textbox", { name: /^Description/ }).fill(description);
  await edited.getByRole("spinbutton").fill("2");
}
async function idle() {
  await page.waitForFunction(async () => !(await window.studio.invoke("snapshot", undefined)).busy);
}
try {
  await launch();
  await button("New random scene").click();
  await dialog().getByRole("heading", { name: "Random scene", exact: true }).waitFor();
  assert.equal((await snapshot()).library.scenes.length, 0);
  await page.getByLabel("Preview setting", { exact: true }).selectOption("scene-0");
  assert.ok(await button("Roll unpinned choices").isDisabled());
  await button("Unpin setting").click(); await button("Roll unpinned choices").click();
  await button("Close").click();
  await button("Settings").click();
  await page.getByLabel("OpenAI API key").fill("random-ui-test-key");
  await page.getByLabel("Remember key securely on this computer").uncheck();
  await button("Save connection").click();
  await button("Edit scene options").click();
  await button("Disable all").click();
  await button("Save options").click();
  await page.getByRole("alert").filter({ hasText: "Enable at least one" }).waitFor();
  assert.ok((await snapshot()).settings.randomOptions.scenes.options.every((row) => row.enabled));
  await addOption("Copper Orchard", "Copper-leaved orchard, a slate lane and a dry fountain.");
  await screenshot("scene-options");
  await page.getByLabel("Scene selection method").selectOption("weighted");
  await button("Save options").click();
  assert.equal((await snapshot()).settings.randomOptions.scenes.options.at(-1).weight, 2);
  await button("Preview & draw").click(); await button("Roll unpinned choices").click();
  await dialog().getByRole("heading", { name: "Copper Orchard" }).waitFor();
  await page.getByLabel("Random output size").selectOption("1024x1024");
  await page.getByLabel("Random design notes").fill("Ochre leaves; no fruit crates.");
  await screenshot("scene-preview");
  assert.equal(await app.evaluate(() => globalThis.randomRequests.length), 0);
  await button("Draw this preview").click(); await idle();
  let state = await snapshot();
  const scene = state.library.scenes[0];
  assert.equal(scene.biome, "Copper Orchard"); assert.equal(scene.aspect, "1024x1024");
  assert.match(scene.brief, /slate lane/); assert.match(scene.brief, /Ochre leaves/);
  assert.equal(state.library.revisions.length, 1);
  assert.equal(await app.evaluate(() => globalThis.randomRequests.length), 1);

  await button("Creatures").click(); await button("New random creature").click();
  await button("Edit option lists").click();
  await page.getByLabel("Include Wild creature").uncheck(); await page.getByLabel("Include Monster", { exact: true }).uncheck();
  await button("Genders 2/2").click(); await page.getByLabel("Include Male", { exact: true }).uncheck();
  await button("Pawn races 10/10").click(); await button("Disable all").click();
  await addOption("Mothfolk", "Rounded moth head with soft antennae.");
  await button("Professions 18/18").click(); await button("Disable all").click();
  await addOption("Weaver", "Broad linen collar and a brown tunic.");
  await screenshot("creature-options");
  await button("Save options").click();
  assert.equal((await snapshot()).settings.randomOptions.creatures.professions.at(-1).weight, 2);
  await button("Preview & draw").click(); await button("Roll unpinned choices").click();
  await dialog().getByRole("heading", { name: "Mothfolk · female" }).waitFor();
  const speciesId = await page.getByLabel("Preview species / archetype", { exact: true }).inputValue();
  await page.getByLabel("Preview species / archetype", { exact: true }).selectOption(speciesId);
  await button("Roll unpinned choices").click();
  assert.equal(await page.getByLabel("Preview species / archetype", { exact: true }).inputValue(), speciesId);
  assert.equal(await button("Unpin species / archetype").getAttribute("aria-pressed"), "true");
  await page.getByLabel("Random output size").selectOption("1536x1024");
  await page.getByLabel("Random design notes").fill("Rust-red cloth.");
  await screenshot("creature-preview");
  assert.ok(await inViewport(button("Draw this preview")));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 700));
  assert.ok(await inViewport(button("Draw this preview")));
  assert.equal(await page.locator(".modal").evaluate((element) => element.scrollWidth <= element.clientWidth), true);
  await screenshot("compact-window");
  await button("Draw this preview").click(); await idle();
  state = await snapshot();
  const creature = state.library.scenes.find((item) => item.creature);
  assert.match(creature.title, /Mothfolk weaver/); assert.equal(creature.creature.gender, "female");
  assert.match(creature.brief, /soft antennae/); assert.match(creature.brief, /linen collar/); assert.match(creature.brief, /Rust-red/);
  assert.equal(state.library.revisions.length, 2);

  await app.close(); app = null; await launch();
  state = await snapshot();
  assert.equal(state.library.scenes.length, 2);
  assert.equal(state.settings.randomOptions.scenes.notes, "Ochre leaves; no fruit crates.");
  assert.equal(state.settings.randomOptions.creatures.notes, "Rust-red cloth.");
  assert.equal(state.settings.randomOptions.creatures.pawn.at(-1).name, "Mothfolk");
  await button("Creatures").click();
  await button("Explore the roster · 71").click();
  await page.locator(".creature-roster").getByRole("button").filter({ hasText: "Mothfolk" }).click();
  assert.equal(await page.getByLabel("Creature species", { exact: true }).inputValue(), speciesId);
  await button("Cancel").click();
  await button("New random creature").click(); await button("Edit option lists").click();
  await button("Pawn races 1/11").click(); await button("Restore this list").click(); await button("Restore list").click();
  await button("Close").click();
  await page.getByText("You have unsaved changes.", { exact: true }).waitFor();
  await button("Discard changes").click();
  assert.equal((await snapshot()).settings.randomOptions.creatures.pawn.at(-1).name, "Mothfolk");
  assert.deepEqual(errors, []);
  console.log("Random options UI passed: custom lists, validation, previews, pins, exact draws, local persistence, roster, discard and compact layout. All provider calls mocked.");
} finally {
  await app?.close();
  fs.rmSync(data, { recursive: true, force: true });
}
