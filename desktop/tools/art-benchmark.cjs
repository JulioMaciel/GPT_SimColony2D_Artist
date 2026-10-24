const { app, safeStorage, nativeImage } = require("electron");
const { require: tsxRequire } = require("tsx/cjs/api");
const { studioProfilePath } = tsxRequire("../src/main/app-paths.ts", __filename);
const path = require("node:path");
const fs = require("node:fs");
const runtime = path.join(require("node:os").tmpdir(), `stronghold-evaluation-${require("node:crypto").randomUUID()}`);
fs.mkdirSync(runtime, { recursive: true });
// Windows safeStorage needs the same encrypted Chromium key. Copy only that
// context, never the plaintext API key or the user's browsing/session profile.
const profile = studioProfilePath(app);
const paid = process.argv.some((arg) => ["--run-paid", "--review-paid", "--growth-paid", "--verify-key"].includes(arg));
if (process.platform === "win32" && paid && !process.env.OPENAI_API_KEY?.trim()) {
  const state = JSON.parse(fs.readFileSync(path.join(profile, "Local State"), "utf8"));
  if (!state.os_crypt || typeof state.os_crypt !== "object") throw Error("The saved encryption context is unavailable.");
  fs.writeFileSync(path.join(runtime, "Local State"), JSON.stringify({ os_crypt: state.os_crypt }));
}
app.setPath("userData", runtime);
app.whenReady().then(async () => {
  if (process.argv.includes("--verify-key")) {
    const key = process.env.OPENAI_API_KEY?.trim() || safeStorage.decryptString(fs.readFileSync(path.join(profile, "api-key.encrypted")));
    if (!key) throw Error("No saved API key is available.");
    process.stdout.write("Saved key access verified; no provider call was made.\n");
    app.quit(); return;
  }
  const entry = process.argv.includes("--learning-proof") ? "./learning-proof.ts"
    : process.argv.includes("--highlight") ? "./highlight-benchmark.ts" : "./art-benchmark.ts";
  await tsxRequire(entry, __filename).main({ app, safeStorage, nativeImage });
  app.quit();
}).catch((error) => { process.stderr.write(String(error.message || error).replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]") + "\n"); app.exit(1); });
