// Run from desktop: node --import tsx tools/render-wall-modes.mjs
import path from "node:path";
import { chromium } from "playwright";
import { WALL_MODES } from "../src/shared/wall-target.ts";

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  for (const mode of WALL_MODES) {
    const face = 150 / (mode.ratio + 2), cap = face * mode.ratio;
    const left = 160 + face, right = left + cap, north = 240 + face, south = north + cap;
    const polygon = (points, fill) => `<polygon points="${points}" fill="${fill}" stroke="#484b40" stroke-width="2"/>`;
    const line = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="#55594d" stroke-width="1.5"/>`;
    const label = (text, x, y, size = 18) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="${size}" fill="#292e25">${text}</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
      <rect width="800" height="600" fill="#efede3"/>
      ${label(`TWO OPPOSITE FACES — ${mode.label.toUpperCase()}`, 400, 45, 24)}
      ${label(mode.proportion, 400, 78)}
      ${label("NORTH–SOUTH", 235, 135)}${label("EAST–WEST", 585, 135)}
      ${polygon(`160,195 ${left},180 ${left},440 160,455`, "#919384")}
      ${polygon(`${right},180 310,195 310,455 ${right},440`, "#747b6a")}
      ${polygon(`${left},180 ${right},180 ${right},440 ${left},440`, "#c7c6b5")}
      ${[215, 255, 295, 335, 375, 415].map(y => line(160, y + 15, left, y) + line(right, y, 310, y + 15) + line(left, y, right, y)).join("")}
      ${polygon(`450,240 710,240 730,${north} 470,${north}`, "#919384")}
      ${polygon(`470,${south} 730,${south} 710,390 450,390`, "#747b6a")}
      ${polygon(`470,${north} 730,${north} 730,${south} 470,${south}`, "#c7c6b5")}
      ${[500, 540, 580, 620, 660, 700].map(x => line(x - 20, 240, x, north) + line(x, north, x, south) + line(x, south, x - 20, 390)).join("")}
      ${label("LEFT", 103, 300, 16)}${label("RIGHT", 355, 300, 16)}
      ${label("NORTH face", 585, 212, 16)}${label("SOUTH face", 585, 420, 16)}
      ${label("Cap between both faces", 400, 505, 20)}
      ${label("Construction example only — keep the scene’s materials, camera and footprints.", 400, 550, 17)}
      ${label("Never copy labels or background into the artwork.", 400, 578, 16)}
    </svg>`;
    await page.setContent(svg);
    await page.addStyleTag({ content: "body { margin: 0; }" });
    const destination = path.resolve(`resources/references/two-face-wall-${mode.id}.png`);
    await page.screenshot({ path: destination });
    console.log(destination);
  }
} finally { await browser.close(); }
