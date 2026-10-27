import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-roundness-ui-"));
const output = path.resolve("test-results/bottom-roundness");
fs.mkdirSync(output, { recursive: true });
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "" };
delete env.ELECTRON_RUN_AS_NODE;
let app, page;
const errors = [];
const snapshot = () => page.evaluate(() => window.studio.invoke("snapshot"));
async function launch() {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env, timeout: 30000 });
  await app.evaluate(({ BrowserWindow, dialog }, fixture) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.setOpacity(0); window.setFocusable(false); window.setSkipTaskbar(true);
      window.setSize(1440, 960); window.webContents.setBackgroundThrottling(false);
    }
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] });
    globalThis.roundnessRequests = 0;
    globalThis.fetch = async () => { globalThis.roundnessRequests++; throw Error("Unexpected provider request in bottom roundness preview check"); };
  }, path.resolve("tests/fixtures/stronghold-ruins.png"));
  page = await app.firstWindow();
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.getByRole("heading", { name: "Scene library.", exact: true }).waitFor();
}
async function shot(name) {
  const encoded = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString("base64"));
  fs.writeFileSync(path.join(output, `${name}.png`), Buffer.from(encoded, "base64"));
}
async function openCreature() {
  await page.getByRole("button", { name: "Creatures", exact: true }).click();
  await page.locator(".scene-card").filter({ hasText: "Roundness trial" }).click();
  await page.getByRole("heading", { name: "Roundness trial", exact: true }).waitFor();
}
async function saved(value) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const state = await snapshot();
    if (state.library.refinement_drafts.some(draft => draft.targets.bottom_roundness === value)) return state;
    await page.waitForTimeout(100);
  }
  throw Error(`Bottom roundness ${value} was not saved to its per-art draft`);
}
try {
  await launch();
  const ids = await page.evaluate(async () => {
    const sceneId = await window.studio.invoke("createCreature", { title: "Roundness trial", kind: "pawn", species: "wood-elf", gender: "female", profession: "ranger", random: false });
    const revisionId = await window.studio.invoke("importPng", { sceneId, parentId: "" });
    return { sceneId, revisionId };
  });
  await openCreature();
  const row = page.locator('.creature-feature-trials [data-control="bottom_roundness"]');
  await row.scrollIntoViewIfNeeded();
  assert.equal(await row.locator(".weight-value").innerText(), "Current / inherit");
  assert.ok(await row.getByRole("button", { name: "Decrease Bottom roundness by 1 weight unit", exact: true }).isDisabled());
  assert.equal(await row.locator(".creature-shape-presets button").evaluateAll(buttons => buttons.every(button => button.scrollWidth <= button.clientWidth)), true);
  const before = await snapshot();
  await row.getByRole("button", { name: "Bottom roundness samples", exact: true }).focus();
  const tooltip = page.getByRole("tooltip");
  await tooltip.getByRole("heading", { name: "Bottom roundness", exact: true }).waitFor();
  for (const text of ["1 · LOW", "50 · MID", "100 · HIGH"]) await tooltip.getByText(text, { exact: true }).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll(".bottom-roundness-samples img")].every(img => img.complete && img.naturalWidth > 0));
  const images = await tooltip.locator("img").evaluateAll(imgs => imgs.map(img => ({ src: img.src, fit: getComputedStyle(img).objectFit })));
  assert.equal(images.length, 3);
  for (const [index, level] of ["low", "mid", "high"].entries()) {
    assert.ok(images[index].src.includes(`bottom_roundness_${level}`));
    assert.equal(images[index].fit, "contain");
  }
  const bounds = await tooltip.boundingBox(), viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width && bounds.y + bounds.height <= viewport.height);
  assert.equal(await tooltip.evaluate(el => el.scrollHeight <= el.clientHeight), true);
  await shot("samples");
  await page.keyboard.press("Escape");
  await tooltip.waitFor({ state: "detached" });
  for (const [value, label] of [[1, "Low"], [50, "Mid"], [100, "High"]]) {
    await row.getByRole("button", { name: `Set Bottom roundness to ${label.toLowerCase()} (${value})`, exact: true }).click();
    assert.equal(await row.locator(".weight-value").innerText(), `${value} · ${label}`);
  }
  assert.ok(await row.getByRole("button", { name: "Increase Bottom roundness by 1 weight unit", exact: true }).isDisabled());
  await row.getByRole("button", { name: "Decrease Bottom roundness by 1 weight unit", exact: true }).click({ modifiers: ["Shift"] });
  assert.equal(await row.locator(".weight-value").innerText(), "95 · Roundness");
  await row.getByRole("button", { name: "Set Bottom roundness to mid (50)", exact: true }).click();
  const trial = await saved(50);
  assert.equal(trial.settings.creatureWeights.bottom_roundness, 0);
  assert.equal(trial.library.guides.find(guide => guide.scope === "creature").id, before.library.guides.find(guide => guide.scope === "creature").id);
  assert.equal(trial.library.jobs.length, before.library.jobs.length);
  const draft = trial.library.refinement_drafts.find(draft => draft.revision_id === ids.revisionId);
  assert.ok(draft, JSON.stringify({ ids, drafts: trial.library.refinement_drafts.map(item => ({ scene_id: item.scene_id, revision_id: item.revision_id })) }));
  assert.equal(draft.targets.head_size, before.settings.creatureWeights.head_size);
  assert.equal(draft.targets.body_height, before.settings.creatureWeights.body_height);
  await page.keyboard.press("Escape");
  await shot("control");
  await app.close(); app = null;
  await launch(); await openCreature();
  const restored = page.locator('.creature-feature-trials [data-control="bottom_roundness"]');
  await restored.scrollIntoViewIfNeeded();
  assert.equal(await restored.locator(".weight-value").innerText(), "50 · Mid");
  await restored.getByRole("button", { name: "Use Current / inherit for Bottom roundness", exact: true }).click();
  assert.equal(await restored.locator(".weight-value").innerText(), "Current / inherit");
  await saved(0);
  assert.equal(await app.evaluate(() => globalThis.roundnessRequests), 0);
  assert.deepEqual(errors, []);
  console.log("Bottom roundness UI passed: references, presets, bounds, keyboard preview, local drafts, restart and inherit reset; no provider requests.");
} catch (error) {
  if (app) await shot("failure").catch(() => {});
  throw error;
} finally {
  if (app) await app.close();
  const resolved = path.resolve(data);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("stronghold-roundness-ui-")) throw Error("Unexpected temporary roundness test directory");
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
