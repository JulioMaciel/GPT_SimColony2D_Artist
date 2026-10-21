import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { atomicJson, hash } from "../src/main/library";

/** Read historical code from Git; never reset the working tree or execute its provider. */
export function loadHistoricalComposer(ref: string, folder: string) {
  if (!/^[a-f0-9]{7,40}$/.test(ref)) throw Error("Use an explicit historical commit hash");
  const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const git = (args: string[]) => execFileSync("git", args, { cwd: repository, windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
  const commit = git(["rev-parse", "--verify", `${ref}^{commit}`]).toString().trim();
  const root = path.join(folder, commit);
  const files = git(["ls-tree", "-r", "--name-only", commit, "--", "desktop/src"]).toString().trim().split(/\r?\n/).filter((file) => file.endsWith(".ts"));
  assertSources(files);
  const digests: Record<string, string> = {};
  for (const file of files) {
    const bytes = git(["show", `${commit}:${file}`]);
    const destination = path.join(root, file);
    if (fs.existsSync(destination) && hash(fs.readFileSync(destination)) !== hash(bytes)) throw Error("A frozen historical source changed; use a new output folder");
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    if (!fs.existsSync(destination)) fs.writeFileSync(destination, bytes, { flag: "wx" });
    digests[file] = hash(bytes);
  }
  const controls = ["desktop/src/shared/art.ts", "desktop/src/shared/direction-parameters.ts", "desktop/src/main/direction-parameters.ts"];
  const provenance = { commit, files: digests, control_contract_sha256: hash(JSON.stringify(controls.map((file) => [file, digests[file]]))) };
  atomicJson(path.join(root, "source-manifest.json"), provenance);
  const { require: load } = createRequire(import.meta.url)("tsx/cjs/api");
  const studio = load(path.join(root, "desktop/src/main/studio.ts"), fileURLToPath(import.meta.url));
  const prompts = load(path.join(root, "desktop/src/main/prompts.ts"), fileURLToPath(import.meta.url));
  return { Studio: studio.Studio, generationInstructions: prompts.GENERATION_INSTRUCTIONS, provenance };
}

function assertSources(files: string[]) {
  if (!files.includes("desktop/src/main/studio.ts")) throw Error("Historical composer source is missing");
}
