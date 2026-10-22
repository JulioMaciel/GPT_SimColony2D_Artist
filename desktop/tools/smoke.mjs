import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { DEFAULT_WEIGHTS } from "../src/shared/art.ts";
import { SCENE_DIRECTION_PARAMETERS, isDirectionParameter } from "../src/shared/direction-parameters.ts";
const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-electron-ui-"));
const fixture = path.resolve("tests/fixtures/stronghold-ruins.png"),
  exports = path.join(data, "export.png");
fs.mkdirSync("test-results", { recursive: true });
const env = {
  ...process.env,
  STUDIO_DATA_DIR: data,
  STUDIO_TEST: "1",
  OPENAI_API_KEY: "",
};
delete env.ELECTRON_RUN_AS_NODE;
const errors = [];
const controlStrengthOnlyComplete = Symbol("control-strength-only-complete");
let app;
async function launch() {
  app = await electron.launch({
    executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."],
    cwd: process.cwd(),
    env,
    timeout: 30000,
  });
  // Isolated test libraries must not look like the user's real studio opening empty.
  await app.evaluate(({ app, BrowserWindow }) => {
    const keepOutOfSight = (window) => {
      window.webContents.setBackgroundThrottling(false);
      window.setOpacity(0);
      window.setFocusable(false);
      window.setSkipTaskbar(true);
    };
    for (const window of BrowserWindow.getAllWindows()) keepOutOfSight(window);
    app.on("browser-window-created", (_event, window) => keepOutOfSight(window));
  });
  const page = await app.firstWindow();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
  assert.equal(await app.evaluate(({ BrowserWindow }) => {
    return BrowserWindow.getAllWindows().every((window) => window.getOpacity() === 0 && !window.isFocusable());
  }), true);
  return page;
}
async function openAdvancedControls(page) {
  const advanced = page.locator(".advanced-control-group");
  if (await advanced.getAttribute("open") === null) {
    const summary = page.locator(".advanced-control-group > summary");
    await summary.focus();
    await page.keyboard.press("Enter");
  }
}
async function installMock() {
  await app.evaluate(
    ({ dialog, clipboard, ClipboardItem, nativeImage }, { fixture, exports, base64 }) => {
      const bytes = Buffer.from(base64, "base64");
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [fixture],
      });
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: exports,
      });
      clipboard.read = async () => [
        new ClipboardItem({
          "image/png": new Blob([bytes], { type: "image/png" }),
        }),
      ];
      globalThis.fetch = async (url, options) => {
        if (url !== "https://api.openai.com/v1/responses")
          throw Error("Unexpected network request in UI test");
        const body = JSON.parse(options.body),
          text = JSON.stringify(body.input);
        let value = {
          message:
            "The reference uses selective outlines. Which line treatment should we preserve?",
          highlights: [
            { x: 0.15, y: 0.15, width: 0.2, height: 0.2, label: "Contour" },
          ],
          quick_replies: [
            "Keep selective outlines.",
            "Use lighter internal lines.",
          ],
          instruction_proposals: "- Preserve selective outer contours.",
          explore_another_detail: false,
        };
        if (text.includes("Interpret the user"))
          value = {
            status: "ready",
            instruction:
              "Strengthen weak outlines on all clearly matching objects across the image.",
            global_rule: "Maintain clear outer contours.",
            slider_targets: { outlines: 66 },
            reasoning: "The recurring contours are weak.",
          };
        if (text.includes("Visually compare EVERY")) {
          const prompt = body.input[0].content[0].text;
          const parsedHistory = JSON.parse(prompt.split("HISTORY\n")[1].split("\nFinal score:")[0]);
          const history = Array.isArray(parsedHistory) ? parsedHistory : parsedHistory.revisions || [];
          value = {
            no_change: false,
            summary: "Preserve the clearer contours.",
            learned_preferences:
              "- Use selective dark contours and quiet surface texture.",
            evidence: [{ preference: "- Use selective dark contours and quiet surface texture.",
              revision_ids: [history.find((entry) => entry.is_final_choice).revision_id],
              observation: "The final scored image shows clearer outer contours and quieter surfaces." }],
          };
        }
        if (text.includes("CHECK HIGHLIGHTED CORRECTIONS")) {
          if (globalThis.failCorrectionCheck) throw Error("Mock correction check unavailable");
          const prompt = body.input.flatMap((message) => message.content || [])
            .find((item) => item.type === "input_text" && item.text?.includes("CHECK HIGHLIGHTED CORRECTIONS")).text;
          const requests = prompt.split("FROZEN USER CORRECTIONS\n")[1].split("\n").map((line) => JSON.parse(line));
          const targets = prompt.includes("\nREQUIRED VISUAL FEATURES\n") ? JSON.parse(prompt.split("\nREQUIRED VISUAL FEATURES\n")[1].split("\n")[0]) : [];
          value = { corrections: requests.map((request) => ({
            annotation_id: request.annotation_id,
            status: globalThis.disagreeCorrectionCheck && prompt.includes("INDEPENDENT DETAIL CHECK") ? "satisfied" : "unmet",
            evidence: globalThis.disagreeCorrectionCheck && prompt.includes("INDEPENDENT DETAIL CHECK")
              ? "The highlighted object has clearer contours." : "The requested contours remain unchanged in the result.",
            repair_instruction: globalThis.disagreeCorrectionCheck && prompt.includes("INDEPENDENT DETAIL CHECK")
              ? "" : "Strengthen the contours on the highlighted and matching objects.",
            ...(globalThis.stallCorrectionCheck ? { visible_change: "unchanged" } : {}),
            ...(targets.some((target) => target.annotation_id === request.annotation_id) ? {
              features: targets.find((target) => target.annotation_id === request.annotation_id).required_features.map((name) => ({ name,
                status: name === "right_lateral_face" ? "unmet" : "satisfied", evidence: name === "right_lateral_face" ? "The right wall face is still absent." : "This plane is visible." })),
            } : {}),
          })) };
        }
        if (text.includes("LOCATE WALLS FOR TARGETED REPAINT")) {
          const annotations = JSON.parse(body.input[0].content[0].text.split("\nWALL CORRECTIONS\n")[1]);
          value = { regions: [{ annotation_ids: annotations.map((annotation) => annotation.id), rect: { x: 100, y: 100, width: 30, height: 200 } }] };
        }
        if (text.includes("REVIEW REUSABLE GUIDE PREFERENCE"))
          value = { decision: "add", reason: "This feedback supports a reusable contour preference.", existing_rule: "" };
        const output = [
          {
            type: "message",
            content: [{ type: "output_text", text: JSON.stringify(value) }],
          },
        ];
        if (globalThis.stallCorrectionCheck && !globalThis.verifyWallTarget && body.tools?.some((x) => x.type === "image_generation") &&
          body.tools.find((x) => x.type === "image_generation").action !== "generate")
          throw Error("A missed correction must switch to fresh generation");
        if (globalThis.verifyWallTarget && text.includes("TARGETED WALL REPAINT") && body.tools?.some((x) => x.type === "image_generation") &&
          !body.tools.find((x) => x.type === "image_generation").input_image_mask?.image_url.startsWith("data:image/png;base64,"))
          throw Error("The targeted wall repaint must carry its alpha mask");
        if (globalThis.verifyWallTarget && text.includes("TARGETED WALL REPAINT") && body.tools?.some((x) => x.type === "image_generation")) {
          const image = body.input.flatMap((message) => message.content).find((item) => item.type === "input_image");
          const pixels = nativeImage.createFromBuffer(Buffer.from(image.image_url.split(",")[1], "base64")).toBitmap();
          if (!pixels.some((value, index) => index % 4 === 3 && value === 0)) throw Error("The working canvas must clear the wall pixels before reconstruction");
        }
        if (body.tools?.some((x) => x.type === "image_generation"))
          output.push({
            type: "image_generation_call",
            result: bytes.toString("base64"),
            usage: { input_tokens: 100, output_tokens: 200 },
          });
        return new Response(
          JSON.stringify({
            id: "mock-response-" + Date.now(),
            status: "completed",
            output,
            usage: { input_tokens: 150, output_tokens: 250 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      };
    },
    { fixture, exports, base64: fs.readFileSync(fixture).toString("base64") },
  );
}
async function idle(page) {
  await page.waitForFunction(
    async () => !(await window.studio.invoke("snapshot", undefined)).busy,
  );
  await page.waitForTimeout(120);
}
async function saveScreenshot(page, destination) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const window = await app.browserWindow(page);
  const base64 = await window.evaluate(async (window) =>
    (await window.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true }))
      .toPNG().toString("base64"));
  fs.writeFileSync(destination, Buffer.from(base64, "base64"));
}
try {
  const page = await launch();
  await installMock();
  console.log("UI: connected test window");
  if (process.env.STUDIO_CREATE_ICON === "1") {
    const svg = fs
      .readFileSync("assets/icon-source.svg", "utf8")
      .replace('width="128" height="128"', 'width="256" height="256"');
    const base64 = await page.evaluate(async (svg) => {
      const image = new Image();
      image.src = "data:image/svg+xml;base64," + btoa(svg);
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      canvas.getContext("2d").drawImage(image, 0, 0);
      return canvas.toDataURL("image/png").split(",")[1];
    }, svg);
    const png = Buffer.from(base64, "base64");
    fs.mkdirSync("assets", { recursive: true });
    fs.writeFileSync("assets/icon.png", png);
    const header = Buffer.alloc(22);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(1, 4);
    header.writeUInt16LE(1, 10);
    header.writeUInt16LE(32, 12);
    header.writeUInt32LE(png.length, 14);
    header.writeUInt32LE(22, 18);
    fs.writeFileSync("assets/icon.ico", Buffer.concat([header, png]));
  }
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("OpenAI API key").fill("ui-test-key");
  await page.getByLabel("Remember key securely on this computer").uncheck();
  await page.getByRole("button", { name: "Save connection" }).click();
  await page.getByText("API key connected", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "New scene", exact: true })
    .first()
    .click();
  await page.getByLabel("Scene name").fill("The old abbey");
  await page
    .getByLabel("Scene brief")
    .fill(
      "A ruined medieval abbey with a quiet cloister and readable stonework.",
    );
  await page.getByLabel("Tags", { exact: true }).fill("abbey, ruins");
  await page.getByRole("button", { name: "Create scene", exact: true }).click();
  await page
    .getByRole("heading", { name: "The old abbey", exact: true })
    .waitFor();
  assert.equal(await page.getByRole("button", { name: "Redraw with latest art rules", exact: true }).isEnabled(), true);
  await page.getByRole("button", { name: "Import a PNG instead" }).click();
  await page.locator(".revision-card").waitFor();
  await page.waitForFunction(
    () =>
      !document.querySelector(".viewer-empty") &&
      document.querySelector("canvas")?.width > 0,
  );
  console.log("UI: imported image rendered");
  assert.equal(await page.getByRole("button", { name: "Redraw with latest art rules", exact: true }).isEnabled(), true);
  const original = await page.evaluate(async () => {
    const s = await window.studio.invoke("snapshot", undefined);
    return {
      id: s.library.revisions[0].id,
      path: s.library.revisions[0].image_path,
      hash: s.library.revisions[0].sha256,
    };
  });
  await page.getByLabel("Preview sampling", { exact: true }).selectOption("pixels");
  await page.waitForFunction(() => document.querySelector("canvas").getContext("2d").imageSmoothingEnabled === false);
  await page.getByLabel("Preview sampling", { exact: true }).selectOption("smooth");
  await page.waitForFunction(() => document.querySelector("canvas").getContext("2d").imageSmoothingEnabled === true);
  await page.getByLabel("Preview sampling", { exact: true }).selectOption("pixels");
  await page.getByTitle("Toggle preview grid", { exact: true }).click();
  await page.getByLabel("Preview grid cell size", { exact: true }).fill("48");
  await page.getByLabel("Preview grid origin X", { exact: true }).fill("7");
  await page.getByLabel("Preview grid origin Y", { exact: true }).fill("-9");
  await saveScreenshot(page, "test-results/preview-calibration.png");
  await page.getByTitle("Toggle preview grid", { exact: true }).click();
  assert.deepEqual((await page.locator('[data-control-group="common"] .slider-control').evaluateAll((rows) =>
    rows.map((row) => row.querySelector(".weight-sample-trigger span").textContent))).sort(),
  ["Outline emphasis", "Structural detail", "Surface texture"]);
  const advancedDetails = page.locator(".advanced-control-group");
  const advancedSummary = page.locator(".advanced-control-group > summary");
  assert.equal(await advancedDetails.getAttribute("open"), null);
  assert.equal(await page.locator('[data-control="wear"]').isVisible(), false);
  await advancedSummary.focus();
  await page.keyboard.press("Enter");
  assert.equal(await advancedDetails.getAttribute("open"), "");
  assert.equal(await page.locator('.sliders-panel .weight-control').count(), 38);
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "Current / inherit");
  assert.equal(await page.locator('.sliders-panel input[type="range"]').count(), 0);
  const layout = await page.evaluate(() => {
    const bounds = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
    return { versions: bounds(".version-history-panel"), controls: bounds(".sliders-panel"),
      refinement: bounds(".refinement-panel"), row: bounds(".slider-control") };
  });
  assert.ok(layout.controls.x >= layout.versions.right - 1);
  assert.ok(layout.refinement.x >= layout.controls.right - 1);
  assert.ok(layout.row.height <= 55, `Weight rows should be compact: ${layout.row.height}`);
  const startingValues = await page.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent])));
  const savedDraftsBeforeShortcuts = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.refinement_drafts);
  const parentStructure = await page.evaluate(async (revisionId) => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    return snapshot.library.revisions.find((revision) => revision.id === revisionId).targets.structure;
  }, original.id);
  const structureShortcuts = page.locator('[data-control="structure"] .weight-strength-shortcuts');
  await structureShortcuts.locator("summary").focus();
  await page.keyboard.press("Enter");
  assert.equal(await structureShortcuts.getAttribute("open"), "");
  assert.equal(await structureShortcuts.getByText("Provisional instruction bands, not measured image percentages.", { exact: false }).count(), 1);
  assert.deepEqual(await page.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), startingValues);
  assert.deepEqual(await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.refinement_drafts), savedDraftsBeforeShortcuts);
  await page.getByRole("button", { name: "Set Structural detail to a clear increase from the Parent or documented base style", exact: true }).focus();
  await page.keyboard.press("Enter");
  const structureValue = page.locator('[data-control="structure"] .weight-value');
  assert.equal(await structureValue.textContent(), String(parentStructure + 18));
  await page.getByRole("button", { name: "Increase Structural detail by 1 weight unit", exact: true }).focus();
  await page.keyboard.press("Enter");
  assert.equal(await structureValue.textContent(), String(parentStructure + 19));
  await page.getByRole("button", { name: "Decrease Structural detail by 1 weight unit", exact: true }).click();
  assert.equal(await structureValue.textContent(), String(parentStructure + 18));
  const hierarchyShortcuts = page.locator('[data-control="outline_hierarchy"] .weight-strength-shortcuts');
  await hierarchyShortcuts.locator("summary").click();
  await page.getByRole("button", { name: "Set Outline hierarchy to a slight decrease from the Parent or documented base style", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "-2");
  await page.getByRole("button", { name: "Increase Outline hierarchy by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "-1");
  await page.getByRole("button", { name: "Use Current / inherit for Outline hierarchy", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "Current / inherit");
  await page.getByRole("button", { name: "Reset weights to their starting values" }).click();
  assert.deepEqual(await page.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), startingValues);
  const startingWear = Number(startingValues.wear);
  const wearValue = page.locator('[data-control="wear"] .weight-value');
  const decreaseWear = page.getByRole("button", { name: "Decrease Wear & damage by 1 weight unit", exact: true });
  await decreaseWear.focus();
  await page.keyboard.press("Enter");
  assert.equal(await wearValue.textContent(), String(startingWear - 1));
  await page.getByRole("button", { name: "Increase Wear & damage by 1 weight unit", exact: true }).click();
  assert.equal(await wearValue.textContent(), String(startingWear));
  await decreaseWear.click();
  assert.equal(await wearValue.textContent(), String(startingWear - 1));
  await advancedSummary.focus();
  await page.keyboard.press("Enter");
  assert.equal(await advancedDetails.getAttribute("open"), null);
  assert.equal(await page.locator('[data-control="wear"]').isVisible(), false);
  await page.getByRole("button", { name: "Reset weights to their starting values" }).click();
  await openAdvancedControls(page);
  assert.equal(await wearValue.textContent(), String(startingWear), "Reset also restores values in the closed Advanced group");
  if (process.env.STUDIO_CONTROL_STRENGTH_ONLY === "1") {
    await page.getByRole("button", { name: "Increase Surface texture by 1 weight unit", exact: true }).click();
    await page.getByRole("button", { name: "Decrease Wear & damage by 1 weight unit", exact: true }).click();
    await advancedSummary.focus();
    await page.keyboard.press("Enter");
    await page.getByLabel("Edit instruction", { exact: true }).fill("Keep this saved draft while checking strength shortcuts.");
    await page.waitForFunction(async ({ revisionId, expectedWear }) => {
      const snapshot = await window.studio.invoke("snapshot", undefined);
      return snapshot.library.refinement_drafts.some((draft) => draft.revision_id === revisionId &&
        draft.targets.texture === 21 && draft.targets.wear === expectedWear &&
        draft.note === "Keep this saved draft while checking strength shortcuts.");
    }, { revisionId: original.id, expectedWear: startingWear - 1 });
    await app.close(); app = null;
    const reopened = await launch();
    await reopened.getByRole("button", { name: /The old abbey/ }).click();
    await reopened.waitForFunction(() => !document.querySelector(".viewer-empty"));
    await reopened.waitForFunction(() => document.querySelector("textarea")?.value ===
      "Keep this saved draft while checking strength shortcuts.");
    assert.equal(await reopened.locator(".advanced-control-group").getAttribute("open"), null);
    const valuesBeforeReopenCheck = await reopened.locator('.slider-control').evaluateAll((rows) =>
      Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent])));
    const draftTargetsBeforeShortcut = await reopened.evaluate(async (revisionId) => {
      const snapshot = await window.studio.invoke("snapshot", undefined);
      return snapshot.library.refinement_drafts.find((draft) => draft.revision_id === revisionId)?.targets;
    }, original.id);
    assert.ok(draftTargetsBeforeShortcut);
    assert.equal(draftTargetsBeforeShortcut.texture, 21);
    assert.equal(draftTargetsBeforeShortcut.wear, startingWear - 1);
    await openAdvancedControls(reopened);
    assert.equal(await reopened.locator('[data-control="wear"] .weight-value').textContent(), String(startingWear - 1));
    assert.equal(await reopened.locator('[data-control="texture"] .weight-value').textContent(), "21");
    const reopenedStrengthShortcuts = reopened.locator('[data-control="structure"] .weight-strength-shortcuts');
    await reopenedStrengthShortcuts.locator("summary").focus();
    await reopened.keyboard.press("Enter");
    assert.deepEqual(await reopened.locator('.slider-control').evaluateAll((rows) =>
      Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), valuesBeforeReopenCheck);
    const draftTargetsAfterShortcut = await reopened.evaluate(async (revisionId) => {
      const snapshot = await window.studio.invoke("snapshot", undefined);
      return snapshot.library.refinement_drafts.find((draft) => draft.revision_id === revisionId)?.targets;
    }, original.id);
    assert.deepEqual(draftTargetsAfterShortcut, draftTargetsBeforeShortcut);
    await reopenedStrengthShortcuts.locator("summary").click();
    assert.equal(errors.length, 0, errors.join("\n"));
    throw controlStrengthOnlyComplete;
  }
  await page.getByRole("button", { name: "Reorder Palette saturation", exact: true }).dragTo(
    page.locator('[data-control="regularity"]'), { targetPosition: { x: 90, y: 31 } });
  await page.waitForFunction(() => document.querySelector('[data-control-group="advanced"] .slider-control')?.dataset.control === "regularity");
  await page.getByRole("button", { name: "Reorder Palette saturation", exact: true }).focus();
  await page.keyboard.press("Alt+ArrowUp");
  assert.equal(await page.locator('[data-control-group="advanced"] .slider-control').first().getAttribute("data-control"), "saturation");
  await page.keyboard.press("Alt+ArrowDown");
  assert.equal(await page.locator('[data-control-group="advanced"] .slider-control').first().getAttribute("data-control"), "regularity");
  assert.deepEqual(await page.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), startingValues);
  const controls = await page.locator(".slider-control").evaluateAll((rows) => rows.map((row) => row.dataset.control));
  for (const key of controls) {
    await page.mouse.move(500, 150);
    await page.locator(`[data-control="${key}"]`).hover();
    await page.getByRole("tooltip").waitFor();
    assert.equal(await page.getByRole("tooltip").locator("figure").count(), 2);
    await page.getByRole("tooltip").locator("img").evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    if (isDirectionParameter(key) || key === "outline_hierarchy") {
      const samples = await page.getByRole("tooltip").locator("img").evaluateAll((images) => images.map((img) => ({
        src: img.src, width: img.naturalWidth, height: img.naturalHeight, left: getComputedStyle(img).left,
      })));
      assert.equal(samples.length, 2);
      assert.ok(samples.every((img) => img.src.includes(`${key}_comparison`) && img.height >= 512 &&
        (key === "wall_faces" ? 2 * img.width === 3 * img.height : img.width === 2 * img.height)));
      assert.equal(samples[0].left, "0px"); assert.ok(parseFloat(samples[1].left) < 0);
      const edge = await page.getByRole("tooltip").locator(".property-sample-image").first().evaluate((el) => el.getBoundingClientRect().width);
      assert.equal(edge, 297, "Art samples should be 50% larger than their former 198px size");
      const rect = await page.getByRole("tooltip").boundingBox();
      const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
      assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= viewport.width && rect.y + rect.height <= viewport.height);
      await saveScreenshot(page, `test-results/slider-sample-${key}.png`);
    }
    if (key === "warmth" || key === "svg_style" || key === "outline_hierarchy") await saveScreenshot(page, `test-results/slider-sample-${key}.png`);
  }
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("tooltip").count(), 0);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1080, 700));
  const compactSampleButton = page.getByRole("button", { name: "Lighting directionality samples", exact: true });
  await compactSampleButton.scrollIntoViewIfNeeded();
  // Resizing and scrolling dismiss previews; finish those events before opening one.
  await page.waitForTimeout(250);
  await compactSampleButton.click();
  await page.getByRole("tooltip").waitFor();
  const compactSample = await page.getByRole("tooltip").evaluate((tip) => ({
    fits: tip.scrollHeight <= tip.clientHeight,
    bounds: tip.getBoundingClientRect().toJSON(),
    viewport: { width: innerWidth, height: innerHeight },
    squares: [...tip.querySelectorAll(".property-sample-image")].every((sample) => Math.abs(sample.clientWidth - sample.clientHeight) < 1),
  }));
  assert.ok(compactSample.fits && compactSample.squares, "Short windows retain the whole explanation and both square samples");
  assert.ok(compactSample.bounds.x >= 0 && compactSample.bounds.y >= 0 && compactSample.bounds.right <= compactSample.viewport.width && compactSample.bounds.bottom <= compactSample.viewport.height);
  await saveScreenshot(page, "test-results/slider-sample-small.png");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1600, 1050));
  await page.getByRole("tooltip").waitFor({ state: "detached" });
  for (const { key, label } of SCENE_DIRECTION_PARAMETERS) {
    const value = page.locator(`[data-control="${key}"] .weight-value`);
    assert.equal(await value.textContent(), "Current / inherit");
    await page.getByRole("button", { name: `Increase ${label} by 1 weight unit`, exact: true }).click();
    assert.equal(await value.textContent(), "+1");
    await page.getByRole("button", { name: `Decrease ${label} by 1 weight unit`, exact: true }).click();
    assert.equal(await value.textContent(), "Current / inherit");
    await page.getByRole("button", { name: `Decrease ${label} by 1 weight unit`, exact: true }).click();
    assert.equal(await value.textContent(), "-1");
    await page.getByRole("button", { name: `Use Current / inherit for ${label}`, exact: true }).click();
    assert.equal(await value.textContent(), "Current / inherit");
    await page.getByRole("button", { name: `${label} samples`, exact: true }).focus();
    await page.getByRole("tooltip").getByRole("heading", { name: label, exact: true }).waitFor();
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: "Decrease Outline hierarchy by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "-1");
  await page.getByRole("button", { name: "Use Current / inherit for Outline hierarchy", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "Current / inherit");
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Increase Outline hierarchy by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "+2");
  await page.getByRole("button", { name: "Increase Gradient colors by 1 weight unit", exact: true }).focus();
  await page.getByRole("tooltip").waitFor();
  assert.equal(await page.getByRole("tooltip").getByRole("heading").textContent(), "Gradient colors");
  await page.keyboard.press("Escape");
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Increase SVG drawing style by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="svg_style"] .weight-value').textContent(), "38");
  await page.getByRole("button", { name: "Decrease SVG drawing style by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="svg_style"] .weight-value').textContent(), "37");
  await page.getByRole("button", { name: "Increase Gradient colors by 1 weight unit", exact: true }).click();
  await page.getByRole("button", { name: "Reset weights to their starting values" }).click();
  assert.equal(await page.locator('[data-control="svg_style"] .weight-value').textContent(), "35");
  assert.equal(await page.locator('[data-control="gradient_colors"] .weight-value').textContent(), "20");
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "Current / inherit");
  assert.equal(await page.locator(".slider-control").first().getAttribute("data-control"), "structure");
  await page.getByRole("button", { name: "References 1", exact: true }).click();
  assert.equal(await page.locator('.sliders-panel .weight-control').count(), 38);
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Increase SVG drawing style by 1 weight unit", exact: true }).click();
  await page.getByRole("button", { name: "Increase Gradient colors by 1 weight unit", exact: true }).focus();
  await page.keyboard.press("Enter");
  await saveScreenshot(page, "test-results/compact-sliders.png");
  console.log("UI: compact controls, native drag reorder, keyboard reorder and all hover samples verified");
  await page.getByRole("button", { name: "Increase Outline emphasis by 1 weight unit", exact: true }).click();
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Increase Outline hierarchy by 1 weight unit", exact: true }).click();
  for (const { label } of SCENE_DIRECTION_PARAMETERS)
    await page.getByRole("button", { name: `Increase ${label} by 1 weight unit`, exact: true }).click();
  await page.getByLabel("Form-shading light direction", { exact: true }).selectOption("4");
  await page
    .getByLabel("Edit instruction", { exact: true })
    .fill("Make the architectural contours clearer.");
  await page
    .getByRole("button", { name: "Generate refinement", exact: true })
    .click();
  await idle(page);
  assert.equal(await page.locator(".revision-card").count(), 2);
  const drawingJob = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(drawingJob.targets.svg_style, 38);
  assert.equal(drawingJob.targets.gradient_colors, 21);
  assert.equal(drawingJob.targets.outline_hierarchy, 2);
  assert.match(drawingJob.prompt, /SVG drawing style: make a slight increase relative to the Parent/);
  assert.match(drawingJob.prompt, /Gradient colors: make a slight increase relative to the Parent/);
  assert.match(drawingJob.prompt, /Outline hierarchy: make a slight increase relative to the Parent/);
  assert.doesNotMatch(drawingJob.prompt, /SVG drawing style:.*\b38\b|Gradient colors:.*\b21\b|Signed hierarchy offset: 2/);
  assert.equal(drawingJob.targets.lighting_direction, 4);
  assert.match(drawingJob.prompt_structure.user_content, /form-shading direction: from South-east/);
  for (const parameter of SCENE_DIRECTION_PARAMETERS) {
    const { key, label } = parameter;
    assert.equal(drawingJob.targets[key], 1);
    assert.ok(drawingJob.prompt_structure.user_content.includes(`${label}: make a slight increase relative to the Parent`));
    assert.ok(drawingJob.prompt_structure.user_content.includes(parameter.more));
    assert.doesNotMatch(drawingJob.prompt_structure.user_content, new RegExp(`${label}:.*\\b1\\b`));
    assert.ok(!drawingJob.prompt_structure.developer_policy.includes(`${label}: make a slight increase`));
  }
  assert.equal(await page.getByRole("button", { name: "Redraw with latest art rules", exact: true }).isDisabled(), true);
  await page.locator(".revision-card").first().click();
  assert.equal(await page.getByRole("button", { name: "Redraw with latest art rules", exact: true }).isDisabled(), true);
  await page.locator(".revision-card").last().click();
  console.log("UI: image refinement saved");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await page.getByText("PARENT", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Wipe", exact: true }).click();
  await page.getByRole("button", { name: "Single", exact: true }).click();
  await page
    .getByRole("button", { name: "Highlight region", exact: true })
    .click();
  const canvas = page.locator("canvas"),
    rect = await canvas.boundingBox(),
    cx = rect.x + rect.width * 0.5,
    cy = rect.y + rect.height * 0.5;
  await page.mouse.move(cx - 35, cy - 35);
  await page.mouse.down();
  await page.mouse.move(cx + 35, cy - 35, { steps: 8 });
  await page.mouse.move(cx + 35, cy + 35, { steps: 8 });
  await page.mouse.move(cx - 35, cy + 35, { steps: 8 });
  await page.mouse.up();
  await page
    .getByLabel("Your comment")
    .fill("Make these outlines clear, including matching objects elsewhere.");
  await page.getByRole("button", { name: "Review with Luna" }).click();
  await idle(page);
  console.log("UI: highlight reviewed");
  await page.getByRole("button", { name: "Highlights 1", exact: true }).click();
  await page.getByText("Included in the next drawing.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  const focusId = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.annotations.at(-1).id);
  await app.evaluate(() => { globalThis.disagreeCorrectionCheck = true; });
  await page.getByRole("button", { name: "Increase Outline emphasis by 1 weight unit", exact: true }).click();
  await page.getByLabel("Edit instruction", { exact: true }).fill("Keep the broad stone shapes.");
  await page.getByLabel("Correction focus", { exact: true }).selectOption(focusId);
  await page.getByRole("button", { name: "Generate focused refinement", exact: true }).click();
  await idle(page);
  const highlightJob = await page.evaluate(async () => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    return snapshot.library.jobs.find((job) => job.annotation_snapshots?.length && job.automatic_correction?.attempt === 0);
  });
  assert.equal(highlightJob.annotation_ids.length, 1);
  assert.equal(highlightJob.focus_annotation_id, focusId);
  assert.equal(highlightJob.correction_review.assessments.length, 2);
  assert.equal(highlightJob.references.filter((ref) => ref.role === "Target region guide").length, 1);
  assert.ok(highlightJob.prompt.includes("REQUIRED HIGHLIGHTED CORRECTIONS"));
  assert.equal(highlightJob.correction_review.status, "uncertain");
  assert.equal(highlightJob.correction_review.corrections[0].repair_instruction, "Strengthen the contours on the highlighted and matching objects.");
  const firstSequence = await page.evaluate(async () => {
    const jobs = (await window.studio.invoke("snapshot", undefined)).library.jobs;
    return jobs.filter((job) => job.automatic_correction?.root_job_id === jobs.find((job) => job.annotation_snapshots?.length).id);
  });
  assert.equal(firstSequence.length, 4);
  for (let index = 1; index < firstSequence.length; index++) {
    const previous = firstSequence[index - 1], current = firstSequence[index];
    assert.equal(current.parent_id, previous.result_revision_id);
    assert.equal(previous.automatic_correction.next_job_id, current.id);
    assert.equal(current.automatic_correction.attempt, index);
    assert.equal(current.automatic_correction.limit, 3);
    assert.equal(current.note, "Keep the broad stone shapes.");
    assert.deepEqual(current.targets, highlightJob.targets);
    assert.equal(current.focus_annotation_id, focusId);
    assert.ok(current.prompt.includes("Strengthen the contours on the highlighted and matching objects."));
    assert.ok(current.prompt.includes("uncertain suggestions are unconfirmed"));
  }
  assert.equal(firstSequence.at(-1).automatic_correction.stop_reason, "limit");
  assert.equal(await page.locator(".revision-card").count(), 6);
  assert.equal(await page.locator(".revision-card.selected img").getAttribute("alt"), "Version 6");
  await page.getByText("Automatic correction 3 of 3.", { exact: true }).waitFor();
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Generate from feedback", exact: true }).count(), 0);
  await page.getByText("Visual check could not confirm every correction", { exact: true }).waitFor();
  await page.getByText("Review 1 highlighted correction", { exact: true }).click();
  await page.getByText(/The requested contours remain unchanged in the result/).waitFor();
  await page.getByText("Whole image: unmet", { exact: true }).waitFor();
  await page.getByText("Close-up and whole image: satisfied", { exact: true }).waitFor();
  await page.getByText("Suggested next edit (unconfirmed):", { exact: true }).waitFor();
  await page.getByText("Your request: Make these outlines clear, including matching objects elsewhere.", { exact: true }).waitFor();
  await saveScreenshot(page, "test-results/disputed-corrections.png");
  console.log("UI: uncertain feedback automatically generated three sequential correction images");
  await page.getByRole("button", { name: "Highlights 1", exact: true }).click();
  await page.getByText(/Carried from an earlier version on this branch/).waitFor();
  await page.getByRole("button", { name: "Exclude from next drawing", exact: true }).click();
  await page.getByText(/Excluded from the next drawing/).waitFor();
  await page.getByRole("button", { name: "Include in next drawing" }).click();
  await app.evaluate(() => { globalThis.failCorrectionCheck = true; });
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const inheritedJob = await page.evaluate(async () =>
    (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.deepEqual(inheritedJob.annotation_ids, highlightJob.annotation_ids);
  assert.equal(inheritedJob.annotation_snapshots[0].revision_id, highlightJob.parent_id);
  assert.ok(inheritedJob.prompt.includes("Strengthen the contours on the highlighted and matching objects."));
  assert.equal(inheritedJob.correction_review.status, "failed");
  const countBeforeCheck = await page.locator(".revision-card").count();
  await page.getByText("Highlighted correction check could not finish", { exact: true }).waitFor();
  await app.evaluate(() => { globalThis.failCorrectionCheck = false; globalThis.disagreeCorrectionCheck = false; });
  await page.getByRole("button", { name: "Retry correction check", exact: true }).click();
  await idle(page);
  await page.getByText("Visual check: highlighted corrections still need changes", { exact: true }).waitFor();
  assert.equal(await page.locator(".revision-card").count(), countBeforeCheck + 3);
  const followup = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(followup.automatic_correction.root_job_id, inheritedJob.id);
  assert.equal(followup.automatic_correction.attempt, 3);
  assert.equal(followup.automatic_correction.stop_reason, "limit");
  assert.equal(followup.note, inheritedJob.note);
  assert.deepEqual(followup.targets, inheritedJob.targets);
  assert.equal(followup.focus_annotation_id, "");
  assert.deepEqual(followup.annotation_ids, inheritedJob.annotation_ids);
  assert.equal(followup.correction_review.status, "needs_changes");
  assert.equal(followup.correction_review.assessments.length, 2);
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.locator(".revision-card.selected img").getAttribute("alt"), `Version ${countBeforeCheck + 3}`);
  await saveScreenshot(page, "test-results/automatic-corrections.png");
  console.log("UI: missed edits automatically generated three follow-ups after the check recovered");
  await page.getByText(/The last check found a missed correction/).waitFor();
  await app.evaluate(() => { globalThis.stallCorrectionCheck = true; });
  const beforeStalled = await page.locator(".revision-card").count();
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const stalled = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(stalled.generation_strategy, "redraw");
  assert.equal(stalled.automatic_correction.stop_reason, "stalled");
  assert.equal(stalled.automatic_correction.next_job_id, undefined);
  assert.equal(stalled.correction_review.crops.length, 1);
  assert.equal(stalled.correction_review.crops[0].inherited_locator, true);
  assert.equal(await page.locator(".revision-card").count(), beforeStalled + 1);
  await page.getByText(/Automatic corrections stopped: both visual checks/).waitFor();
  await saveScreenshot(page, "test-results/stalled-corrections.png");
  await app.evaluate(() => { globalThis.stallCorrectionCheck = false; });
  console.log("UI: confirmed misses use fresh generation and stop when the redraw makes no progress");
  await page.evaluate(async () => {
    const annotation = (await window.studio.invoke("snapshot", undefined)).library.annotations[0];
    await window.studio.invoke("analyzeAnnotation", { id: annotation.id,
      answer: "Show visible masonry faces on BOTH sides of the north–south walls, with a narrow top cap." });
  });
  await idle(page);
  await page.getByText("Wall target: both side faces visible", { exact: true }).click();
  await page.waitForFunction(() => [...document.images].some((img) => img.alt.startsWith("Wall construction target") && img.naturalWidth === 768));
  await app.evaluate(() => { globalThis.stallCorrectionCheck = true; globalThis.verifyWallTarget = true; });
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const wallJob = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(wallJob.generation_strategy, "redraw");
  assert.equal(wallJob.automatic_correction.stop_reason, "stalled");
  assert.equal(wallJob.references.filter((ref) => ref.generation_use === false).length, 2);
  assert.equal(wallJob.correction_review.corrections[0].features.find((feature) => feature.name === "right_lateral_face").status, "unmet");
  await page.getByText("Review 1 highlighted correction", { exact: true }).click();
  await page.getByText("right lateral face: unmet", { exact: true }).waitFor();
  await saveScreenshot(page, "test-results/wall-target.png");
  await app.evaluate(() => { globalThis.stallCorrectionCheck = false; globalThis.verifyWallTarget = false; });
  console.log("UI: both-sided wall target is visible, frozen, sent and checked plane by plane");
  await app.evaluate(() => { globalThis.stallCorrectionCheck = true; globalThis.verifyWallTarget = true; });
  await page.getByText(/The redraw left the wall geometry unchanged/).waitFor();
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const maskedJob = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(maskedJob.generation_strategy, "masked_edit");
  assert.equal(maskedJob.repaint_plan.status, "completed");
  assert.equal(maskedJob.repaint_plan.regions.length, 1);
  await page.getByText("View targeted walls (1)", { exact: true }).click();
  await saveScreenshot(page, "test-results/wall-repaint.png");
  await app.evaluate(() => { globalThis.stallCorrectionCheck = false; globalThis.verifyWallTarget = false; });
  console.log("UI: stalled wall redraws use a frozen, visible alpha repaint mask");
  await page.evaluate(async () => {
    const annotation = (await window.studio.invoke("snapshot", undefined)).library.annotations[0];
    await window.studio.invoke("analyzeAnnotation", { id: annotation.id,
      answer: "Apply visible opposite wall faces to all wall orientations, including horizontal runs and corners." });
  });
  await idle(page);
  await page.getByText("Wall target: both side faces visible", { exact: true }).click();
  await page.waitForFunction(() => [...document.images].some((img) => img.alt.startsWith("Wall construction target") && img.src.includes("cardinal-wall-faces") && img.naturalWidth === 768));
  await saveScreenshot(page, "test-results/cardinal-wall-target.png");
  await app.evaluate(() => { globalThis.stallCorrectionCheck = true; globalThis.verifyWallTarget = true; });
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const cardinalJob = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  const cardinalReference = cardinalJob.references.find((ref) => ref.wall_targets);
  assert.ok(cardinalReference);
  assert.equal(cardinalReference.wall_targets[0].required_features.length, 8);
  assert.match(cardinalJob.prompt, /EAST-WEST runs require separate NORTH and SOUTH/);
  assert.equal(cardinalJob.correction_review.corrections[0].features.length, 8);
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const cardinalMask = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(cardinalMask.generation_strategy, "masked_edit");
  assert.match(cardinalMask.repaint_plan.prompt, /north–south and\/or east–west/);
  assert.match(cardinalMask.repaint_plan.prompt, /Split regions at door openings/);
  await app.evaluate(() => { globalThis.stallCorrectionCheck = false; globalThis.verifyWallTarget = false; });
  console.log("UI: cardinal wall targets, eight independent features and orientation-aware repaint verified");
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  await page.getByRole("button", { name: "Keep version", exact: true }).click();
  await page.getByRole("button", { name: "Score 8", exact: true }).click();
  await page.getByRole("button", { name: "Keep version", exact: true }).last().click();
  await idle(page);
  await page.getByRole("button", { name: "Learn from scores", exact: true }).click();
  await idle(page);
  await page.getByRole("button", { name: "Export PNG", exact: true }).click();
  await page.waitForFunction(() =>
    document.body.textContent.includes("Exported PNG, provenance, and prompt."),
  );
  assert.ok(fs.existsSync(exports));
  assert.ok(fs.existsSync(exports + ".json"));
  await saveScreenshot(page, "test-results/workspace.png");
  await page.getByRole("button", { name: "Back to library" }).click();
  await saveScreenshot(page, "test-results/gallery.png");
  await page
    .getByRole("button", { name: "Practice drawing style", exact: true })
    .first()
    .click();
  await idle(page);
  assert.equal(await page.getByRole("button", { name: "Redraw with latest art rules", exact: true }).count(), 0);
  await page.getByRole("button", { name: "Score 6", exact: true }).click();
  await page.getByLabel("Optional note").fill("Keep surface texture quiet.");
  await page.getByRole("button", { name: "Generate next version" }).click();
  await idle(page);
  await page.getByRole("button", { name: "Score 9", exact: true }).click();
  await page
    .getByRole("button", { name: "Finish practice", exact: true })
    .click();
  await idle(page);
  await page.getByRole("heading", { name: "A style lesson, saved." }).waitFor();
  await page
    .getByRole("button", { name: "Learn from reference", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Paste image", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Study this reference" }).click();
  await idle(page);
  await page
    .getByRole("button", { name: "Keep selective outlines.", exact: true })
    .click();
  await idle(page);
  await page.getByRole("button", { name: "Show an example" }).click();
  await idle(page);
  await page.locator(".example-image").waitFor();
  await page.getByRole("button", { name: "Review and save to guide" }).click();
  await page
    .getByRole("button", { name: "Save new guide version", exact: true })
    .click();
  await saveScreenshot(page, "test-results/reference-learning.png");
  await page.getByRole("button", { name: "Art guide", exact: true }).click();
  await page.getByLabel("Art guide text").waitFor();
  const guideText = await page.getByLabel("Art guide text").inputValue();
  await page.getByLabel("Art guide text").fill(guideText + "\n\n- Use simple, readable abbey masonry planes.\n");
  await page.getByRole("button", { name: "Save new version", exact: true }).click();
  await page.getByText("Saved a new art guide version.", { exact: true }).waitFor();
  await page.getByRole("button", { name: /Scene library/ }).click();
  await page.getByRole("button", { name: /The old abbey/ }).click();
  const redrawButton = page.getByRole("button", { name: "Redraw with latest art rules", exact: true });
  assert.equal(await redrawButton.isEnabled(), true);
  await page.getByRole("button", { name: "Increase Surface texture by 1 weight unit", exact: true }).click();
  await page.getByLabel("Edit instruction", { exact: true }).fill("A pending edit kept for this version only.");
  const beforeRedraw = await page.evaluate(async () => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    const scene = snapshot.library.scenes.find((scene) => scene.title === "The old abbey");
    return { sceneId: scene.id, acceptedId: scene.accepted_revision_id, weights: snapshot.settings.weights,
      revisionCount: snapshot.library.revisions.length, globalGuideId: snapshot.library.guides.filter((guide) => guide.scope === "global" && guide.status === "applied").at(-1).id };
  });
  await redrawButton.click();
  await idle(page);
  const redrawn = await page.evaluate(async () => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    return { job: snapshot.library.jobs.at(-1), revision: snapshot.library.revisions.at(-1),
      scene: snapshot.library.scenes.find((scene) => scene.title === "The old abbey"),
      drafts: snapshot.library.refinement_drafts, weights: snapshot.settings.weights,
      revisionCount: snapshot.library.revisions.length };
  });
  assert.equal(redrawn.revisionCount, beforeRedraw.revisionCount + 1);
  assert.equal(redrawn.job.parent_id, "");
  assert.equal(redrawn.job.note, "");
  assert.deepEqual(redrawn.job.targets, DEFAULT_WEIGHTS);
  assert.notDeepEqual(redrawn.weights, DEFAULT_WEIGHTS);
  assert.deepEqual(redrawn.job.annotation_snapshots, []);
  assert.ok(redrawn.job.guide_ids.includes(beforeRedraw.globalGuideId));
  assert.match(redrawn.job.prompt, /Use simple, readable abbey masonry planes/);
  assert.doesNotMatch(redrawn.job.prompt, /pending edit kept for this version|REQUIRED HIGHLIGHTED CORRECTIONS|PARENT IMAGE/);
  assert.equal(redrawn.scene.accepted_revision_id, beforeRedraw.acceptedId);
  assert.ok(redrawn.drafts.some((draft) => draft.note === "A pending edit kept for this version only."));
  assert.equal(redrawn.revision.id, redrawn.job.result_revision_id);
  assert.equal(await redrawButton.isDisabled(), true);
  assert.equal(await page.locator(".revision-card.selected img").getAttribute("alt"), `Version ${await page.locator(".revision-card").count()}`);
  await redrawButton.scrollIntoViewIfNeeded();
  await saveScreenshot(page, "test-results/latest-art-rules.png");
  await page.locator(".revision-card").first().click();
  assert.equal(await redrawButton.isDisabled(), true);
  console.log("UI: latest-art-rule redraw follows global updates, saves a fresh version and preserves refinement drafts");
  await page.getByRole("button", { name: "Usage", exact: true }).click();
  await page.getByRole("heading", { name: "Studio usage." }).waitFor();
  const snapshot = await page.evaluate(() =>
    window.studio.invoke("snapshot", undefined),
  );
  assert.equal(snapshot.library.scenes.length, 2);
  assert.ok(snapshot.library.style_sessions[0].status.startsWith("completed"));
  assert.equal(snapshot.library.learn_sessions[0].status, "complete");
  assert.equal(
    snapshot.library.revisions.find((x) => x.id === original.id).sha256,
    original.hash,
  );
  assert.equal(snapshot.library.annotations.length, 1);
  assert.equal(snapshot.settings.rememberKey, false);
  assert.equal(fs.existsSync(path.join(data, "api-key.encrypted")), false);
  const checkLayout = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    window: innerWidth,
  }));
  assert.ok(checkLayout.document <= checkLayout.window);
  const originalManifest = fs.readFileSync(
    path.join(snapshot.settings.libraryPath, "library.json"),
    "utf8",
  );
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [folder],
    });
  }, snapshot.settings.libraryPath);
  await page.evaluate(() => window.studio.invoke("importGodot", undefined));
  const copied = await page.evaluate(() =>
    window.studio.invoke("snapshot", undefined),
  );
  assert.notEqual(copied.settings.libraryPath, snapshot.settings.libraryPath);
  assert.ok(
    copied.library.revisions.every((x) =>
      x.image_path.startsWith(copied.settings.libraryPath),
    ),
  );
  assert.equal(
    fs.readFileSync(
      path.join(snapshot.settings.libraryPath, "library.json"),
      "utf8",
    ),
    originalManifest,
  );
  await page.getByRole("button", { name: /The old abbey/ }).click();
  await page.waitForFunction(() => !document.querySelector(".viewer-empty"));
  const inheritHierarchy = page.getByRole("button", { name: "Use Current / inherit for Outline hierarchy", exact: true });
  if (await inheritHierarchy.count()) await inheritHierarchy.click();
  await page.getByRole("button", { name: "Decrease Outline hierarchy by 1 weight unit", exact: true }).click();
  for (const { label } of SCENE_DIRECTION_PARAMETERS) {
    const inherit = page.getByRole("button", { name: `Use Current / inherit for ${label}`, exact: true });
    if (await inherit.count()) await inherit.click();
    await page.getByRole("button", { name: `Decrease ${label} by 1 weight unit`, exact: true }).click();
  }
  await page.getByLabel("Form-shading light direction", { exact: true }).selectOption("4");
  await page
    .getByLabel("Edit instruction", { exact: true })
    .fill("A draft saved immediately before closing.");
  await app.close();
  app = null;
  const reopened = await launch();
  const saved = await reopened.evaluate(() =>
    window.studio.invoke("snapshot", undefined),
  );
  assert.equal(saved.library.revisions.length, snapshot.library.revisions.length);
  assert.equal(saved.settings.hasKey, false);
  assert.equal(saved.library.learn_sessions[0].status, "complete");
  await reopened.getByRole("button", { name: /The old abbey/ }).click();
  await reopened.waitForFunction(
    () => !document.querySelector(".viewer-empty"),
  );
  await reopened.waitForFunction(
    () =>
      document.querySelector("textarea")?.value ===
      "A draft saved immediately before closing.",
  );
  await openAdvancedControls(reopened);
  const savedDraftValuesBeforeShortcuts = await reopened.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.refinement_drafts);
  const reopenedValuesBeforeShortcuts = await reopened.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent])));
  const reopenedShortcuts = reopened.locator('[data-control="structure"] .weight-strength-shortcuts');
  await reopenedShortcuts.locator("summary").focus();
  await reopened.keyboard.press("Enter");
  assert.deepEqual(await reopened.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), reopenedValuesBeforeShortcuts);
  assert.deepEqual(await reopened.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.refinement_drafts), savedDraftValuesBeforeShortcuts);
  await reopenedShortcuts.locator("summary").click();
  assert.equal(await reopened.locator(".slider-control").first().getAttribute("data-control"), "structure");
  assert.equal(await reopened.locator('.sliders-panel .weight-control').count(), 38);
  assert.equal(await reopened.getByLabel("Form-shading light direction", { exact: true }).inputValue(), "4");
  assert.equal(await reopened.getByLabel("Preview sampling", { exact: true }).inputValue(), "pixels");
  assert.deepEqual(await reopened.evaluate((id) => JSON.parse(localStorage.getItem(`stronghold.preview-grid.${id}`)), original.id), { cell: 48, x: 7, y: -9 });
  for (const { key } of SCENE_DIRECTION_PARAMETERS) {
    assert.equal(await reopened.locator(`[data-control="${key}"] .weight-value`).textContent(), "-1");
    assert.equal(saved.settings.weights[key], -1);
  }
  assert.equal(await reopened.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "-1");
  assert.equal(saved.settings.weights.outline_hierarchy, -1);
  assert.equal(await reopened.getByRole("button", { name: "Redraw with latest art rules", exact: true }).isDisabled(), true);
  const electronWindow = await app.browserWindow(reopened);
  await electronWindow.evaluate((window) => window.setSize(1080, 760));
  await reopened.waitForFunction(() => window.innerWidth <= 1080);
  const smallLayout = await reopened.evaluate(() => {
    const bounds = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
    return { versions: bounds(".version-history-panel"), controls: bounds(".sliders-panel"),
      refinement: bounds(".refinement-panel"), width: window.innerWidth };
  });
  assert.ok(smallLayout.controls.x >= smallLayout.versions.right - 1);
  assert.ok(smallLayout.controls.right <= smallLayout.width);
  assert.ok(smallLayout.refinement.y >= smallLayout.controls.bottom - 1);
  const generateButton = reopened.getByRole("button", { name: "Generate refinement", exact: true });
  await generateButton.scrollIntoViewIfNeeded();
  const buttonVisible = await generateButton.evaluate((button) => {
    const rect = button.getBoundingClientRect(), panel = button.closest(".refinement-panel").getBoundingClientRect();
    return rect.top >= panel.top && rect.bottom <= panel.bottom;
  });
  assert.ok(buttonVisible, "Generation remains reachable in the smallest window");
  await reopened.locator(".refinement-panel").evaluate((panel) => { panel.scrollTop = 0; });
  await saveScreenshot(reopened, "test-results/workspace-small.png");
  assert.equal(errors.length, 0, errors.join("\n"));
  fs.writeFileSync(
    "test-results/ui-summary.json",
    JSON.stringify(
      {
        passed: true,
        scenes: saved.library.scenes.length,
        revisions: saved.library.revisions.length,
        checks: [
          "Scene creation",
          "Isolated test windows stay out of sight",
          "Native PNG import",
          "Canvas image rendering",
          "38 controls beside Versions; all weights change by one unbounded unit per click",
          "Native drag-and-drop reorder, keyboard reorder and remembered order after restart",
          "All 38 less/more hover samples, keyboard focus and Escape dismissal",
          "Seventeen optional parameters and outline hierarchy: painted Less/More art samples at 150% size, signed steps, resets, frozen scoped authority and restart persistence",
          "Coherent directional shading with a saved compass direction",
          "Preview-only sampling and per-drawing manual grid calibration persist without changing PNGs",
          "Horizontal and mixed wall construction targets, orientation-specific features and targeted masks",
          "Optional scene outline hierarchy: inherit default, signed fixed steps, one-click inherit, frozen prompt and restart persistence",
          "Three-click arithmetic, negative weights, keyboard activation and reset without changing order",
          "SVG drawing style and Gradient colors saved and included in generation prompts",
          "Mocked image refinement",
          "Latest-art-rule redraw enables for new or outdated scenes and ignores unverified imports",
          "Fresh redraw uses base weights and preserves kept artwork, refinement drafts and saved controls",
          "Current-rule detection spans all branches and persists after restart",
          "Comparison and wipe",
          "Polygon highlight and review",
          "Automatic highlight inclusion and inheritance",
          "Exclude and reinclude highlight",
          "Visual correction check flags missed edits",
          "Failed checks stop automatic generation; recovered checks use frozen evidence",
          "Unmet and uncertain feedback automatically generate up to three sequential images",
          "Confirmed misses switch from editing to fresh generation",
          "Inherited highlights keep current clean detail crops",
          "Confirmed lack of progress stops automatic generation after redraw",
          "Both-sided wall construction example and independent plane checklists",
          "Stalled wall geometry uses localized repaint masks with saved usage",
          "Keep and style learning",
          "Export with provenance",
          "Two-iteration practice",
          "Clipboard reference discussion",
          "Visual example",
          "Explicit reference guide save",
          "Usage display",
          "Legacy library copy and path remapping",
          "Source library preservation",
          "Draft flush immediately before close",
          "Persistence after restart",
          "Session-only credential clearing",
          "1080px layout",
        ],
        errors,
      },
      null,
      2,
    ),
  );
  console.log(
    "Electron UI checks passed. Screenshots saved in desktop/test-results.",
  );
} catch (error) {
  if (error === controlStrengthOnlyComplete) {
    console.log("UI: coarse and fine adjustments, inherited reset, negative targets, parent-relative bands, and reopened draft preservation passed.");
  } else {
  console.error("UI check failed:", error.message, errors);
  if (app) {
    await app
      .evaluate(() => {
        globalThis.__testClosing = true;
      })
      .catch(() => {});
    const pages = app.windows();
    if (pages[0])
      await saveScreenshot(pages[0], "test-results/failure.png").catch(() => {});
  }
  throw error;
  }
} finally {
  if (app) await app.close();
  fs.rmSync(data, {
    recursive: true,
    force: true,
    maxRetries: 4,
    retryDelay: 250,
  });
}
