import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { prepareRuntimeProfile, resolveRuntimePaths } from "../src/main/app-paths";

function fixture(t: TestContext) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-paths-test-"));
  const repository = path.join(temporary, "repo");
  const appData = path.join(temporary, "appdata");
  fs.mkdirSync(path.join(repository, "desktop"), { recursive: true });
  fs.writeFileSync(path.join(repository, "desktop/package.json"), JSON.stringify({ name: "stronghold-art-studio" }));
  t.after(() => {
    const target = path.resolve(temporary);
    assert.equal(path.dirname(target), path.resolve(os.tmpdir()));
    assert.ok(path.basename(target).startsWith("stronghold-paths-test-"));
    fs.rmSync(target, { recursive: true, force: true });
  });
  return { repository, appData, paths: resolveRuntimePaths(path.join(repository, "desktop"), appData, {}) };
}

test("development and unpacked builds share persistent paths outside build output", (t) => {
  const f = fixture(t);
  const unpacked = resolveRuntimePaths(path.join(f.repository, "build/win-unpacked/resources/app.asar"), f.appData, {});
  const previousOutput = resolveRuntimePaths(path.join(f.repository, "desktop/release/win-unpacked/resources/app.asar"), f.appData, {});
  assert.deepEqual(unpacked, f.paths);
  assert.deepEqual(previousOutput, f.paths);
  assert.equal(unpacked.profileRoot, path.join(f.repository, "data/profile"));
  assert.equal(unpacked.defaultLibraryPath, path.join(f.repository, "data/library"));
  assert.equal(path.relative(path.join(f.repository, "build"), unpacked.profileRoot).split(path.sep)[0], "..");
});

test("an explicit checkout root is validated and missing checkouts never create misplaced data", (t) => {
  const f = fixture(t);
  assert.deepEqual(resolveRuntimePaths(path.join(f.appData, "app.asar"), f.appData, { STUDIO_REPO_ROOT: f.repository }), f.paths);
  assert.throws(() => resolveRuntimePaths(f.appData, f.appData, {}), /checkout could not be found/);
  assert.throws(() => resolveRuntimePaths(f.repository, f.appData, { STUDIO_REPO_ROOT: f.appData }), /checkout could not be found/);
  assert.equal(fs.existsSync(f.appData), false);
});

test("test profiles stay isolated and never import the real settings or credentials", (t) => {
  const f = fixture(t);
  fs.mkdirSync(f.paths.legacyProfileRoot, { recursive: true });
  fs.writeFileSync(path.join(f.paths.legacyProfileRoot, "api-key.encrypted"), "legacy-ciphertext");
  const isolated = resolveRuntimePaths(f.repository, f.appData, { STUDIO_DATA_DIR: path.join(f.appData, "test-profile") });
  assert.equal(prepareRuntimeProfile(isolated), false);
  assert.equal(isolated.defaultLibraryPath, path.join(isolated.profileRoot, "library"));
  assert.equal(fs.existsSync(path.join(isolated.profileRoot, "api-key.encrypted")), false);
  assert.equal(fs.existsSync(f.paths.profileRoot), false);
});

test("first migration copies preferences, encrypted key and encryption context together, preserving the original", (t) => {
  const f = fixture(t);
  const saved = {
    "settings.json": JSON.stringify({ libraryPath: f.paths.defaultLibraryPath, weights: { shading: 44 } }),
    "api-key.encrypted": "saved-ciphertext",
    "Local State": JSON.stringify({ os_crypt: { encrypted_key: "saved-context" } }),
    "Local Storage/leveldb/preferences": "control order and review position",
    "libraries/old/library.json": "historical work",
  };
  for (const [name, value] of Object.entries(saved)) {
    const file = path.join(f.paths.legacyProfileRoot, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  }
  fs.writeFileSync(path.join(f.paths.legacyProfileRoot, "DevToolsActivePort"), "stale-port");
  assert.equal(prepareRuntimeProfile(f.paths), true);
  for (const [name, value] of Object.entries(saved)) {
    assert.equal(fs.readFileSync(path.join(f.paths.profileRoot, name), "utf8"), value);
    assert.equal(fs.readFileSync(path.join(f.paths.legacyProfileRoot, name), "utf8"), value);
  }
  assert.equal(fs.existsSync(path.join(f.paths.profileRoot, "DevToolsActivePort")), false);
  assert.equal(fs.existsSync(path.join(f.paths.profileRoot, "repo-profile-migration.json")), true);
  assert.equal(fs.existsSync(f.paths.defaultLibraryPath), false, "Migration must not create or change the active library");
});

test("subsequent launches preserve newer repo preferences instead of recopying AppData", (t) => {
  const f = fixture(t);
  fs.mkdirSync(f.paths.legacyProfileRoot, { recursive: true });
  fs.writeFileSync(path.join(f.paths.legacyProfileRoot, "settings.json"), "old settings");
  prepareRuntimeProfile(f.paths);
  const settings = path.join(f.paths.profileRoot, "settings.json");
  fs.writeFileSync(settings, "new settings");
  assert.equal(prepareRuntimeProfile(f.paths), false);
  assert.equal(fs.readFileSync(settings, "utf8"), "new settings");
});

test("a failed copy never publishes a partial profile or replaces the original", (t) => {
  const f = fixture(t);
  fs.mkdirSync(f.paths.legacyProfileRoot, { recursive: true });
  fs.writeFileSync(path.join(f.paths.legacyProfileRoot, "settings.json"), "original settings");
  t.mock.method(fs, "cpSync", () => { throw Error("Copy interrupted"); });
  assert.throws(() => prepareRuntimeProfile(f.paths), /Copy interrupted/);
  assert.equal(fs.existsSync(f.paths.profileRoot), false);
  assert.equal(fs.readFileSync(path.join(f.paths.legacyProfileRoot, "settings.json"), "utf8"), "original settings");
  t.mock.restoreAll();
  assert.equal(prepareRuntimeProfile(f.paths), true);
});
