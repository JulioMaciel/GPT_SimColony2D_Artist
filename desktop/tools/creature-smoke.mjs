import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CREATURE_CONTROLS, isCreatureChoice } from "../src/shared/creatures.ts";
import { SHARED_DIRECTION_PARAMETERS, isDirectionParameter } from "../src/shared/direction-parameters.ts";
import { CREATURE_FEATURES, isCreatureFeature } from "../src/shared/creature-features.ts";
const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-creature-ui-"));
const fixture = path.resolve("tests/fixtures/stronghold-ruins.png"), output = path.join(data, "creature.png");
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "" };
delete env.ELECTRON_RUN_AS_NODE;
let app, page;
const errors = [];
async function launch() {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env });
  await app.evaluate(({ BrowserWindow, app }) => {
    const hide = (w) => { w.webContents.setBackgroundThrottling(false); w.setOpacity(0); w.setFocusable(false); w.setSkipTaskbar(true); };
    BrowserWindow.getAllWindows().forEach(hide); app.on("browser-window-created", (_, w) => hide(w));
  });
  page = await app.firstWindow(); page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(20000);
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
}
async function mock() {
  await app.evaluate(({ dialog }, { fixture, output, base64 }) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: output });
    globalThis.creatureRequests = [];
    globalThis.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses") throw Error("Unexpected network request");
      const body = JSON.parse(options.body), text = JSON.stringify(body.input);
      globalThis.creatureRequests.push(body);
      let value = { message: "Broad fur masses keep the small silhouette readable.", instruction_proposals: "- Use broad fur masses on furry creatures.", quick_replies: [], highlights: [] };
      if (text.includes("Visually compare EVERY")) value = { no_change: true, summary: "No new style lesson.", learned_preferences: "", evidence: [] };
      if (text.includes("REVIEW REUSABLE GUIDE PREFERENCE")) value = { decision: "add", reason: "Supported by the user's reference preference.", existing_rule: "" };
      const result = [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(value) }] }];
      if (body.tools) {
        if (body.tools[0].background !== "transparent") throw Error("Creature request must ask for transparency");
        result.push({ type: "image_generation_call", result: base64 });
      }
      return new Response(JSON.stringify({ id: "creature-ui-mock", status: "completed", output: result, usage: { input_tokens: 50, output_tokens: 80 } }), { status: 200 });
    };
  }, { fixture, output, base64: fs.readFileSync(fixture).toString("base64") });
}
async function idle() { await page.waitForFunction(async () => !(await window.studio.invoke("snapshot", undefined)).busy); await page.waitForTimeout(150); }
async function screenshot(name) {
  await page.evaluate(async () => { await Promise.all([...document.images].map((img) => img.decode().catch(() => {}))); await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))); });
  const encoded = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString("base64"));
  fs.mkdirSync("test-results", { recursive: true }); fs.writeFileSync(`test-results/${name}.png`, Buffer.from(encoded, "base64"));
}
const snapshot = () => page.evaluate(() => window.studio.invoke("snapshot", undefined));
try {
  await launch(); await mock();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("OpenAI API key").fill("creature-ui-test-key");
  await page.getByLabel("Remember key securely on this computer").uncheck();
  await page.getByRole("button", { name: "Save connection" }).click();
  await page.getByText("API key connected", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Creatures", exact: true }).click();
  await page.getByRole("heading", { name: "Creature library." }).waitFor();
  assert.equal(await page.locator(".module-switch .active").innerText(), "Creatures");
  await screenshot("creature-library");
  await page.getByRole("button", { name: "Explore the roster · 70" }).click();
  assert.equal(await page.locator(".creature-roster section > button").count(), 70);
  await page.locator(".creature-roster section > button").filter({ hasText: "Human" }).first().click();
  await page.getByLabel("Creature gender").selectOption("female");
  await page.getByLabel("Creature profession").selectOption("blacksmith");
  await page.getByLabel("Creature name", { exact: true }).fill("Mara the smith");
  await screenshot("creature-create");
  await page.getByRole("button", { name: "Draw this creature", exact: true }).click(); await idle();
  await page.getByRole("heading", { name: "Mara the smith", exact: true }).waitFor();
  assert.equal(await page.locator(".creature-slider").count(), CREATURE_CONTROLS.length);
  assert.equal(await page.locator('.creature-sliders input[type="range"]').count(), 0);
  const first = (await snapshot()).library.revisions[0];
  assert.equal(first.width, 768); assert.equal(first.height, 512);
  for (const [key] of CREATURE_CONTROLS) {
    const shortcuts = page.locator(`.creature-slider[data-control="${key}"] .weight-strength-shortcuts`);
    assert.equal(await shortcuts.count(), isCreatureFeature(key) || isCreatureChoice(key) ? 0 : 1,
      `${key} coarse-strength eligibility`);
  }
  const interiorShortcuts = page.locator('[data-control="interior_lines"] .weight-strength-shortcuts');
  await interiorShortcuts.locator("summary").click();
  await page.getByRole("button", { name: "Set Interior-line emphasis to a slight decrease from the Parent or documented base style", exact: true }).click();
  assert.equal(await page.locator('[data-control="interior_lines"] .weight-value').textContent(), "-4");
  await page.getByRole("button", { name: "Use Current / inherit for Interior-line emphasis", exact: true }).click();
  assert.equal(await page.locator('[data-control="interior_lines"] .weight-value').textContent(), "Current / inherit");
  const beforeSamples = await snapshot();
  const requestsBeforeSamples = await app.evaluate(() => globalThis.creatureRequests.length);
  for (const [key, label] of CREATURE_CONTROLS) {
    const row = page.locator(`.creature-slider[data-control="${key}"]`);
    await row.scrollIntoViewIfNeeded();
    await row.hover();
    const tooltip = page.getByRole("tooltip");
    await tooltip.getByRole("heading", { name: label, exact: true }).waitFor();
    if (isCreatureFeature(key)) {
      for (const caption of ["0 · NONE", "1 · VERY SUBTLE", "6 · DEFINED"])
        await tooltip.getByText(caption, { exact: true }).waitFor();
      assert.equal(await tooltip.locator(".creature-feature-image[role=img]").count(), 3);
      await page.waitForFunction(() => [...document.querySelectorAll(".creature-feature-samples img")]
        .every((img) => img.complete && img.naturalWidth > 0 && img.naturalWidth === 2 * img.naturalHeight));
      assert.equal(await row.locator(".weight-value").textContent(), "0 · None");
      assert.ok(await row.getByRole("button", { name: `Decrease ${label} by 1 weight unit`, exact: true }).isDisabled());
      await screenshot(`creature-feature-${key}`);
      await page.keyboard.press("Escape"); await tooltip.waitFor({ state: "detached" });
      await row.getByRole("button", { name: `${label} samples`, exact: true }).focus();
      await tooltip.getByRole("heading", { name: label, exact: true }).waitFor();
      await page.keyboard.press("Escape"); await tooltip.waitFor({ state: "detached" });
      continue;
    }
    if (isCreatureChoice(key)) {
      assert.equal(await tooltip.locator(".creature-eye-cell[role=img]").count(), 6);
      await page.waitForFunction(() => [...document.querySelectorAll(".creature-eye-samples img")]
        .every((img) => img.complete && img.naturalWidth > 0 && img.naturalWidth * 2 === img.naturalHeight * 3));
    } else {
      await tooltip.getByText("MIN · LESS", { exact: true }).waitFor();
      await tooltip.getByText("MAX · MORE", { exact: true }).waitFor();
      if (await tooltip.locator("img").count() === 2) {
        assert.equal(await tooltip.locator("img").count(), 2);
        await page.waitForFunction(() => [...document.querySelectorAll(".creature-sample-popover img")]
          .every((img) => img.complete && img.naturalWidth > 0 && img.naturalWidth === 2 * img.naturalHeight));
        const images = await tooltip.locator("img").evaluateAll((imgs) => imgs.map((img) => ({ src: img.src,
          label: img.alt || img.closest('[role="img"]')?.getAttribute("aria-label") || "", left: getComputedStyle(img).left })));
        assert.ok(images.every((img) => img.src.includes(`${key}_comparison`) && !img.src.includes("undefined")));
        assert.match(images[0].label, /^Minimum/i); assert.match(images[1].label, /^Maximum/i);
        assert.equal(images[0].left, "0px"); assert.ok(parseFloat(images[1].left) < 0);
        if (isDirectionParameter(key)) await screenshot(`creature-sample-${key}`);
      } else {
        assert.equal(await tooltip.locator(".creature-art-sample svg[role=img]").count(), 2);
      }
      const edge = await tooltip.locator(".property-sample-image").first().evaluate((el) => el.getBoundingClientRect().width);
      assert.equal(edge, 297, "Creature art samples should also be 50% larger");
    }
    const rect = await tooltip.boundingBox(), viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= viewport.width && rect.y + rect.height <= viewport.height);
    if (key === "outlines") await screenshot("creature-hover-samples");
    await page.keyboard.press("Escape"); await tooltip.waitFor({ state: "detached" });
    // Keyboard users receive the same preview without changing a weight.
    if (!isCreatureChoice(key)) {
      await row.getByRole("button", { name: `${label} samples`, exact: true }).focus();
      await tooltip.getByRole("heading", { name: label, exact: true }).waitFor();
      await page.keyboard.press("Escape"); await tooltip.waitFor({ state: "detached" });
    }
  }
  const afterSamples = await snapshot();
  assert.equal(afterSamples.library.jobs.length, beforeSamples.library.jobs.length);
  assert.deepEqual(afterSamples.settings.creatureWeights, beforeSamples.settings.creatureWeights);
  assert.equal(await app.evaluate(() => globalThis.creatureRequests.length), requestsBeforeSamples);
  for (const { key, label } of SHARED_DIRECTION_PARAMETERS) {
    const value = page.locator(`.creature-slider[data-control="${key}"] .weight-value`);
    assert.equal(await value.textContent(), "Current / inherit");
    await page.getByRole("button", { name: `Decrease ${label} by 1 weight unit`, exact: true }).click();
    assert.equal(await value.textContent(), "-1");
    await page.getByRole("button", { name: `Use Current / inherit for ${label}`, exact: true }).click();
    assert.equal(await value.textContent(), "Current / inherit");
    await page.getByRole("button", { name: `Increase ${label} by 1 weight unit`, exact: true }).click();
    assert.equal(await value.textContent(), "+1");
  }
  const faceSamples = page.getByRole("button", { name: "Face detail samples", exact: true });
  await faceSamples.scrollIntoViewIfNeeded();
  await faceSamples.click(); await page.getByRole("tooltip").waitFor();
  await page.getByRole("heading", { name: "Mara the smith", exact: true }).hover();
  await page.getByRole("tooltip").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Increase Face detail by 1 weight unit", exact: true }).focus(); await page.getByRole("tooltip").waitFor();
  await page.locator(".creature-sliders").evaluate((el) => { el.scrollTop += 35; });
  await page.getByRole("tooltip").waitFor({ state: "detached" });
  const increaseFace = page.getByRole("button", { name: "Increase Face detail by 1 weight unit", exact: true });
  await increaseFace.scrollIntoViewIfNeeded();
  await increaseFace.click();
  await increaseFace.click();
  await increaseFace.focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator('[data-control="face"] .weight-value').textContent(), "38");
  await page.getByRole("button", { name: "Decrease Face detail by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="face"] .weight-value').textContent(), "37");
  await page.getByRole("button", { name: /Creature library/ }).click();
  await page.getByRole("button", { name: /Mara the smith/ }).click();
  await page.waitForFunction(() => document.querySelector('[data-control="face"] .weight-value')?.textContent === "37");
  await page.getByLabel("Edit instruction", { exact: true }).fill("A simpler apron and warmer hair.");
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click(); await idle();
  assert.equal((await snapshot()).library.revisions.length, 2);
  const parameterJob = (await snapshot()).library.jobs.at(-1);
  for (const parameter of SHARED_DIRECTION_PARAMETERS) {
    const { key, label } = parameter;
    assert.equal(parameterJob.targets[key], 1);
    assert.ok(parameterJob.prompt_structure.user_content.includes(`${label}: make a slight increase relative to the Parent`));
    assert.ok(parameterJob.prompt_structure.user_content.includes(parameter.more));
    assert.doesNotMatch(parameterJob.prompt_structure.user_content, new RegExp(`${label}:.*\\b1\\b`));
    assert.ok(!parameterJob.prompt_structure.developer_policy.includes(`${label}: make a slight increase`));
  }
  await page.getByRole("button", { name: "Keep version", exact: true }).click();
  await page.getByRole("button", { name: "Score 8", exact: true }).click();
  await page.getByRole("button", { name: "Keep version", exact: true }).last().click(); await idle();
  await page.getByRole("button", { name: "Learn from scores", exact: true }).click(); await idle();
  await screenshot("creature-workspace");
  const source = (await snapshot()).library.scenes[0];
  await page.getByRole("button", { name: "Draw base body", exact: true }).click(); await idle();
  let state = await snapshot();
  assert.equal(state.library.scenes.at(-1).creature.asset, "body");
  assert.equal(state.library.scenes.at(-1).creature.source_revision_id, source.accepted_revision_id);
  await page.getByRole("button", { name: "Open source creature" }).click();
  const beforeClothing = await snapshot();
  const requestsBeforeClothing = await app.evaluate(() => globalThis.creatureRequests.filter((r) => r.tools).length);
  await page.getByRole("button", { name: "Separate clothing", exact: true }).click(); await idle();
  assert.equal(await page.getByLabel("Clothing piece").count(), 0);
  state = await snapshot(); assert.equal(state.library.scenes.at(-1).creature.equipment, "all");
  assert.equal(state.library.scenes.length, beforeClothing.library.scenes.length + 1);
  assert.equal(state.library.jobs.length, beforeClothing.library.jobs.length + 1);
  assert.equal(state.library.revisions.length, beforeClothing.library.revisions.length + 1);
  assert.equal(await app.evaluate(() => globalThis.creatureRequests.filter((r) => r.tools).length), requestsBeforeClothing + 1);
  assert.equal(state.library.revisions.at(-1).width, 960);
  assert.equal(state.library.revisions.at(-1).height, 1440);
  assert.match(state.library.jobs.at(-1).prompt, /exactly ONE PNG containing ALL five clothing categories/);
  assert.equal((await app.evaluate(() => globalThis.creatureRequests.filter((r) => r.tools).at(-1))).tools[0].size, "1024x1536");
  await screenshot("complete-clothing-sheet-workspace");
  await page.getByRole("button", { name: "Export PNG", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".toast")?.textContent.includes("Exported PNG"));
  const clothingLayout = JSON.parse(fs.readFileSync(output + ".json", "utf8")).sheet_layout;
  assert.equal(clothingLayout.cells[1].x, 320);
  assert.equal(clothingLayout.cells.length, 15);
  assert.deepEqual(clothingLayout.equipment_rows, ["headwear", "torso", "cloak", "apron", "belt"]);
  assert.deepEqual(clothingLayout.cells.at(-1), { direction: "south", equipment: "belt", x: 640, y: 1152, width: 320, height: 288 });
  await page.getByRole("button", { name: "Open source creature" }).click();
  await page.getByRole("button", { name: "Draw male variant", exact: true }).click(); await idle();
  assert.equal((await snapshot()).library.scenes.at(-1).creature.gender, "male");
  await page.getByRole("button", { name: "Learn from reference", exact: true }).click();
  await page.getByRole("button", { name: "Choose a reference", exact: true }).click();
  state = await snapshot();
  const learning = state.library.learn_sessions.at(-1);
  assert.equal(learning.module, "creatures");
  await page.evaluate((id) => window.studio.invoke("discussReference", { id, message: "Use broad fur masses on furry creatures." }), learning.id); await idle();
  await page.evaluate((id) => window.studio.invoke("applyLearning", id), learning.id); await idle();
  state = await snapshot();
  assert.match(state.library.guides.findLast((g) => g.scope === "creature").text, /broad fur masses/);
  assert.doesNotMatch(state.library.guides.findLast((g) => g.scope === "global").text, /broad fur masses/);
  assert.equal(state.settings.creatureWeights.face, 37);
  await page.getByRole("button", { name: /Creature library/ }).click();
  await page.getByRole("button", { name: "Monsters", exact: true }).click();
  await page.getByRole("heading", { name: "Monster library." }).waitFor();
  assert.equal(await page.locator(".scene-card").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Your monsters · 0", exact: true }).count(), 1);
  await screenshot("monster-library");
  await page.getByRole("button", { name: "New monster", exact: true }).click();
  assert.equal(await page.getByLabel("Creature family").inputValue(), "monster");
  assert.ok(await page.getByLabel("Creature profession").isDisabled());
  await page.getByLabel("Creature family").selectOption("pawn");
  await page.getByLabel("Creature profession").selectOption("knight");
  await page.getByLabel("Creature family").selectOption("monster");
  assert.equal(await page.getByLabel("Creature profession").inputValue(), "");
  assert.equal(await page.getByLabel("Creature species").inputValue(), "");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Explore the roster · 20" }).click();
  assert.equal(await page.locator(".creature-roster section > button").count(), 20);
  await page.getByLabel("Search creatures").fill("Crowned wraith");
  assert.equal(await page.locator(".creature-roster section > button").count(), 1);
  await page.getByLabel("Search creatures").fill("");
  await screenshot("monster-roster");
  await page.locator(".creature-roster section > button").filter({ hasText: "Lich" }).first().click();
  assert.equal(await page.getByLabel("Creature species").inputValue(), "lich");
  await page.getByLabel("Creature gender").selectOption("female");
  await page.getByLabel("Creature name", { exact: true }).fill("Ash lich");
  await page.getByLabel("Creature design notes").fill("One bronze skull clasp, no crown.");
  await screenshot("monster-create");
  await page.getByRole("button", { name: "Draw this monster", exact: true }).click(); await idle();
  await page.getByRole("heading", { name: "Ash lich", exact: true }).waitFor();
  state = await snapshot();
  const monsterSource = state.library.scenes.at(-1), monsterJob = state.library.jobs.at(-1);
  assert.equal(monsterSource.creature.kind, "monster");
  assert.equal(monsterSource.creature.profession, "");
  assert.equal(monsterSource.creature.gender, "female");
  assert.equal(state.library.revisions.at(-1).width, 768);
  assert.equal(await page.locator(".creature-slider").count(), CREATURE_CONTROLS.length);
  assert.ok(monsterJob.references.some((ref) => ref.role.startsWith("Monster concept sample")));
  assert.ok(monsterJob.prompt.includes("not a target style or required ornament density"));
  assert.ok(monsterJob.prompt.includes("One bronze skull clasp, no crown."));
  assert.ok(monsterJob.guide_ids.every((id) => state.library.guides.find((g) => g.id === id).scope === "creature"));
  await page.getByLabel("Edit instruction", { exact: true }).fill("Simpler collar in all three views.");
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click(); await idle();
  state = await snapshot();
  assert.ok(!state.library.jobs.at(-1).references.some((ref) => ref.role.startsWith("Monster concept sample")));
  await screenshot("monster-workspace");
  await page.getByRole("button", { name: "Draw base body", exact: true }).click(); await idle();
  assert.equal((await snapshot()).library.scenes.at(-1).creature.kind, "monster");
  assert.equal((await snapshot()).library.scenes.at(-1).creature.asset, "body");
  await page.getByRole("button", { name: "Open source creature" }).click();
  await page.getByRole("button", { name: "Separate clothing", exact: true }).click(); await idle();
  assert.equal((await snapshot()).library.scenes.at(-1).creature.equipment, "all");
  await page.getByRole("button", { name: /Creature library/ }).click();
  await page.getByRole("button", { name: "Monsters", exact: true }).click();
  await page.getByRole("button", { name: "Random monster", exact: true }).click(); await idle();
  state = await snapshot();
  assert.equal(state.library.scenes.at(-1).creature.kind, "monster");
  assert.equal(state.library.scenes.at(-1).random_creature, true);
  await page.getByRole("button", { name: /Creature library/ }).click();
  await page.getByRole("button", { name: "Monsters", exact: true }).click();
  assert.equal(await page.locator(".scene-card").count(), 4);
  assert.equal(await page.getByRole("button", { name: "Your monsters · 4", exact: true }).count(), 1);
  await page.getByLabel("Search creatures").fill("Ash lich");
  assert.equal(await page.locator(".scene-card").count(), 1);
  await page.getByLabel("Search creatures").fill("");
  await page.getByRole("button", { name: "Pawns", exact: true }).click();
  assert.equal(await page.locator(".scene-card").count(), 4);
  const requests = await app.evaluate(() => globalThis.creatureRequests);
  assert.ok(requests.every((r) => !JSON.stringify(r.input).includes("Environment only: no characters")));
  const variants = requests.filter((r) => r.tools && JSON.stringify(r.input).includes("SOURCE EDIT STARTING CANVAS"));
  assert.equal(variants.length, 5);
  assert.ok(variants.every((r) => r.tools[0].action === "edit"));
  await app.close(); app = null;
  await launch();
  await page.getByRole("button", { name: "Creatures", exact: true }).click();
  state = await snapshot(); assert.equal(state.library.scenes.length, 8);
  assert.equal(state.library.scenes.find((s) => s.id === monsterSource.id).creature.species, "lich");
  await page.getByRole("button", { name: "Monsters", exact: true }).click();
  assert.equal(await page.locator(".scene-card").count(), 4);
  await page.getByRole("button", { name: "All", exact: true }).click();
  for (const { key } of SHARED_DIRECTION_PARAMETERS) assert.equal(state.settings.creatureWeights[key], 1);
  assert.equal(state.settings.creatureWeights.face, 37);
  await page.getByRole("button", { name: "Scenes", exact: true }).click();
  assert.equal(await page.locator(".scene-card:not(.new-scene-card)").count(), 0);
  await page.getByRole("button", { name: "Creatures", exact: true }).click();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 760));
  await page.waitForFunction(() => innerWidth <= 1080);
  await screenshot("creature-library-small");
  await page.getByRole("button", { name: "Monsters", exact: true }).click();
  await screenshot("monster-library-small");
  await page.getByRole("button", { name: "New monster", exact: true }).click();
  await page.getByRole("button", { name: "Draw this monster", exact: true }).scrollIntoViewIfNeeded();
  await screenshot("monster-create-small");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.locator(".scene-card").filter({ hasText: "Mara the smith" }).first().click();
  const smallSample = page.getByRole("button", { name: "Silhouette simplicity samples", exact: true });
  await smallSample.scrollIntoViewIfNeeded(); await smallSample.focus();
  await page.getByRole("tooltip").waitFor();
  let tip = await page.getByRole("tooltip").boundingBox();
  const smallViewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  assert.ok(tip.x >= 0 && tip.y >= 0 && tip.x + tip.width <= smallViewport.width && tip.y + tip.height <= smallViewport.height);
  assert.ok(await page.getByRole("tooltip").evaluate((tip) => tip.scrollHeight <= tip.clientHeight), "The larger creature samples keep their full explanation visible");
  await screenshot("creature-hover-small");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1120, 780));
  await page.getByRole("tooltip").waitFor({ state: "detached" });

  // Feature trials stay with the chosen artwork across generation and restart.
  await mock();
  await page.evaluate(() => window.studio.invoke("saveSettings", { apiKey: "creature-ui-test-key", rememberKey: false }));
  const featureSource = (await snapshot()).library.scenes.find((s) => s.title === "Mara the smith");
  const guideBeforeFeatures = (await snapshot()).library.guides.findLast((g) => g.scope === "creature").id;
  for (const [key, value] of [["nose", 1], ["hands", 3], ["waist", 6]]) {
    const label = CREATURE_FEATURES.find((feature) => feature.key === key).label;
    for (let step = 0; step < value; step++) await page.getByRole("button", { name: `Increase ${label} by 1 weight unit`, exact: true }).click();
  }
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click(); await idle();
  state = await snapshot();
  const featureJob = state.library.jobs.at(-1);
  assert.equal(featureJob.targets.hands, 3); assert.equal(featureJob.targets.waist, 6);
  assert.equal(state.settings.creatureWeights.hands, 0);
  assert.equal(state.library.guides.findLast((g) => g.scope === "creature").id, guideBeforeFeatures);
  assert.equal(await page.locator('[data-control="hands"] .weight-value').textContent(), "3");
  await page.getByRole("button", { name: "Waist definition samples", exact: true }).focus();
  await page.getByRole("tooltip").getByText("0 · NONE", { exact: true }).waitFor();
  tip = await page.getByRole("tooltip").boundingBox();
  const featureViewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  assert.ok(tip.x >= 0 && tip.y >= 0 && tip.x + tip.width <= featureViewport.width && tip.y + tip.height <= featureViewport.height);
  await screenshot("creature-feature-trials");
  await page.keyboard.press("Escape");
  await app.close(); app = null;
  await launch(); await mock();
  await page.evaluate(() => window.studio.invoke("saveSettings", { apiKey: "creature-ui-test-key", rememberKey: false }));
  await page.getByRole("button", { name: "Creatures", exact: true }).click();
  await page.locator(".scene-card").filter({ hasText: "Mara the smith" }).first().click();
  assert.equal(await page.locator('[data-control="hands"] .weight-value').textContent(), "3");
  const newTrial = await page.evaluate(() => window.studio.invoke("createCreature", { title: "Isolated trial", kind: "pawn", species: "human", random: true })); await idle();
  state = await snapshot();
  assert.equal(state.library.jobs.findLast((job) => job.scene_id === newTrial).targets.hands, 0);
  await page.getByRole("button", { name: "Export features to global Art Direction", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".toast")?.textContent.includes("Features exported"));
  state = await snapshot();
  assert.equal(state.settings.creatureWeights.hands, 3);
  const exportedGuide = state.library.guides.findLast((guide) => guide.scope === "creature");
  assert.match(exportedGuide.text, /Hands = 3:/);
  assert.equal(exportedGuide.source_scene_id, featureSource.id);
  const future = await page.evaluate(() => window.studio.invoke("createCreature", { title: "Global features", kind: "pawn", species: "human", random: true })); await idle();
  state = await snapshot();
  assert.equal(state.library.jobs.findLast((job) => job.scene_id === future).targets.hands, 3);
  assert.equal(state.library.jobs.findLast((job) => job.scene_id === newTrial).targets.hands, 0);
  await page.getByRole("button", { name: "Set Hands to None", exact: true }).click();
  assert.equal(await page.locator('[data-control="hands"] .weight-value').textContent(), "0 · None");
  await page.waitForTimeout(400);
  assert.equal((await snapshot()).settings.creatureWeights.hands, 3);
  assert.equal(errors.length, 0, errors.join("\n"));
  fs.writeFileSync("test-results/creature-ui-summary.json", JSON.stringify({ passed: true, creatures: state.library.scenes.length, requests: requests.length,
    checks: ["70-species roster including 20 monster archetypes", "Custom adult pawn", "Transparent provider request", "Compact dimensions", "Ten controls and saved draft", "Ten painted comparison pairs at 150% sample size", "Optional signed offsets, inherit reset and frozen scoped instructions", "Hover, focus and sample-button previews", "Escape, mouse leave, scroll and resize dismissal", "Samples cause no provider calls or weight changes", "Small-window popover bounds", "Version refinement and Keep", "Base body", "One clothing layer", "Male variant", "Directional export frames", "Separate reference learning", "Monster family, roster and search", "Family switching clears incompatible profession", "Custom and random monster generation", "Shared creature guide and controls", "Frozen concept evidence only for new monsters", "Monster refinement, base body and clothing", "Restart persistence", "Scene library isolation"], errors }, null, 2));
  console.log("Creature Electron checks passed.");
} catch (error) {
  if (app) await screenshot("creature-failure").catch(() => {});
  throw error;
} finally {
  if (app) await app.close();
  const resolved = path.resolve(data);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith("stronghold-creature-ui-")) throw Error("Unexpected temporary test directory");
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
