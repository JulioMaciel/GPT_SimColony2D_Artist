import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const walls = process.argv.includes("--walls"), kind = walls ? "walls" : "paths", singular = walls ? "wall" : "path";
const title = walls ? "Walls" : "Paths", sourceName = `Abbey ${singular} source`;
const description = walls ? "Weathered masonry only, preserving the cap and both side faces." : "Worn cobblestones only, preserving the stone sizes and palette.";
const data = fs.mkdtempSync(path.join(os.tmpdir(), `stronghold-${kind}-ui-`));
const fixture = path.resolve("tests/fixtures/stronghold-ruins.png"), destination = path.join(data, `${kind}.png`);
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
  await page.waitForTimeout(200);
  fs.mkdirSync("test-results", { recursive: true });
  const window = await app.browserWindow(page);
  const base64 = await window.evaluate(async (window) => (await window.webContents.capturePage(undefined, { stayHidden: true, stayAwake: true })).toPNG().toString("base64"));
  fs.writeFileSync(filename, Buffer.from(base64, "base64"));
}
try {
  const page = await launch();
  await app.evaluate(({ dialog, nativeImage }, { fixture, destination, base64, walls }) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [fixture] });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: destination });
    // Deliberately opaque simulated material: real processing must clear every
    // unused corner/edge and match the connection pixels in the exported PNG.
    const pixels = Buffer.alloc(1024 * 1024 * 4);
    for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
      const at = (y * 1024 + x) * 4, row = Math.floor(y / 24), stone = Math.floor((x + (row % 2) * 24) / 48);
      const grout = y % 24 < 2 || (x + (row % 2) * 24) % 48 < 2;
      let tone = grout ? 70 : 130 + (stone * 7 + row * 3) % 35;
      if (walls) {
        const mask = Math.floor(y / 256) * 4 + Math.floor(x / 256), px = x % 256 / 4, py = y % 256 / 4;
        const capX = px >= 28 && px < 36, capY = py >= 28 && py < 36;
        const cap = capX && capY || capX && (py < 28 && (mask & 1) || py >= 36 && (mask & 4)) ||
          capY && (px < 28 && (mask & 8) || px >= 36 && (mask & 2));
        const vertical = !!(mask & 5) && (!(mask & 10) || Math.abs(px - 32) <= Math.abs(py - 32));
        const dark = vertical ? px < 32 : py < 32;
        tone = (cap ? 180 : dark ? 85 : 125) + (grout ? -18 : (stone * 7 + row * 3) % 14);
      }
      pixels[at] = tone - 12; pixels[at + 1] = tone; pixels[at + 2] = tone + 9; pixels[at + 3] = 255;
    }
    const square = nativeImage.createFromBitmap(pixels, { width: 1024, height: 1024 }).toPNG();
    globalThis.tileCalls = [];
    globalThis.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses") throw Error("Unexpected network request");
      const request = JSON.parse(options.body); globalThis.tileCalls.push(request);
      const tool = request.tools?.find((tool) => tool.type === "image_generation");
      if (!tool || tool.size !== "1024x1024" || tool.background !== "transparent") throw Error("Tilemaps must request transparent square artwork");
      const bytes = globalThis.tileCalls.length === 1 ? Buffer.from(base64, "base64") : square;
      return new Response(JSON.stringify({ id: "mock-tiles", status: "completed", usage: { input_tokens: 20, output_tokens: 30 },
        output: [{ type: "image_generation_call", result: bytes.toString("base64"), usage: { output_tokens: 10 } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } });
    };
  }, { fixture, destination, base64: fs.readFileSync(fixture).toString("base64"), walls });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("OpenAI API key").fill(`${kind}-ui-test`);
  await page.getByLabel("Remember key securely on this computer").uncheck();
  await page.getByRole("button", { name: "Save connection" }).click();
  await page.getByRole("button", { name: "New scene", exact: true }).first().click();
  await page.getByLabel("Scene name").fill(sourceName);
  await page.getByLabel("Scene brief").fill(walls ? "Weathered stone walls around an abbey garden." : "Worn cobblestone paths through an abbey garden.");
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
  await page.getByRole("button", { name: `Draw tiled ${kind}`, exact: true }).click();
  assert.equal(await page.getByRole("button", { name: `Generate 64 × 64 ${singular} tiles`, exact: true }).isEnabled(), true);
  await page.getByLabel(`${walls ? "Wall" : "Path"} description (optional)`).fill(description);
  await page.getByRole("button", { name: "Draw seamless terrain", exact: true }).click();
  assert.equal(await page.getByLabel("Terrain description (optional)").inputValue(), "");
  if (walls) {
    await page.getByRole("button", { name: "Draw tiled paths", exact: true }).click();
    assert.equal(await page.getByLabel("Path description (optional)").inputValue(), "");
  }
  await page.getByRole("button", { name: `Draw tiled ${kind}`, exact: true }).click();
  assert.equal(await page.getByLabel(`${walls ? "Wall" : "Path"} description (optional)`).inputValue(), description);
  await capture(page, `test-results/${kind}-selection.png`);
  await page.getByRole("button", { name: `Generate 64 × 64 ${singular} tiles`, exact: true }).click();
  await page.getByRole("heading", { name: `${sourceName} · Tiled ${kind}`, exact: true }).waitFor(); await idle(page);
  await page.getByText(new RegExp(`${singular} sheet must be 1024`)).waitFor();
  await page.getByRole("button", { name: "Retry request", exact: true }).click(); await idle(page);
  await page.getByText("256 × 256 PNG", { exact: true }).waitFor();
  assert.equal(await page.locator('[data-control="density"]').count(), 0);
  assert.equal(await page.locator('[data-control="texture"]').count(), 1);
  if (walls) {
    assert.equal(await page.locator('[data-control="wear"]').count(), 1);
    assert.equal(await page.locator('[data-control="ground_detail"]').count(), 0);
    await page.getByText("WALL SURFACE", { exact: true }).waitFor();
  }
  await page.getByRole("button", { name: "References 4", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Remove reference", exact: true }).count(), 0);
  await page.getByRole("button", { name: "Direction", exact: true }).click();
  await page.getByRole("button", { name: "Toggle preview grid", exact: true }).click();
  assert.equal(await page.getByLabel("Preview grid cell size", { exact: true }).inputValue(), "64");
  await capture(page, `test-results/${kind}-sheet.png`);
  await page.getByRole("button", { name: "Toggle preview grid", exact: true }).click();
  await page.getByRole("button", { name: "Connections preview", exact: true }).click();
  await page.getByText(new RegExp(`Connected ${singular} tiles`)).waitFor();
  assert.match(await page.getByRole("button", { name: "Connections preview", exact: true }).getAttribute("class"), /active/);
  await capture(page, `test-results/${kind}-connections.png`);
  const first = await snapshot(page), asset = first.library.scenes.find((s) => s[kind]), tilemap = first.library.revisions.find((r) => r.scene_id === asset.id);
  assert.equal(first.library.annotations.length, 0); assert.equal(asset[kind].source_revision_id, original.id);
  const layout = first.library.references.find((r) => r.scene_id === asset.id && r.role.startsWith(walls ? "Wall connection layout" : "Path connection layout"));
  await assert.rejects(page.evaluate((id) => window.studio.invoke("removeReference", id), layout.id), /preserve/);
  assert.equal(first.library.revisions.filter((r) => r.scene_id === source.id).length, 1);
  assert.deepEqual(fs.readFileSync(original.image_path), originalBytes);
  const verification = await app.evaluate(({ nativeImage }, file) => {
    const image = nativeImage.createFromPath(file), size = image.getSize(), pixels = image.toBitmap();
    const pixel = (mask, x, y) => { const at = ((Math.floor(mask / 4) * 64 + y) * 256 + mask % 4 * 64 + x) * 4; return pixels.subarray(at, at + 4); };
    for (let mask = 0; mask < 16; mask++) for (let t = 0; t < 64; t++) {
      const port = t >= 16 && t < 48;
      for (const [bit, x, y] of [[1, t, 0], [2, 63, t], [4, t, 63], [8, 0, t]]) {
        if (pixel(mask, x, y)[3] !== (mask & bit && port ? 255 : 0)) return { ok: false, reason: `alpha ${mask}/${bit}/${t}` };
        if (mask & bit && !pixel(mask, x, y).equals(bit === 1 || bit === 4 ? pixel(1, t, 0) : pixel(2, 63, t))) return { ok: false, reason: `port ${mask}/${bit}/${t}` };
      }
      if (pixel(mask, 0, 0)[3] !== 0 || pixel(mask, 32, 32)[3] !== 255) return { ok: false, reason: "tile fill" };
    }
    return { ok: true, size, transparent: pixels.some((v, i) => i % 4 === 3 && v === 0) };
  }, tilemap.image_path);
  assert.equal(verification.ok, true, verification.reason); assert.deepEqual(verification.size, { width: 256, height: 256 }); assert.equal(verification.transparent, true);
  await page.getByRole("button", { name: "Export PNG", exact: true }).click();
  await page.getByText("Exported PNG, provenance, and prompt.", { exact: true }).waitFor();
  assert.deepEqual(fs.readFileSync(destination), fs.readFileSync(tilemap.image_path));
  const metadata = JSON.parse(fs.readFileSync(destination + ".json", "utf8"));
  assert.equal(metadata[kind].source_revision_id, original.id); assert.equal(metadata.tilemap.tiles.length, 16);
  assert.equal(metadata.tilemap.tile_width, 64); assert.equal(metadata.tilemap.transparent_background, true);
  if (walls) { assert.equal(metadata.tilemap.end_style, "square"); assert.equal(metadata.tilemap.top_cap_width, 8); assert.equal(metadata.tilemap.tiles[0].name, "isolated-pillar"); }
  await page.getByRole("button", { name: "Single", exact: true }).click();
  await page.getByLabel("Edit instruction", { exact: true }).fill(walls ? "Finer masonry marks." : "Finer paving marks.");
  await page.getByRole("button", { name: "Generate refinement", exact: true }).click(); await idle(page);
  assert.equal((await snapshot(page)).library.revisions.filter((r) => r.scene_id === asset.id).length, 2);
  const calls = await app.evaluate(() => globalThis.tileCalls);
  assert.equal(calls.length, 3); assert.equal(calls[0].tools[0].action, "generate"); assert.equal(calls[2].tools[0].action, "edit");
  assert.ok(calls.every((request) => request.input[0].content[0].text.includes(`${singular.toUpperCase()} TILEMAP SHEET`)));
  await page.getByRole("button", { name: "Open source scene", exact: true }).click();
  await page.getByRole("heading", { name: source.title, exact: true }).waitFor();
  await app.close(); app = null;
  const reopened = await launch(), saved = await snapshot(reopened);
  assert.equal(saved.library.scenes.find((s) => s.id === asset.id)[kind].source_sha256, original.sha256);
  assert.equal(saved.library.revisions.filter((r) => r.scene_id === asset.id).length, 2);
  await reopened.locator(".scene-card").filter({ hasText: asset.title }).click();
  await reopened.getByText("256 × 256 PNG", { exact: true }).waitFor();
  await reopened.getByRole("button", { name: "Connections preview", exact: true }).click();
  await reopened.getByText(new RegExp(`Connected ${singular} tiles`)).waitFor();
  assert.deepEqual(errors, []);
  console.log(`${title} UI passed: selection, wrong-size recovery, generation/refinement, native PNG transparency and matching ports, 64px grid, connections preview, export and persistence. No live API requests.`);
} catch (error) {
  if (app) { const page = app.windows()[0]; if (page) await capture(page, `test-results/${kind}-failure.png`).catch(() => {}); }
  throw error;
} finally {
  if (app) await app.close();
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
