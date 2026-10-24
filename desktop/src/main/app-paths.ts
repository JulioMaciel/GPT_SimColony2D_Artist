import fs from "node:fs";
import path from "node:path";

export interface RuntimePaths {
  repositoryRoot: string;
  profileRoot: string;
  defaultLibraryPath: string;
  legacyProfileRoot: string;
  isolated: boolean;
}

/** Keep checkout-owned library paths portable when preferences are synchronized. */
export function persistedLibraryPath(libraryPath: string, repositoryRoot: string): string {
  const absoluteLibraryPath = path.resolve(libraryPath);
  const relative = path.relative(path.resolve(repositoryRoot), absoluteLibraryPath);
  if (!relative) return ".";
  if (path.isAbsolute(relative) || relative === ".." || relative.startsWith(`..${path.sep}`))
    return absoluteLibraryPath;
  return relative.split(path.sep).join("/");
}

/** Resolve a synchronized relative library path against this checkout. */
export function resolveLibraryPath(value: unknown, repositoryRoot: string, defaultPath: string): string {
  if (typeof value !== "string" || !value.trim()) return defaultPath;
  return path.isAbsolute(value) ? path.resolve(value) : path.resolve(repositoryRoot, value);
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
  if (fs.existsSync(paths.profileRoot)) {
    // A synchronized settings.json creates this folder in a fresh checkout. If the
    // previous local profile exists, bring over only its machine-local key context.
    if (paths.isolated || !fs.existsSync(paths.legacyProfileRoot)) return false;
    const marker = path.join(paths.profileRoot, "repo-profile-migration.json");
    if (fs.existsSync(marker)) return false;
    const legacyKey = path.join(paths.legacyProfileRoot, "api-key.encrypted"),
      localKey = path.join(paths.profileRoot, "api-key.encrypted");
    if (!fs.existsSync(localKey) && fs.existsSync(legacyKey)) {
      fs.copyFileSync(legacyKey, localKey);
      const legacyState = path.join(paths.legacyProfileRoot, "Local State");
      if (fs.existsSync(legacyState))
        fs.copyFileSync(legacyState, path.join(paths.profileRoot, "Local State"));
    }
    fs.writeFileSync(marker, JSON.stringify({
      version: 1, source: paths.legacyProfileRoot, destination: paths.profileRoot,
      copied_at: new Date().toISOString(), synchronized_settings_preserved: true,
    }, null, 2), { flag: "wx" });
    return true;
  }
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
