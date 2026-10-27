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
  await page.locator(".sliders-panel .slider-control").first().waitFor();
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
        globalThis.mockRequestCount = (globalThis.mockRequestCount || 0) + 1;
        const body = JSON.parse(options.body),
          text = JSON.stringify(body.input);
        const requestTexts = body.input.flatMap((message) => message.content || [])
          .filter((item) => item.type === "input_text").map((item) => item.text || "");
        const scorePrompt = requestTexts.find((prompt) => prompt.startsWith("SCORE LEARNING DELTA REVIEW\n"));
        const preferencePrompt = requestTexts.find((prompt) => prompt.startsWith("REVIEW REUSABLE GUIDE PREFERENCE"));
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
        if (!scorePrompt && text.includes("Interpret the user"))
          value = {
            status: "ready",
            instruction:
              "Strengthen weak outlines on all clearly matching objects across the image.",
            global_rule: "Maintain clear outer contours.",
            slider_targets: { outlines: 66 },
            reasoning: "The recurring contours are weak.",
          };
        if (scorePrompt) {
          const prompt = scorePrompt;
          const request = JSON.parse(prompt.split("REQUEST IDENTITY AND REVISION CHAIN\n")[1].split("\n\nEXPLICIT GUIDE CONTEXT")[0]);
          value = {
            contract_version: request.contract_version,
            base_catalog_id: request.base_catalog_id,
            selected_revision_id: request.selected_revision_id,
            summary: "Preserve the clearer contours.",
            operations: [{ kind: "add", text: "Use selective dark contours and quiet surface texture.",
              applies_to: "Scene contours and material surfaces",
              evidence: [{ revision_id: request.selected_revision_id,
                visual_observation: "The final scored image shows clearer outer contours and quieter surfaces." }] }],
          };
        }
        if (!scorePrompt && text.includes("CHECK HIGHLIGHTED CORRECTIONS")) {
          if (globalThis.failCorrectionCheck) throw Error("Mock correction check unavailable");
          const prompt = body.input.flatMap((message) => message.content || [])
            .find((item) => item.type === "input_text" && item.text?.includes("CHECK HIGHLIGHTED CORRECTIONS")).text;
          const requests = prompt.split("FROZEN USER CORRECTIONS\n")[1].split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
          const targets = prompt.includes("\nREQUIRED VISUAL FEATURES\n") ? JSON.parse(prompt.split("\nREQUIRED VISUAL FEATURES\n")[1].split("\n")[0]) : [];
          value = { corrections: requests.map((request) => request.annotation_id.startsWith("control-") ? {
            annotation_id: request.annotation_id, status: "satisfied", evidence: "The selected control treatment is visible.", repair_instruction: "", visible_change: "changed", remaining_regions: [],
            progress: { version: 1, outcome: globalThis.stallCorrectionCheck ? "unchanged" : "improved", evidence: "The requested appearance is compared with the saved Parent." },
            ...(targets.some((target) => target.annotation_id === request.annotation_id) ? {
              features: targets.find((target) => target.annotation_id === request.annotation_id).required_features.map((name) => ({ name, status: "satisfied", evidence: "The requested construction plane is visible." })),
            } : {}),
          } : ({
            annotation_id: request.annotation_id,
            status: globalThis.focusedRepairSatisfies || globalThis.disagreeCorrectionCheck && prompt.includes("INDEPENDENT DETAIL CHECK") ? "satisfied" : "unmet",
            evidence: globalThis.focusedRepairSatisfies || globalThis.disagreeCorrectionCheck && prompt.includes("INDEPENDENT DETAIL CHECK")
              ? "The highlighted object has clearer contours." : "The requested contours remain unchanged in the result.",
            repair_instruction: globalThis.focusedRepairSatisfies || globalThis.disagreeCorrectionCheck && prompt.includes("INDEPENDENT DETAIL CHECK")
              ? "" : "Strengthen the contours on the highlighted and matching objects.",
            remaining_regions: globalThis.focusedRepairSatisfies || globalThis.disagreeCorrectionCheck && prompt.includes("INDEPENDENT DETAIL CHECK") ? [] : [{ x: .1, y: .1, width: .2, height: .2 }],
            progress: { version: 1, outcome: globalThis.stallCorrectionCheck ? "unchanged" : "improved", evidence: "The requested contour is compared with the saved Parent." },
            ...(globalThis.stallCorrectionCheck ? { visible_change: "unchanged" } : globalThis.limitCorrectionCheck ? { visible_change: "changed" } : {}),
            ...(targets.some((target) => target.annotation_id === request.annotation_id) ? {
              features: targets.find((target) => target.annotation_id === request.annotation_id).required_features.map((name) => ({ name,
                status: name === "right_lateral_face" ? "unmet" : "satisfied", evidence: name === "right_lateral_face" ? "The right wall face is still absent." : "This plane is visible." })),
            } : {}),
          })) };
        }
        if (!scorePrompt && text.includes("LOCATE WALLS FOR TARGETED REPAINT")) {
          const annotations = JSON.parse(body.input[0].content[0].text.split("\nWALL CORRECTIONS\n")[1]);
          value = { regions: [{ annotation_ids: annotations.map((annotation) => annotation.id), rect: { x: 100, y: 100, width: 30, height: 200 } }] };
        }
        if (preferencePrompt) {
          const request = JSON.parse(preferencePrompt.split("FROZEN REQUEST\n")[1]);
          const explicitUserRequest = request.source_evidence?.explicit_user_request === true;
          globalThis.preferenceReviewRequests ||= [];
          globalThis.preferenceReviewRequests.push({
            explicitUserRequest,
            prompt: preferencePrompt,
            hasImage: body.input.flatMap((message) => message.content || []).some((item) => item.type === "input_image"),
          });
          value = { contract_version: request.contract_version, catalog_id: request.catalog_id, module: request.module,
            decision: explicitUserRequest || !globalThis.localPreference ? "add" : "local",
            reason: explicitUserRequest ? "The user explicitly asked to carry this instruction into future scenes."
              : globalThis.localPreference ? "This one scene does not establish a reusable preference."
              : "This feedback supports a reusable contour preference.", citation_id: "",
            applies_to: "Scene contours and material surfaces", replacement_quote: "" };
        }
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
        if (body.tools?.some((x) => x.type === "image_generation")) {
          globalThis.mockImageRequestCount = (globalThis.mockImageRequestCount || 0) + 1;
          output.push({
            type: "image_generation_call",
            result: bytes.toString("base64"),
            usage: { input_tokens: 100, output_tokens: 200 },
          });
        }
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
  let page = await launch();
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
  await page.locator(".revision-card").first().waitFor();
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
  assert.equal(await page.locator('.advanced-control-group').count(), 0);
  assert.equal(await page.locator('[data-control="wear"]').isVisible(), true);
  assert.equal(await page.locator('.sliders-panel .weight-control').count(), 38);
  assert.deepEqual(await page.locator('.wall-controls-section .slider-control').evaluateAll((rows) =>
    rows.map((row) => row.dataset.control)), ["wall_height", "wall_faces"]);
  assert.deepEqual(await page.locator('.sliders-panel .slider-control').evaluateAll((rows) =>
    rows.slice(-2).map((row) => row.dataset.control)), ["wall_height", "wall_faces"],
    "All wall parameters stay together at the bottom of Art Direction");
  assert.equal(await page.locator('.refinement-panel .wall-mode-picker').count(), 0);
  assert.equal(await page.locator('.wall-controls-section input[type="radio"]').count(), 4,
    "Wall proportions are discoverable before a wall edit is made");
  assert.equal(await page.getByRole("radio", { name: "Thin faces", exact: true }).isDisabled(), true);
  const requestsBeforeWallUi = await app.evaluate(() => globalThis.mockRequestCount || 0);
  await page.getByRole("button", { name: "Increase Wall apparent height by 1 weight unit", exact: true }).click();
  assert.equal(await page.getByRole("radio", { name: "Thin faces", exact: true }).isEnabled(), true);
  await page.getByRole("radio", { name: "Equal planes", exact: true }).check();
  await page.getByRole("button", { name: /^References \d+$/ }).click();
  assert.equal(await page.getByRole("radio", { name: "Equal planes", exact: true }).isChecked(), true,
    "Wall parameters and the selection remain available across refinement tabs");
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  await page.getByRole("radio", { name: "Existing wall behavior", exact: true }).check();
  await page.getByRole("button", { name: "Use Current / inherit for Wall apparent height", exact: true }).click();
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount || 0), requestsBeforeWallUi,
    "Reorganizing or previewing wall controls never calls the provider");
  await page.getByRole("button", { name: "Reorder Wall apparent height", exact: true }).focus();
  await page.keyboard.press("Alt+ArrowUp");
  assert.deepEqual(await page.locator('.wall-controls-section .slider-control').evaluateAll((rows) =>
    rows.map((row) => row.dataset.control)), ["wall_height", "wall_faces"],
    "Keyboard reordering cannot move walls into the general controls");
  await page.keyboard.press("Escape");
  await page.locator('.sliders-panel').evaluate((panel) => { panel.scrollTop = 0; });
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
  const parentStructure = await page.evaluate(async (revisionId) => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    return snapshot.library.revisions.find((revision) => revision.id === revisionId).targets.structure;
  }, original.id);
  assert.equal(await page.locator('.weight-strength-shortcuts').count(), 0);
  const structureValue = page.locator('[data-control="structure"] .weight-value');
  assert.equal(await structureValue.textContent(), String(parentStructure));
  await page.getByRole("button", { name: "Increase Structural detail by 1 weight unit", exact: true }).focus();
  await page.keyboard.press("Enter");
  assert.equal(await structureValue.textContent(), String(parentStructure + 1));
  await page.getByRole("button", { name: "Decrease Structural detail by 1 weight unit", exact: true }).click();
  assert.equal(await structureValue.textContent(), String(parentStructure));
  await page.getByRole("button", { name: "Decrease Outline hierarchy by 1 weight unit", exact: true }).click();
  await page.getByRole("button", { name: "Decrease Outline hierarchy by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "-2");
  await page.getByRole("button", { name: "Increase Outline hierarchy by 1 weight unit", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "-1");
  await page.getByRole("button", { name: "Use Current / inherit for Outline hierarchy", exact: true }).click();
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "Current / inherit");
  assert.equal(await page.getByRole("button", { name: "Reset weights to their starting values" }).count(), 0);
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
  await page.getByRole("button", { name: "Increase Wear & damage by 1 weight unit", exact: true }).click();
  await openAdvancedControls(page);
  assert.equal(await wearValue.textContent(), String(startingWear), "Individual adjustments restore the starting value");
  if (process.env.STUDIO_CONTROL_STRENGTH_ONLY === "1") {
    await page.getByRole("button", { name: "Increase Surface texture by 1 weight unit", exact: true }).click();
    await page.getByRole("button", { name: "Decrease Wear & damage by 1 weight unit", exact: true }).click();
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
    assert.equal(await reopened.locator(".advanced-control-group").count(), 0);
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
    assert.deepEqual(await reopened.locator('.slider-control').evaluateAll((rows) =>
      Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), valuesBeforeReopenCheck);
    const draftTargetsAfterShortcut = await reopened.evaluate(async (revisionId) => {
      const snapshot = await window.studio.invoke("snapshot", undefined);
      return snapshot.library.refinement_drafts.find((draft) => draft.revision_id === revisionId)?.targets;
    }, original.id);
    assert.deepEqual(draftTargetsAfterShortcut, draftTargetsBeforeShortcut);
    assert.equal(errors.length, 0, errors.join("\n"));
    throw controlStrengthOnlyComplete;
  }
  const reorderTarget = page.locator('[data-control="regularity"]');
  const reorderBounds = await reorderTarget.boundingBox();
  assert.ok(reorderBounds);
  await page.getByRole("button", { name: "Reorder Palette saturation", exact: true }).dragTo(
    reorderTarget, { targetPosition: { x: 90, y: reorderBounds.height - 3 } });
  await page.waitForFunction(() => {
    const order = [...document.querySelectorAll('.sliders-panel .slider-control')].map(row => row.dataset.control);
    return order.indexOf('saturation') > order.indexOf('regularity');
  });
  await page.getByRole("button", { name: "Reorder Palette saturation", exact: true }).focus();
  await page.keyboard.press("Alt+ArrowUp");
  assert.equal(await page.locator('[data-control="saturation"]').evaluate(row => row.nextElementSibling?.dataset.control), "regularity");
  await page.keyboard.press("Alt+ArrowDown");
  assert.equal(await page.locator('[data-control="regularity"]').evaluate(row => row.nextElementSibling?.dataset.control), "saturation");
  assert.deepEqual(await page.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), startingValues);
  const controls = await page.locator(".slider-control").evaluateAll((rows) => rows.map((row) => row.dataset.control));
  for (const key of controls) {
    await page.mouse.move(500, 150);
    await page.locator(`[data-control="${key}"]`).hover();
    await page.getByRole("tooltip").waitFor();
    assert.equal(await page.getByRole("tooltip").locator("figure").count(), 2);
    await page.getByRole("tooltip").locator("img").evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
    if (key === "ornament") {
      assert.match(await page.getByRole("tooltip").textContent(), /Base: plain functional doors, chests, furniture/);
      assert.match(await page.getByRole("tooltip").textContent(), /working fittings remain/);
      await saveScreenshot(page, "test-results/slider-sample-ornament.png");
    }
    if (isDirectionParameter(key)) {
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
  await page.locator('.wall-controls-section').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('.wall-mode-picker').evaluate((picker) => picker.scrollWidth <= picker.clientWidth), true,
    "Wall proportion rows fit the compact parameter panel without horizontal scrolling");
  assert.equal(await page.locator('.wall-mode-copy').evaluateAll((items) => items.every((item) =>
    item.scrollWidth <= item.clientWidth)), true, "Wall option labels remain readable in narrow panels");
  await saveScreenshot(page, "test-results/wall-controls-small.png");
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
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Decrease SVG drawing style by 1 weight unit", exact: true }).click();
  await page.getByRole("button", { name: "Decrease Gradient colors by 1 weight unit", exact: true }).click();
  await page.getByRole("button", { name: "Use Current / inherit for Outline hierarchy", exact: true }).click();
  assert.equal(await page.locator('[data-control="svg_style"] .weight-value').textContent(), "35");
  assert.equal(await page.locator('[data-control="gradient_colors"] .weight-value').textContent(), "20");
  assert.equal(await page.locator('[data-control="outline_hierarchy"] .weight-value').textContent(), "Current / inherit");
  assert.equal(await page.locator(".slider-control").first().getAttribute("data-control"), "structure");
  await page.getByRole("button", { name: /^References \d+$/ }).click();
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
  await app.evaluate(() => { globalThis.localPreference = true; globalThis.preferenceReviewRequests = []; });
  await page
    .getByRole("button", { name: "Highlight region", exact: true })
    .click();
  const canvas = page.locator("canvas"),
    rect = await canvas.boundingBox(),
    cx = rect.x + rect.width * 0.5,
    cy = rect.y + rect.height * 0.5;
  const tileControls = page.getByRole("group", { name: "Highlight tile selection", exact: true });
  const tileStatus = tileControls.getByRole("status");
  const useTiles = tileControls.getByRole("button", { name: "Use selected tiles", exact: true });
  assert.equal(await useTiles.isDisabled(), true);
  await page.mouse.click(rect.x + 2, rect.y + 2);
  assert.match(await tileStatus.textContent(), /0 tiles selected/);
  await page.mouse.click(cx - 35, cy - 35);
  assert.match(await tileStatus.textContent(), /1 tile selected/);
  await page.mouse.click(cx - 35, cy - 35);
  assert.match(await tileStatus.textContent(), /0 tiles selected/);
  await page.mouse.click(cx - 35, cy - 35);
  await page.mouse.click(cx + 35, cy + 35);
  assert.match(await tileStatus.textContent(), /2 tiles selected/);
  await tileControls.getByRole("button", { name: "Clear tiles", exact: true }).click();
  assert.match(await tileStatus.textContent(), /0 tiles selected/);
  // Leave a real gap between the tiles at either workspace density. Adjacent
  // diagonal tiles share a stroked corner, which is not an unselected pixel.
  await page.mouse.click(cx - 70, cy - 70);
  await page.mouse.click(cx + 70, cy + 70);
  const originalTileSize = Number((await tileStatus.textContent()).split(" ")[0]);
  const zoomBeforeGridWheel = await page.locator(".zoom-label").textContent();
  await page.mouse.wheel(0, 120);
  await page.waitForFunction((size) => document.querySelector('.highlight-grid-controls [role="status"]').textContent.startsWith(`${size / 2} ×`), originalTileSize);
  assert.match(await tileStatus.textContent(), /8 tiles selected/);
  assert.equal(await page.locator(".zoom-label").textContent(), zoomBeforeGridWheel);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction((size) => document.querySelector('.highlight-grid-controls [role="status"]').textContent.startsWith(`${size} ×`), originalTileSize);
  assert.match(await tileStatus.textContent(), /2 tiles selected/);
  const selectionLayout = await page.locator(".viewer.highlighting").evaluate((viewer) => {
    const bounds = viewer.getBoundingClientRect(), hint = viewer.querySelector(".canvas-hint").getBoundingClientRect();
    return { bottom: bounds.bottom, hintBottom: hint.bottom, canvasHeight: viewer.querySelector(".canvas-box").getBoundingClientRect().height };
  });
  assert.ok(selectionLayout.canvasHeight >= 225);
  assert.ok(selectionLayout.hintBottom <= selectionLayout.bottom, "tile instructions stay visible within the image viewer");
  await saveScreenshot(page, "test-results/highlight-tile-grid.png");
  await useTiles.click();
  assert.equal(await tileControls.count(), 0);
  await page
    .getByLabel("Your comment")
    .fill("Make these outlines clear, including matching objects elsewhere.");
  await page.getByRole("button", { name: "Review with Luna" }).click();
  await idle(page);
  console.log("UI: highlight reviewed");
  await page.getByRole("button", { name: "Highlights 1", exact: true }).click();
  await page.getByText("Included in the next drawing.", { exact: true }).waitFor();
  await page.getByText("Kept for this scene only", { exact: true }).waitFor();
  const annotationCard = page.locator(".annotation-card").last();
  const originalComment = "Make these outlines clear, including matching objects elsewhere.";
  const editedInstruction = "Keep the left outline clear across the whole image.";
  await annotationCard.getByText(originalComment, { exact: true }).waitFor();
  const requestsBeforeInstructionSave = await app.evaluate(() => globalThis.mockRequestCount);
  await annotationCard.getByLabel("Correction instruction", { exact: true }).fill(editedInstruction);
  await annotationCard.getByRole("button", { name: "Save instruction", exact: true }).click();
  await idle(page);
  await annotationCard.getByText(/Edited by you/).waitFor();
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), requestsBeforeInstructionSave,
    "saving an edited instruction makes no provider request");
  const savedAnnotation = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.annotations.at(-1));
  assert.equal(savedAnnotation.regions.length, 2, "separate tiles are saved individually");
  const locatorPixels = await page.evaluate(async (annotation) => {
    const load = (path) => new Promise((resolve, reject) => {
      const img = new Image(); img.crossOrigin = "anonymous"; img.onload = () => resolve(img); img.onerror = reject; img.src = window.studio.imageUrl(path);
    });
    const [clean, guide] = await Promise.all([load(annotation.image_path), load(annotation.guide_path)]);
    const pixel = (img, x, y) => {
      const el = document.createElement("canvas"); el.width = img.naturalWidth; el.height = img.naturalHeight;
      const ctx = el.getContext("2d"); ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(Math.floor(x * el.width), Math.floor(y * el.height), 1, 1).data];
    };
    const [a, b] = annotation.regions;
    const gap = { x: (a.x + a.width + b.x) / 2, y: (a.y + a.height + b.y) / 2 };
    return { gapClean: pixel(clean, gap.x, gap.y), gapGuide: pixel(guide, gap.x, gap.y),
      selectedClean: pixel(clean, a.x + a.width / 2, a.y + a.height / 2), selectedGuide: pixel(guide, a.x + a.width / 2, a.y + a.height / 2) };
  }, savedAnnotation);
  assert.deepEqual(locatorPixels.gapGuide, locatorPixels.gapClean, "unselected gap is unchanged in the guide");
  assert.notDeepEqual(locatorPixels.selectedGuide, locatorPixels.selectedClean, "selected tile is highlighted in the guide");
  assert.equal(savedAnnotation.instruction, editedInstruction);
  assert.equal(savedAnnotation.instruction_source, "user_edited");
  assert.equal(savedAnnotation.turns.filter((turn) => turn.role === "user").length, 0);
  const reviewsBeforeRemember = await app.evaluate(() => globalThis.preferenceReviewRequests.length);
  await page.getByRole("button", { name: "Remember for all future scenes", exact: true }).click();
  await idle(page);
  await page.getByText("Added to the guide", { exact: true }).waitFor();
  await page.getByText(/Guide versions created from this scene’s notes/).waitFor();
  const explicitReview = await app.evaluate(() => globalThis.preferenceReviewRequests.at(-1));
  assert.equal(await app.evaluate(() => globalThis.preferenceReviewRequests.length), reviewsBeforeRemember + 1);
  assert.equal(explicitReview.explicitUserRequest, true);
  assert.equal(explicitReview.hasImage, false);
  assert.match(explicitReview.prompt, /explicitly asked to remember this for all future scenes/);
  await app.evaluate(() => { globalThis.localPreference = false; });
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  const focusId = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.annotations.at(-1).id);
  await app.evaluate(() => { globalThis.disagreeCorrectionCheck = true; });
  await page.getByRole("button", { name: "Increase Outline emphasis by 1 weight unit", exact: true }).click();
  await page.getByLabel("Edit instruction", { exact: true }).fill("Keep the broad stone shapes.");
  await page.getByLabel("Correction focus", { exact: true }).selectOption(focusId);
  await page.getByText("Refinement options", { exact: true }).click();
  const cropOption = page.getByRole("checkbox", { name: "Use clean close-ups for corrections (experimental)", exact: false });
  assert.equal(await cropOption.isChecked(), false);
  const beforeCropToggle = await app.evaluate(() => globalThis.mockRequestCount);
  await cropOption.check();
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), beforeCropToggle);
  const parallelCheckOption = page.getByRole("checkbox", { name: /Run the two correction checks in parallel/ });
  assert.equal(await parallelCheckOption.isChecked(), true);
  await parallelCheckOption.check();
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), beforeCropToggle);
  await page.getByRole("button", { name: "Generate focused refinement", exact: true }).click();
  await idle(page);
  const highlightJob = await page.evaluate(async () => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    return snapshot.library.jobs.find((job) => job.annotation_snapshots?.length && job.automatic_correction?.attempt === 0);
  });
  assert.equal(highlightJob.image_treatment_experiment.experiment, "clean-crop-bounds/v2");
  assert.deepEqual(highlightJob.correction_check_policy, { version: 1, mode: "parallel" });
  assert.equal(highlightJob.image_treatment_experiment.corrections[0].mode, "clean_crop_bounds");
  assert.equal(highlightJob.references.find((ref) => ref.role === "Target region guide").generation_use, false);
  assert.equal(highlightJob.annotation_ids.length, 1);
  assert.equal(highlightJob.focus_annotation_id, focusId);
  assert.equal(highlightJob.correction_review.assessments.length, 2);
  assert.equal(highlightJob.references.filter((ref) => ref.role === "Target region guide").length, 1);
  assert.ok(highlightJob.prompt.includes("REQUIRED HIGHLIGHTED CORRECTIONS"));
  assert.ok(highlightJob.prompt.includes(editedInstruction));
  assert.equal(highlightJob.correction_review.status, "uncertain", highlightJob.correction_review.error);
  assert.equal(highlightJob.correction_review.corrections[0].repair_instruction, "Strengthen the contours on the highlighted and matching objects.");
  assert.equal(highlightJob.control_requests?.length || 0, 0);
  assert.ok(highlightJob.deferred_controls?.some((control) => control.control_key === "outlines"));
  const firstSequence = await page.evaluate(async () => {
    const jobs = (await window.studio.invoke("snapshot", undefined)).library.jobs;
    return jobs.filter((job) => job.automatic_correction?.root_job_id === jobs.find((job) => job.annotation_snapshots?.length).id);
  });
  assert.equal(firstSequence.length, 1);
  assert.equal(firstSequence[0].note, "Keep the broad stone shapes.");
  assert.equal(firstSequence[0].focus_annotation_id, focusId);
  assert.deepEqual(firstSequence[0].targets, highlightJob.targets);
  assert.equal(firstSequence.at(-1).automatic_correction.stop_reason, "review_required");
  assert.equal(await page.locator(".revision-card").count(), 3);
  assert.equal(await page.locator(".revision-card.selected img").getAttribute("alt"), "Version 3");
  const requestsWhenReviewOpened = await app.evaluate(() => globalThis.mockRequestCount);
  await page.getByText(/Automatic images stopped for review/).waitFor();
  assert.equal(await page.locator(".ai-review-panel .correction-item").count(), 1,
    "disputed requests appear directly in the review column");
  assert.equal(await page.locator(".review-run-details").evaluate((details) => details.open), false,
    "usage and request metadata start collapsed");
  const reviewLayout = await page.evaluate(() => {
    const bounds = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
    return { image: bounds(".viewer"), review: bounds(".ai-review-panel"), versions: bounds(".version-history-panel") };
  });
  assert.ok(reviewLayout.review.x >= reviewLayout.image.right);
  assert.ok(reviewLayout.versions.x >= reviewLayout.review.right);
  assert.ok(reviewLayout.review.width > reviewLayout.versions.width);
  await page.getByRole("button", { name: "Hide AI review", exact: true }).click();
  await page.locator(".ai-review-panel").waitFor({ state: "detached" });
  const hiddenReviewImage = await page.locator(".viewer").boundingBox();
  assert.equal(await page.locator(".ai-review-panel").count(), 0);
  assert.ok(hiddenReviewImage.width > reviewLayout.image.width);
  assert.equal(Math.round(hiddenReviewImage.height), Math.round(reviewLayout.image.height));
  await page.getByRole("button", { name: "Show AI review", exact: true }).click();
  await page.locator(".ai-review-panel").waitFor();
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), requestsWhenReviewOpened,
    "opening a stopped review does not send another request");
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.getByRole("button", { name: "Generate from feedback", exact: true }).count(), 0);
  await page.getByRole("heading", { name: "Needs your review", exact: true }).waitFor();
  await page.getByText("Request & run details", { exact: true }).click();
  await page.getByText("V3 request", { exact: true }).waitFor();
  await page.getByText("Manual image request", { exact: true }).waitFor();
  await page.getByText(/Recorded effort: 1 image request · 2 review calls/).waitFor();
  await page.getByText(/Progress: Improved, still awaiting completion|Progress: Uncertain/).waitFor();
  const deferredOutline = highlightJob.deferred_controls.find((control) => control.control_key === "outlines");
  assert.ok(deferredOutline);
  const deferredOutlineSummary = `Outline emphasis: selected ${deferredOutline.to_value}; used ${highlightJob.targets.outlines} · deferred`;
  await page.getByText(deferredOutlineSummary, { exact: false }).waitFor();
  await page.locator(".revision-card").first().click();
  assert.equal(await page.getByText("V3 request", { exact: true }).count(), 0,
    "switching away from a correction version removes that version's request summary");
  await page.locator(".revision-card").last().click();
  await page.getByText("Request & run details", { exact: true }).click();
  await page.getByText("V3 request", { exact: true }).waitFor();
  const correctionCount = highlightJob.correction_review.corrections.length;
  await page.getByText(`${correctionCount} checked`, { exact: true }).waitFor();
  const highlightedCheck = page.locator('.correction-item').filter({ hasText: "Your request: Make these outlines clear, including matching objects elsewhere." });
  await highlightedCheck.getByText("Evidence & request", { exact: true }).click();
  await highlightedCheck.getByText(/The requested contours remain unchanged in the result/).waitFor();
  await highlightedCheck.locator(".correction-evidence").filter({ hasText: "Whole image" }).getByText("Needs changes", { exact: true }).waitFor();
  await highlightedCheck.locator(".correction-evidence").filter({ hasText: "Close-up and whole image" }).getByText("Satisfied", { exact: true }).waitFor();
  const expandedImage = await page.locator(".viewer").boundingBox();
  assert.equal(Math.round(expandedImage.height), Math.round(reviewLayout.image.height), "expanded evidence preserves canvas height");
  await page.getByText("Suggested next edit (unconfirmed):", { exact: true }).waitFor();
  await page.getByText("Your request: Make these outlines clear, including matching objects elsewhere.", { exact: true }).waitFor();
  await saveScreenshot(page, "test-results/disputed-corrections.png");
  console.log("UI: disputed feedback stops for review without generating another image");
  await page.locator(".refinement-panel").evaluate((panel) => { panel.scrollTop = 0; });
  const highlightsTab = page.getByRole("button", { name: "Highlights 1", exact: true });
  await highlightsTab.evaluate((button) => button.click());
  await page.getByText(/Carried from an earlier version on this branch/).waitFor();
  await page.getByRole("button", { name: "Exclude from next drawing", exact: true }).evaluate((button) => button.click());
  await page.getByText(/Excluded from the next drawing/).waitFor();
  await page.getByRole("button", { name: "Include in next drawing" }).evaluate((button) => button.click());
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
  await page.getByRole("heading", { name: "Check failed", exact: true }).waitFor();
  await app.evaluate(() => { globalThis.failCorrectionCheck = false; globalThis.disagreeCorrectionCheck = false; });
  const imagesBeforeRecheck = await app.evaluate(() => globalThis.mockImageRequestCount);
  await page.getByRole("button", { name: "Recheck (text-only)", exact: true }).click();
  await idle(page);
  await page.getByRole("heading", { name: "Needs changes", exact: true }).waitFor();
  assert.equal(await page.locator(".revision-card").count(), countBeforeCheck);
  assert.equal(await app.evaluate(() => globalThis.mockImageRequestCount), imagesBeforeRecheck,
    "rechecking sends no image request");
  const followup = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(followup.automatic_correction.root_job_id, inheritedJob.id);
  assert.equal(followup.automatic_correction.attempt, 0);
  assert.equal(followup.automatic_correction.stop_reason, "review_required");
  assert.equal(followup.note, inheritedJob.note);
  assert.deepEqual(followup.targets, inheritedJob.targets);
  assert.equal(followup.focus_annotation_id, "");
  assert.deepEqual(followup.annotation_ids, inheritedJob.annotation_ids);
  assert.equal(followup.correction_review.status, "needs_changes");
  assert.equal(followup.correction_review.assessments.length, 2);
  assert.equal(await page.getByRole("dialog").count(), 0);
  assert.equal(await page.locator(".revision-card.selected img").getAttribute("alt"), `Version ${countBeforeCheck}`);
  await saveScreenshot(page, "test-results/automatic-corrections.png");
  console.log("UI: explicit correction rechecks use text requests only");
  await page.getByText(/The last check found a missed correction/).waitFor();
  await app.evaluate(() => { globalThis.stallCorrectionCheck = true; });
  const beforeStalled = await page.locator(".revision-card").count();
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const stalled = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(stalled.generation_strategy, "redraw");
  assert.equal(stalled.automatic_correction.stop_reason, "no_improvement");
  assert.equal(stalled.automatic_correction.next_job_id, undefined);
  assert.equal(stalled.correction_review.crops.length, 1);
  assert.equal(stalled.correction_review.crops[0].inherited_locator, true);
  assert.equal(await page.locator(".revision-card").count(), beforeStalled + 1);
  await page.getByText("Stopped: no improvement", { exact: true }).waitFor();
  const stalledLabel = stalled.annotation_snapshots[0].label || stalled.annotation_snapshots[0].region_label;
  const requestsBeforeOpeningInstruction = await app.evaluate(() => globalThis.mockRequestCount);
  await page.getByRole("button", { name: `Edit ${stalledLabel} instruction`, exact: true }).click();
  await page.getByRole("button", { name: "Highlights 1", exact: true }).waitFor();
  await page.waitForFunction((id) => document.activeElement?.id === `correction-instruction-${id}`, stalled.annotation_snapshots[0].id);
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), requestsBeforeOpeningInstruction,
    "opening an instruction editor does not send another request");
  await saveScreenshot(page, "test-results/stalled-corrections.png");
  await app.evaluate(() => { globalThis.stallCorrectionCheck = false; });
  console.log("UI: confirmed misses use fresh generation and stop when the redraw makes no progress");
  await page.getByRole("button", { name: "Direction", exact: true }).evaluate((button) => button.click());
  await app.evaluate(() => { globalThis.limitCorrectionCheck = true; });
  const imagesBeforeLimit = await app.evaluate(() => globalThis.mockImageRequestCount);
  await page.getByRole("button", { name: "Generate refinement", exact: true }).evaluate((button) => button.click());
  await idle(page);
  const limited = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(limited.automatic_correction.stop_reason, "limit");
  assert.equal(limited.automatic_correction.attempt, limited.automatic_correction.limit);
  assert.equal(await app.evaluate(() => globalThis.mockImageRequestCount), imagesBeforeLimit + limited.automatic_correction.limit + 1);
  await page.getByText(`Stopped at the ${limited.automatic_correction.limit}-image correction limit`, { exact: true }).waitFor();
  const requestsWhenLimitOpened = await app.evaluate(() => globalThis.mockRequestCount);
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), requestsWhenLimitOpened,
    "opening a limit stop does not send another request");
  const unmetAnnotationId = limited.annotation_snapshots[0].id;
  const unmetLabel = limited.annotation_snapshots[0].label || limited.annotation_snapshots[0].region_label;
  await app.evaluate(() => { globalThis.limitCorrectionCheck = false; globalThis.focusedRepairSatisfies = true; });
  const imagesBeforeFocusedRepair = await app.evaluate(() => globalThis.mockImageRequestCount);
  await page.getByRole("button", { name: `Repair only ${unmetLabel}`, exact: true }).click();
  await idle(page);
  const focusedRepair = await page.evaluate(async (annotationId) => {
    const library = (await window.studio.invoke("snapshot", undefined)).library;
    return library.jobs.filter((job) => job.focus_annotation_id === annotationId).at(-1);
  }, unmetAnnotationId);
  assert.deepEqual(focusedRepair.annotation_ids, [unmetAnnotationId]);
  assert.deepEqual(focusedRepair.annotation_snapshots.map((item) => item.id), [unmetAnnotationId]);
  assert.equal(await app.evaluate(() => globalThis.mockImageRequestCount), imagesBeforeFocusedRepair + 1,
    "the focused repair click starts one new image request for the named item");
  await app.evaluate(() => { globalThis.focusedRepairSatisfies = false; });
  console.log("UI: the attempt limit offers an explicit, single-item repair");
  await page.evaluate(async () => {
    const annotation = (await window.studio.invoke("snapshot", undefined)).library.annotations[0];
    await window.studio.invoke("analyzeAnnotation", { id: annotation.id,
      answer: "Show visible masonry faces on BOTH sides of the north–south walls, with a narrow top cap." });
  });
  await idle(page);
  await page.getByText("Wall construction reference", { exact: true }).click();
  await page.waitForFunction(() => [...document.images].some((img) => img.alt.startsWith("Wall construction target") && img.naturalWidth === 768));
  const callsBeforeWallModes = await app.evaluate(() => globalThis.mockRequestCount);
  assert.equal(await page.getByRole("radio", { name: "Existing wall behavior", exact: true }).isChecked(), true);
  for (const label of ["Thin faces", "Equal planes", "Broad faces"]) {
    await page.getByRole("radio", { name: label, exact: true }).check();
    await page.waitForFunction(() => [...document.images].some((img) => img.alt.startsWith("Wall construction target") && img.naturalWidth === 800));
    assert.equal(await page.locator(".wall-mode-options svg").count(), 3);
  }
  await page.locator('.wall-controls-section').scrollIntoViewIfNeeded();
  await page.locator('.refinement-panel').evaluate((panel) => { panel.scrollTop = 0; });
  await page.getByLabel("Edit instruction", { exact: true }).scrollIntoViewIfNeeded();
  const instructionVisible = await page.getByLabel("Edit instruction", { exact: true }).evaluate((input) => {
    const rect = input.getBoundingClientRect();
    return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === input;
  });
  assert.equal(instructionVisible, true, "Generation actions must not cover the edit instruction while wall modes are available");
  await saveScreenshot(page, "test-results/wall-mode-comparison.png");
  await page.locator('.wall-controls-section').screenshot({ path: "test-results/wall-controls.png" });
  await page.locator(".wall-mode-picker").screenshot({ path: "test-results/wall-mode-picker.png" });
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), callsBeforeWallModes, "mode previews make no provider request");
  await page.getByRole("radio", { name: "Existing wall behavior", exact: true }).check();
  await app.evaluate(() => { globalThis.stallCorrectionCheck = true; globalThis.verifyWallTarget = true; });
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const wallJob = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  assert.equal(wallJob.generation_strategy, "edit");
  assert.equal(wallJob.automatic_correction.stop_reason, "no_improvement");
  assert.equal(wallJob.references.filter((ref) => ref.generation_use === false).length, 0);
  assert.equal(wallJob.correction_review.corrections[0].features.find((feature) => feature.name === "right_lateral_face").status, "unmet");
  await page.getByText("1 checked", { exact: true }).waitFor();
  await page.locator(".correction-detail > summary").first().click();
  await page.locator(".review-finding-heading").filter({ hasText: "right lateral face" }).getByText("Needs changes", { exact: true }).waitFor();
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
  await page.getByText("Review context & method", { exact: true }).click();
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
  if (!await page.locator('.wall-construction-reference').evaluate((details) => details.open))
    await page.getByText("Wall construction reference", { exact: true }).click();
  await page.waitForFunction(() => [...document.images].some((img) => img.alt.startsWith("Wall construction target") && img.src.includes("cardinal-wall-faces") && img.naturalWidth === 768));
  await saveScreenshot(page, "test-results/cardinal-wall-target.png");
  await page.getByRole("radio", { name: "Broad faces", exact: true }).check();
  await app.evaluate(() => { globalThis.stallCorrectionCheck = true; globalThis.verifyWallTarget = true; });
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click();
  await idle(page);
  const cardinalJob = await page.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.jobs.at(-1));
  const cardinalReference = cardinalJob.references.find((ref) => ref.wall_targets);
  assert.ok(cardinalReference);
  assert.equal(cardinalReference.wall_targets[0].required_features.length, 8);
  assert.deepEqual(cardinalJob.wall_convention, { id: "two-face-wall/v1", mode: "broad-faces" });
  assert.match(cardinalJob.prompt, /NORTH and SOUTH for east–west runs/);
  assert.match(cardinalJob.prompt_structure.checks.overview_content, /each face about 1½× the cap/);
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
  const practiceSamples = page.getByRole("dialog", { name: "Choose scene samples", exact: true });
  if (await practiceSamples.isVisible())
    await practiceSamples.getByRole("button", { name: "Generate without samples", exact: true }).click();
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
  const beforeReferenceAnchor = await page.evaluate(async () => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    return { session: snapshot.library.learn_sessions.at(-1), jobs: snapshot.library.jobs.length, guides: snapshot.library.guides.length };
  });
  const requestsBeforeReferenceAnchor = await app.evaluate(() => globalThis.mockRequestCount);
  await page.getByRole("button", { name: "Save as style anchor", exact: true }).click();
  const anchorDialog = page.getByRole("dialog", { name: "Save a style anchor", exact: true });
  await anchorDialog.getByRole("button", { name: "Highlight region", exact: true }).waitFor();
  await page.waitForFunction(() => !document.querySelector("dialog .viewer-empty"));
  assert.equal(await anchorDialog.getByRole("button", { name: "Save style anchor", exact: true }).isDisabled(), true);
  await anchorDialog.getByRole("button", { name: "Highlight region", exact: true }).click();
  await page.keyboard.press("Escape");
  assert.equal(await anchorDialog.isVisible(), true, "Escape cancels the grid before closing the crop dialog");
  assert.equal(await anchorDialog.getByRole("group", { name: "Highlight tile selection", exact: true }).count(), 0);
  await anchorDialog.getByRole("button", { name: "Highlight region", exact: true }).click();
  const referenceCanvas = await anchorDialog.getByLabel("Artwork canvas").boundingBox();
  const cropX = referenceCanvas.x + referenceCanvas.width / 2, cropY = referenceCanvas.y + referenceCanvas.height / 2;
  await page.mouse.click(cropX - 10, cropY - 10);
  await anchorDialog.getByRole("button", { name: "Use selected tiles", exact: true }).click();
  await anchorDialog.getByAltText("Clean style anchor crop").waitFor();
  await anchorDialog.getByLabel("Topic", { exact: true }).selectOption("wall");
  await anchorDialog.getByLabel("Anchor name", { exact: true }).fill("Learning wall crop");
  await anchorDialog.getByLabel("Optional anchor note", { exact: true }).fill("Mirror the right face on the left.");
  await anchorDialog.getByTitle("Fit image", { exact: true }).click();
  assert.equal(await anchorDialog.isVisible(), true, "Viewer tools must not submit the anchor form");
  await saveScreenshot(page, "test-results/reference-anchor-crop.png");
  await anchorDialog.getByRole("button", { name: "Save style anchor", exact: true }).click();
  await anchorDialog.waitFor({ state: "hidden" });
  const referenceAnchor = await page.evaluate(async () => {
    const snapshot = await window.studio.invoke("snapshot", undefined);
    return { anchor: snapshot.library.references.find((reference) => reference.title === "Learning wall crop"),
      session: snapshot.library.learn_sessions.at(-1), jobs: snapshot.library.jobs.length, guides: snapshot.library.guides.length };
  });
  assert.equal(referenceAnchor.anchor.source_learning_session_id, beforeReferenceAnchor.session.id);
  assert.equal(referenceAnchor.anchor.source_sha256, referenceAnchor.session.reference_sha256);
  assert.equal(referenceAnchor.anchor.anchor_note, "Mirror the right face on the left.");
  assert.deepEqual(referenceAnchor.session, beforeReferenceAnchor.session);
  assert.equal(referenceAnchor.jobs, beforeReferenceAnchor.jobs);
  assert.equal(referenceAnchor.guides, beforeReferenceAnchor.guides);
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount), requestsBeforeReferenceAnchor);
  const learningAnchors = page.getByRole("region", { name: "Style anchors", exact: true });
  await learningAnchors.getByText(`Learning reference: ${referenceAnchor.session.reference_name}`, { exact: true }).waitFor();
  await learningAnchors.getByLabel("Style anchor name: Learning wall crop").fill("Saved learning wall");
  await learningAnchors.getByRole("button", { name: "Save name", exact: true }).click();
  await learningAnchors.getByLabel("Style anchor name: Saved learning wall").waitFor();
  await learningAnchors.getByRole("button", { name: "Disable", exact: true }).click();
  await learningAnchors.getByRole("button", { name: "Enable", exact: true }).waitFor();
  await learningAnchors.getByRole("button", { name: "Enable", exact: true }).click();
  await learningAnchors.getByRole("button", { name: "Disable", exact: true }).waitFor();
  console.log("UI: learning reference crop saved and managed without provider calls or guide changes");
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
  await openAdvancedControls(page);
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
  const reopenedAnchor = saved.library.references.find((reference) => reference.id === referenceAnchor.anchor.id);
  assert.deepEqual(saved.library.annotations.find((annotation) => annotation.id === savedAnnotation.id).regions, savedAnnotation.regions);
  assert.equal(reopenedAnchor.title, "Saved learning wall");
  assert.equal(reopenedAnchor.source_learning_session_id, referenceAnchor.session.id);
  assert.equal(reopenedAnchor.active, true);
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
  assert.equal(await reopened.locator('.weight-strength-shortcuts').count(), 0);
  assert.deepEqual(await reopened.locator('.slider-control').evaluateAll((rows) =>
    Object.fromEntries(rows.map((row) => [row.dataset.control, row.querySelector('.weight-value').textContent]))), reopenedValuesBeforeShortcuts);
  assert.deepEqual(await reopened.evaluate(async () => (await window.studio.invoke("snapshot", undefined)).library.refinement_drafts), savedDraftValuesBeforeShortcuts);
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
      refinement: bounds(".refinement-panel"), width: window.innerWidth,
      reviewAvailable: !!document.querySelector(".workspace-columns.review-available") };
  });
  if (smallLayout.reviewAvailable) {
    assert.equal(Math.round(smallLayout.controls.x), Math.round(smallLayout.versions.x));
    assert.ok(smallLayout.controls.y >= smallLayout.versions.bottom - 1,
      "support panels stack beside the full-height image and review in a small window");
  } else {
    assert.ok(smallLayout.controls.x >= smallLayout.versions.right - 1);
    assert.ok(smallLayout.controls.right <= smallLayout.width);
  }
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
  await reopened.locator(".revision-card").nth(2).click();
  await reopened.getByText("Request & run details", { exact: true }).click();
  await reopened.getByText("V3 request", { exact: true }).waitFor();
  await reopened.getByText(deferredOutlineSummary, { exact: false }).waitFor();
  assert.equal(await app.evaluate(() => globalThis.mockRequestCount || 0), 0,
    "reopening the saved correction summary sends no requests");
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
          "Walls grouped at the bottom with always-discoverable proportions, tab-independent selection, bounded reorder and readable compact rows",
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
          "Tile highlights, disconnected selection, deselection, wheel resizing and clean guide gaps",
          "Automatic highlight inclusion and inheritance",
          "Exclude and reinclude highlight",
          "Visual correction check flags missed edits",
          "Per-version request, progress, actual effort and selected-versus-used control summary survives switching and restart",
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
