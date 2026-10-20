import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const source = path.resolve("resources/references/north-south-wall-faces.svg");
const destination = path.resolve("resources/references/north-south-wall-faces.png");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 768, height: 512 }, deviceScaleFactor: 1 });
  await page.setContent(fs.readFileSync(source, "utf8"));
  await page.addStyleTag({ content: "body { margin: 0; }" });
  await page.screenshot({ path: destination });
} finally { await browser.close(); }
console.log(destination);
