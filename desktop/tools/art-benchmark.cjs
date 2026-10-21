const { app, safeStorage, nativeImage } = require("electron");
const { require: tsxRequire } = require("tsx/cjs/api");
const path = require("node:path");
const runtime = path.join(require("node:os").tmpdir(), `stronghold-evaluation-${require("node:crypto").randomUUID()}`);
require("node:fs").mkdirSync(runtime, { recursive: true });
app.setPath("userData", runtime);
app.whenReady().then(async () => {
  const entry = process.argv.includes("--highlight") ? "./highlight-benchmark.ts" : "./art-benchmark.ts";
  await tsxRequire(entry, __filename).main({ app, safeStorage, nativeImage });
  app.quit();
}).catch((error) => { process.stderr.write(String(error.message || error).replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]") + "\n"); app.exit(1); });
