import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-appearance-"));
const output = path.resolve("test-results/appearance");
fs.mkdirSync(output, { recursive: true });
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "" };
delete env.ELECTRON_RUN_AS_NODE;
let app, page;
const errors = [];
async function launch() {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env, timeout: 30000 });
  await app.evaluate(({ BrowserWindow }) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true);
      window.webContents.setBackgroundThrottling(false); window.setSize(1440, 960);
    }
    // Appearance checks never need a provider request, even with an inherited key.
    globalThis.fetch = async () => { throw Error("Unexpected provider request in appearance check"); };
  });
  page = await app.firstWindow();
  page.on("pageerror", error => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
}
async function shot(name) {
  await page.screenshot({ path: path.join(output, `${name}.png`) });
}
async function waitAttribute(attribute, value) {
  await page.waitForFunction(([name, expected]) => document.documentElement.getAttribute(name) === expected, [attribute, value]);
}
async function appearanceSaved() {
  await page.locator('fieldset[aria-label="Workspace appearance"]:not(:disabled)').waitFor();
}
async function choose(label, value, attribute) {
  await page.getByRole("combobox", { name: label, exact: true }).selectOption(value);
  await waitAttribute(attribute, value);
  await appearanceSaved();
}
async function noPageOverflow() {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  const main = page.locator(".page:visible, .learning-page:visible").first();
  if (await main.count()) assert.equal(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
}
try {
  await launch();
  await waitAttribute("data-density", "compact");
  await waitAttribute("data-guidance", "minimal");
  const about = page.getByText("About this library", { exact: true });
  assert.equal(await page.locator(".gallery-page .ui-help").evaluate(el => el.open), false);
  await about.focus(); await page.keyboard.press("Enter");
  await page.getByText("Explore a world. Refine its details. Find your drawing language.").waitFor({ state: "visible" });
  await about.click();

  // Build a populated gallery without generating an image or touching the real library.
  await app.evaluate(({ dialog }, fixture) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] });
  }, path.resolve("tests/fixtures/stronghold-ruins.png"));
  await page.evaluate(async () => {
    for (const title of ["Forest outpost", "Stone courtyard", "Market square", "Woodland shrine"]) {
      const sceneId = await window.studio.invoke("createScene", { title, brief: "A small fantasy settlement.", tags: ["study"], aspect: "1536x1024", random: false });
      await window.studio.invoke("importPng", { sceneId, parentId: "" });
    }
  });
  await page.locator(".scene-card:not(.new-scene-card)").nth(3).waitFor();
  assert.equal(await page.locator(".scene-card:not(.new-scene-card)").count(), 4);
  const compactTop = await page.locator(".scene-grid").evaluate(el => el.getBoundingClientRect().top);
  assert.ok(compactTop < 260, `Artwork should be near the top: ${compactTop}`);
  await shot("scene-library");
  await page.getByRole("button", { name: "Customize workspace", exact: true }).click();
  await choose("Interface spacing", "comfortable", "data-density");
  await choose("Interface guidance", "expanded", "data-guidance");
  await choose("Sidebar style", "icons", "data-sidebar");
  await choose("Gallery card size", "small", "data-gallery-size");
  await choose("Interface text size", "large", "data-text-size");
  await shot("customization");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  assert.equal(await page.locator(".gallery-page .ui-help").evaluate(el => el.open), true);
  assert.ok(await page.locator(".sidebar").evaluate(el => el.getBoundingClientRect().width) < 70);
  const saved = await page.evaluate(async () => (await window.studio.invoke("snapshot")).settings);
  await app.close(); app = null;
  await launch();
  const restored = await page.evaluate(async () => (await window.studio.invoke("snapshot")).settings);
  assert.deepEqual(restored.appearance, saved.appearance, "Personal layout survives a full restart");
  assert.equal(restored.hasKey, saved.hasKey);
  assert.equal(restored.rememberKey, saved.rememberKey);
  assert.equal(restored.libraryPath, saved.libraryPath);
  assert.deepEqual(restored.weights, saved.weights);
  assert.deepEqual(restored.randomOptions, saved.randomOptions);

  await page.getByRole("button", { name: "Customize workspace", exact: true }).click();
  await page.getByRole("button", { name: "Reset appearance", exact: true }).click();
  await waitAttribute("data-guidance", "minimal");
  await appearanceSaved();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();

  for (const [button, heading, name] of [
    ["Learn from reference", "Learn from reference.", "references"],
    ["Combined layout preview", "Combined layout preview.", "layout"],
    ["Learn from selected scores", "Learn from selected scores.", "score-learning"],
    ["Art guide", "Art guide.", "guide"],
    ["Reviews", "Reviews.", "reviews"],
    ["Usage", "Studio usage.", "usage"],
    ["Settings", "Studio settings.", "settings"],
  ]) {
    await page.getByRole("button", { name: button, exact: true }).click();
    await page.getByRole("heading", { name: heading, exact: true }).waitFor();
    await noPageOverflow(); await shot(name);
  }
  await page.getByRole("group", { name: "Workspace appearance", exact: true }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Creatures", exact: true }).click();
  await page.getByRole("heading", { name: "Creature library." }).waitFor();
  await page.locator(".creature-intro").waitFor({ state: "hidden" });
  await page.getByText("Creature style & format", { exact: true }).click();
  await page.locator(".creature-intro").waitFor({ state: "visible" });
  await page.getByText("Creature style & format", { exact: true }).click();
  await shot("creatures");
  await page.getByRole("button", { name: "New creature", exact: true }).first().click();
  await shot("new-creature");
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await page.getByRole("button", { name: "Scenes", exact: true }).click();
  await page.locator(".scene-card").first().click();
  await page.locator(".workspace").waitFor();
  await shot("workspace");
  await page.getByRole("button", { name: "Collapse sidebar", exact: true }).click();
  await waitAttribute("data-sidebar", "icons");
  assert.equal(await page.locator(".module-switch button").evaluateAll(buttons => buttons.every(button => {
    const bounds = button.getBoundingClientRect();
    const rail = button.closest(".sidebar").getBoundingClientRect();
    return bounds.width >= 30 && bounds.left >= rail.left && bounds.right <= rail.right;
  })), true, "Icon navigation stays within the sidebar without clipping");
  await page.getByRole("button", { name: "Art guide", exact: true }).waitFor({ state: "visible" });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1100, 760));
  await shot("workspace-small");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await noPageOverflow(); await shot("settings-small");
  assert.deepEqual(errors, []);
  console.log("Appearance checks passed: clean defaults, expandable help, all screens, saved personal choices, reset, compact sidebar, and 1100px layout. Screenshots:", output);
} finally {
  if (app) await app.close();
}
