import { _electron as electron } from "playwright";
import electronPath from "electron";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const folder = path.resolve(process.argv[2] || "output/art-benchmark-2026-10-18");
const run = JSON.parse(fs.readFileSync(path.join(folder, "benchmark.json"), "utf8"));
assert.equal(run.jobs.filter((j) => j.image_file).length, run.config.maximum_paid_images);
const entry = path.join(folder, "gallery-check.cjs");
fs.writeFileSync(entry, `const {app,BrowserWindow}=require('electron');const path=require('node:path');app.setPath('userData',path.join(__dirname,'gallery-check-runtime'));app.whenReady().then(()=>{const win=new BrowserWindow({show:true,opacity:0,focusable:false,skipTaskbar:true,width:1600,height:1100,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}});win.webContents.setBackgroundThrottling(false);win.loadFile(path.join(__dirname,'gallery.html'))});`);
const env = { ...process.env, OPENAI_API_KEY: "" }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ executablePath: electronPath, args: [entry], env });
try {
  const page = await app.firstWindow(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.waitForFunction((expected) => [...document.querySelectorAll('.canvas img')].length === expected && [...document.querySelectorAll('.canvas img')].every((img) => img.complete && img.naturalWidth === 1536), run.config.maximum_paid_images);
  assert.equal(await page.locator("section").count(), run.config.cases.length * run.config.repetitions);
  assert.equal(await page.locator('select').evaluateAll((fields) => fields.every((f) => f.value === "")), true);
  await page.getByRole("button", { name: "View native pixels" }).click();
  assert.equal(await page.locator('.canvas img').first().evaluate((img) => img.getBoundingClientRect().width), 1536);
  await page.getByRole("button", { name: "Fit images", exact: true }).click();
  await page.getByRole("button", { name: "Export my ratings" }).click();
  await page.getByText("Confirm that these ratings are your judgments before exporting.").waitFor();
  // Verify controls and export shape without manufacturing any actual ratings.
  await page.locator("select").first().selectOption("7");
  await page.reload();
  assert.equal(await page.locator("select").first().inputValue(), "7");
  await page.evaluate(() => { localStorage.clear(); }); await page.reload();
  assert.equal(await page.locator('select').evaluateAll((fields) => fields.every((f) => f.value === "")), true);
  await page.screenshot({ path: path.join(folder, "gallery-preview.png"), fullPage: true });
  for (let index = 0; index < await page.locator("section").count(); index++)
    await page.locator("section").nth(index).screenshot({ path: path.join(folder, `pair-${index + 1}-preview.png`) });
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(folder, "gallery-verification.json"), JSON.stringify({ passed: true, synthetic_control_value_removed: true,
    checks: [`${run.jobs.length} full-resolution PNGs`, `${run.config.cases.length * run.config.repetitions} blind pairs`, "native pixel zoom", "blank human scores", "local draft persistence", "human confirmation required", "no page errors"] }, null, 2));
  process.stdout.write("Benchmark gallery checks passed; no human ratings were recorded.\n");
} finally { await app.close(); }
