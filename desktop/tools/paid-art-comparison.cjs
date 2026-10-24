const { app, safeStorage, nativeImage } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { require: tsxRequire } = require("tsx/cjs/api");
const { studioProfilePath } = tsxRequire("../src/main/app-paths.ts", __filename);
// safeStorage uses the studio's Chromium profile key on Windows.
// No windows or settings-writing application code are loaded by this runner.
app.setPath("userData", studioProfilePath(app));
app.whenReady().then(async () => {
  const { main } = tsxRequire("./paid-art-comparison.ts", __filename);
  await main({ app, safeStorage, nativeImage });
  app.quit();
}).catch((error) => {
  process.stderr.write(String(error?.stack || error).replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]") + "\n");
  app.exit(1);
});
