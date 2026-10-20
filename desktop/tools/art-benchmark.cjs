const { app, safeStorage, nativeImage } = require("electron");
const { require: tsxRequire } = require("tsx/cjs/api");
const path = require("node:path");
app.setPath("userData", path.join(app.getPath("appData"), "Stronghold Art Studio Next"));
app.whenReady().then(async () => {
  await tsxRequire("./art-benchmark.ts", __filename).main({ app, safeStorage, nativeImage });
  app.quit();
}).catch((error) => { process.stderr.write(String(error.message || error).replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]") + "\n"); app.exit(1); });
