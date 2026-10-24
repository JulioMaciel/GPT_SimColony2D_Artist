import fs from "node:fs";
import path from "node:path";

export interface RuntimePaths {
  repositoryRoot: string;
  profileRoot: string;
  defaultLibraryPath: string;
  legacyProfileRoot: string;
  isolated: boolean;
}

function findRepository(start: string): string | undefined {
  let folder = path.resolve(start);
  for (;;) {
    const manifest = path.join(folder, "desktop", "package.json");
    if (fs.existsSync(manifest)) {
      try {
        if (JSON.parse(fs.readFileSync(manifest, "utf8")).name === "stronghold-art-studio") return folder;
      } catch { /* Continue looking for the actual checkout. */ }
    }
    const parent = path.dirname(folder);
    if (parent === folder) return undefined;
    folder = parent;
  }
}

export function resolveRuntimePaths(appPath: string, appData: string, env: NodeJS.ProcessEnv = process.env): RuntimePaths {
  const requestedRoot = env.STUDIO_REPO_ROOT && path.resolve(env.STUDIO_REPO_ROOT);
  const repositoryRoot = requestedRoot
    ? findRepository(requestedRoot) === requestedRoot ? requestedRoot : undefined
    : findRepository(appPath) || (env.PORTABLE_EXECUTABLE_DIR ? findRepository(env.PORTABLE_EXECUTABLE_DIR) : undefined);
  if (!repositoryRoot) throw Error("The studio checkout could not be found. Start the app with Start Studio.cmd in the repository.");
  const isolated = !!env.STUDIO_DATA_DIR;
  const profileRoot = isolated ? path.resolve(env.STUDIO_DATA_DIR!) : path.join(repositoryRoot, "data", "profile");
  return {
    repositoryRoot,
    profileRoot,
    defaultLibraryPath: isolated ? path.join(profileRoot, "library") : path.join(repositoryRoot, "data", "library"),
    legacyProfileRoot: path.join(appData, "Stronghold Art Studio Next"),
    isolated,
  };
}

/** Publish the copied profile only after its settings and encryption context are together. */
export function prepareRuntimeProfile(paths: RuntimePaths): boolean {
  if (fs.existsSync(paths.profileRoot)) return false;
  fs.mkdirSync(path.dirname(paths.profileRoot), { recursive: true });
  if (paths.isolated || !fs.existsSync(paths.legacyProfileRoot)) {
    fs.mkdirSync(paths.profileRoot, { recursive: true });
    return false;
  }
  const stagingRoot = fs.mkdtempSync(path.join(path.dirname(paths.profileRoot), ".profile-migration-"));
  const staging = path.join(stagingRoot, "profile");
  // Keep the original profile as a recovery copy. Stale process/debugging locks are not preferences.
  const transient = new Set(["SingletonLock", "SingletonCookie", "SingletonSocket", "DevToolsActivePort"]);
  fs.cpSync(paths.legacyProfileRoot, staging, {
    recursive: true,
    force: false,
    errorOnExist: true,
    filter: (file) => !transient.has(path.basename(file)),
  });
  fs.writeFileSync(path.join(staging, "repo-profile-migration.json"), JSON.stringify({
    version: 1, source: paths.legacyProfileRoot, destination: paths.profileRoot, copied_at: new Date().toISOString(),
  }, null, 2), { flag: "wx" });
  fs.renameSync(staging, paths.profileRoot);
  fs.rmdirSync(stagingRoot);
  return true;
}

export function studioProfilePath(app: { getAppPath(): string; getPath(name: "appData"): string }): string {
  const paths = resolveRuntimePaths(app.getAppPath(), app.getPath("appData"));
  prepareRuntimeProfile(paths);
  return paths.profileRoot;
}
