import { _electron as electron } from "playwright";
import electronPath from "electron";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const folder = path.resolve("output/paid-art-comparison-2026-10-18");
const entry = path.join(folder, "gallery-runner.cjs");
fs.writeFileSync(entry, `const {app,BrowserWindow}=require('electron');const fs=require('node:fs');const path=require('node:path');const root=path.join(__dirname,'gallery-runtime');fs.mkdirSync(root,{recursive:true});app.setPath('userData',root);app.whenReady().then(()=>{const win=new BrowserWindow({show:true,opacity:0,focusable:false,skipTaskbar:true,width:1600,height:1200,webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false}});win.webContents.setBackgroundThrottling(false);win.loadFile(path.join(__dirname,'comparison.html'))});`);
const env = { ...process.env, OPENAI_API_KEY: "" }; delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ executablePath: electronPath, args: [entry], env });
try {
  const page = await app.firstWindow();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.waitForFunction(() => document.querySelectorAll(".image-shell img").length === 4 &&
    [...document.querySelectorAll(".image-shell img")].every((img) => img.complete && img.naturalWidth === 1536));
  assert.equal(await page.locator("article.card").count(), 4);
  const toggle = page.getByRole("button", { name: "Show parent" }).first();
  await toggle.click();
  assert.match(await page.locator(".image-shell img").first().getAttribute("src"), /catacombs-parent/);
  await page.getByRole("button", { name: "Show result" }).click();
  assert.match(await page.locator(".image-shell img").first().getAttribute("src"), /catacombs-old/);
  await page.locator("#zoom").selectOption("gameplay");
  assert.equal(await page.locator(".image-shell img").first().evaluate((img) => img.getBoundingClientRect().width), 384);
  await page.locator("#zoom").selectOption("actual");
  assert.equal(await page.locator(".image-shell img").first().evaluate((img) => img.getBoundingClientRect().width), 1536);
  await page.locator("#zoom").selectOption("fit");
  await page.screenshot({ path: path.join(folder, "comparison-preview.png"), fullPage: true });
  assert.deepEqual(errors, []);
  fs.writeFileSync(path.join(folder, "gallery-verification.json"), JSON.stringify({ passed: true,
    checks: ["four full-resolution images loaded", "parent/result toggles", "25% gameplay view", "full pixel view", "no page errors"],
    screenshot: "comparison-preview.png" }, null, 2));
  process.stdout.write("Comparison gallery checks passed.\n");
} finally { await app.close(); }
