import { _electron as electron } from "playwright";
import electronPath from "electron";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const folder = path.resolve(process.argv[2]);
const run = JSON.parse(fs.readFileSync(path.join(folder, "benchmark.json"), "utf8"));
assert.equal(run.jobs.filter((j) => j.state === "completed").length, run.jobs.length);
const entry = path.join(folder, "highlight-gallery-check.cjs");
fs.writeFileSync(entry, `const {app,BrowserWindow}=require('electron');const path=require('node:path');app.setPath('userData',path.join(__dirname,'highlight-gallery-check-runtime'));app.whenReady().then(()=>{const win=new BrowserWindow({show:true,opacity:0,focusable:false,skipTaskbar:true,width:1600,height:1100,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}});win.webContents.setBackgroundThrottling(false);win.loadFile(path.join(__dirname,'gallery.html'))});`);
const env = { ...process.env, OPENAI_API_KEY: "" }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ executablePath: electronPath, args: [entry], env });
try {
  const page = await app.firstWindow(), errors = [], dialogs = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", async (dialog) => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  await page.waitForFunction(() => [...document.images].length > 0 && [...document.images].every((img) => img.complete && img.naturalWidth > 0));
  assert.equal(await page.locator("article").count(), run.jobs.length);
  assert.equal(await page.locator("section").count(), run.config.cases.length * run.config.repetitions);
  assert.ok(await page.locator("select").evaluateAll((fields) => fields.every((field) => field.value === "")));
  await page.getByRole("button", { name: "Export ratings" }).click();
  await page.waitForTimeout(100);
  assert.ok(dialogs.some((message) => /own human judgments/.test(message)));
  await page.locator("select").first().selectOption("uncertain");
  await page.reload();
  assert.equal(await page.locator("select").first().inputValue(), "uncertain");
  await page.evaluate(() => localStorage.clear()); await page.reload();
  assert.ok(await page.locator("select").evaluateAll((fields) => fields.every((field) => field.value === "")));
  await page.screenshot({ path: path.join(folder, "gallery-preview.png") });
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(folder, "gallery-verification.json"), JSON.stringify({ passed: true, synthetic_control_value_removed: true,
    checks: ["frozen scene/locator/crop images load", "all blind interpretations displayed", "blank human verdicts", "draft persistence", "confirmation required", "no page errors"], human_ratings_recorded: 0 }, null, 2));
  console.log("Highlight gallery checks passed; no human ratings recorded.");
} finally { await app.close(); }
