import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const executable = path.join(repositoryRoot, "build/win-unpacked/Stronghold Art Studio Next.exe");
if (!fs.existsSync(executable)) throw Error("The app has not been built. Run Rebuild Studio.cmd from the repository first.");
const env = { ...process.env, STUDIO_REPO_ROOT: repositoryRoot };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(executable, process.argv.slice(2), {
  cwd: repositoryRoot,
  env,
  detached: true,
  windowsHide: false,
  stdio: "ignore",
});
await new Promise((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
child.unref();
