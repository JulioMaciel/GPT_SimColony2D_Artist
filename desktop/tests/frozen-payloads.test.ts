import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { learningHistory, learningRevisionChain } from "../src/main/learning";
import { LibraryStore, hash, loadFrozenPayload, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import type { Provider, ProviderResult } from "../src/main/provider";
import { writeFrozenPayloadProfile } from "../tools/frozen-payload-report";

const resources = path.resolve("resources");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
const codec: ImageCodec = { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-frozen-test-"));
const basePrompt = (length = 70_000) => `Frozen prompt ${"keep the stone walls and central courtyard. ".repeat(Math.ceil(length / 44))}`;
const promptStructure = (text = basePrompt()) => ({ version: 3 as const, developer_policy: "Follow the frozen developer policy.", user_content: text,
  stable_input_hash: hash(Buffer.from(text)) });
function result(image?: Buffer): ProviderResult {
  return { responseId: "mock-response", text: "", usage: { input_tokens: 12, output_tokens: 3 },
    imageUsage: {}, revisedPrompt: "", ...(image ? { image } : {}) };
}
function makeStore(root: string, hooks?: ConstructorParameters<typeof LibraryStore>[3]) {
  return new LibraryStore(root, resources, codec, hooks);
}
function makeJob(store: LibraryStore, prompt = basePrompt()) {
  const scene = store.createScene({ title: "Profile scene", brief: "Stone keep", tags: ["keep"], aspect: "1536x1024" });
  return store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", prompt, [], [], "", "", [], undefined, "edit", undefined, promptStructure(prompt));
}
function writeLegacyManifest(store: LibraryStore, root: string) {
  const value = structuredClone(store.data) as Record<string, unknown>;
  value.schema_version = 4;
  delete value.frozen_payload_storage_version;
  for (const collection of ["scenes", "revisions", "jobs", "guides", "feedback", "references", "annotations", "refinement_drafts", "style_sessions", "learn_sessions"]) {
    for (const record of (value[collection] as Record<string, unknown>[] || [])) delete record._frozen_payloads;
  }
  fs.writeFileSync(path.join(root, "library.json"), JSON.stringify(value, null, 2));
  return hash(fs.readFileSync(path.join(root, "library.json")));
}
function copyTree(source: string, target: string) {
  fs.cpSync(source, target, { recursive: true, filter: (file) => {
    const name = path.basename(file);
    if (name.startsWith(".electron-library.lock") || name.endsWith(".tmp")) return false;
    try { return !fs.lstatSync(file).isSymbolicLink(); } catch { return false; }
  } });
}

test("large reference-learning conversations and requests reopen as verified arrays without backup recovery", (context) => {
  const root = temp();
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const library = path.join(root, "library");
  let store = makeStore(library);
  const messages = [{ role: "user", text: basePrompt() }];
  const requests = [{ id: "historical-request", prompt: basePrompt() }];
  store.commit((data) => data.learn_sessions.push({ id: "large-learning", created_at: "2026-10-20T00:00:00Z",
    reference_path: "reference.png", status: "ready", messages, requests } as never));
  writeLegacyManifest(store, library);
  store.close();
  store = makeStore(library);
  store.migrateFrozenPayloads();
  store.close();
  store = makeStore(library);
  assert.equal(store.data.frozen_payload_storage_version, 1);
  assert.deepEqual(store.data.learn_sessions[0].messages, messages);
  assert.deepEqual(store.data.learn_sessions[0].requests, requests);
  store.commit(() => undefined);
  store.close();
  assert.equal(fs.readdirSync(library).some((name) => name.includes(".damaged-")), false);

  const manifestFile = path.join(library, "library.json");
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  const ref = manifest.learn_sessions[0]._frozen_payloads.messages;
  const invalid = Buffer.from(JSON.stringify({ invalid: "not an array" }));
  const digest = hash(invalid);
  ref.path = ref.path.replace(ref.sha256, digest); ref.sha256 = digest; ref.bytes = invalid.length;
  fs.writeFileSync(path.join(library, ref.path), invalid);
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  fs.rmSync(manifestFile + ".bak");
  assert.throws(() => makeStore(library), /messages payload must contain an array/);
});

test("external frozen payloads survive copy, retry, learning history and revision export", async (context) => {
  const root = temp();
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let store = makeStore(path.join(root, "library"));
  const job = makeJob(store);
  const jobId = job.id;
  let firstInput = "";
  const failing: Provider = { async request(input) { firstInput = JSON.stringify(input); throw Error("mocked retryable failure"); } };
  const firstStudio = new Studio(store, failing, () => {}, () => {});
  firstStudio.runJob(jobId);
  await firstStudio.pending;
  assert.equal(store.find("jobs", jobId).state, "generation_failed");
  const reviewPrompt = "Assessment evidence. ".repeat(2_000);
  store.commit(() => {
    job.correction_review = { id: "review-current", created_at: "2026-10-20T00:00:00Z", status: "needs_changes", corrections: [],
      assessments: [{ id: "assessment-current", created_at: "2026-10-20T00:00:00Z", pass: "overview", status: "needs_changes", corrections: [], prompt: reviewPrompt }] } as never;
    job.correction_review_runs = [structuredClone(job.correction_review)];
  });
  writeLegacyManifest(store, path.join(root, "library"));
  store.close();

  store = makeStore(path.join(root, "library"));
  assert.equal(store.data.schema_version, 4);
  const originalPrompt = store.find("jobs", jobId).prompt;
  const beforeMigration = (JSON.parse(fs.readFileSync(path.join(root, "library", "library.json"), "utf8")) as { jobs: Record<string, unknown>[] }).jobs.find((item) => item.id === jobId)!;
  assert.equal(Object.hasOwn(beforeMigration, "prompt"), true);
  const migration = store.migrateFrozenPayloads();
  assert.ok(migration.externalized_count >= 3);
  const manifestPath = path.join(root, "library", "library.json");
  const compactJob = (JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { jobs: Record<string, unknown>[] }).jobs.find((item) => item.id === jobId)!;
  assert.equal(Object.hasOwn(compactJob, "prompt"), false);
  assert.equal((compactJob._frozen_payloads as Record<string, { path: string }>).prompt.path, `jobs/${jobId}/prompt.txt`);
  assert.equal(loadFrozenPayload<string>(store.find("jobs", jobId), "prompt"), originalPrompt);
  store.close();

  const copied = path.join(root, "copy");
  copyTree(path.join(root, "library"), copied);
  store = makeStore(copied);
  const loadedJob = store.find("jobs", jobId);
  assert.equal(loadedJob.prompt, originalPrompt);
  assert.equal((loadedJob.correction_review as { assessments: { prompt: string }[] }).assessments[0].prompt, reviewPrompt);
  store.commit(() => undefined);
  const compactAgain = (JSON.parse(fs.readFileSync(path.join(copied, "library.json"), "utf8")) as { jobs: Record<string, unknown>[] }).jobs.find((item) => item.id === jobId)!;
  assert.equal(Object.hasOwn(compactAgain, "prompt"), false);
  assert.equal(loadedJob.prompt, originalPrompt);
  const captured: string[] = [];
  const succeeding: Provider = { async request(input) { captured.push(JSON.stringify(input)); return result(png); } };
  const retry = new Studio(store, succeeding, () => {}, () => {});
  retry.runJob(jobId);
  await retry.pending;
  assert.equal(captured[0], firstInput);
  const revision = store.find("revisions", loadedJob.result_revision_id);
  assert.equal(revision.prompt, originalPrompt);
  const feedback = store.decide(revision.id, "accepted", 8);
  store.commit(() => {
    (feedback as Record<string, unknown>).guide_learning_runs = [{ id: "learn-run", status: "completed", prompt: reviewPrompt,
      history: [{ frozen_request: loadedJob.prompt_structure, image_sha256: revision.sha256 }] }];
  });
  const chain = learningRevisionChain(store.data, revision.id).revisions;
  const historyBefore = learningHistory(store.data, chain, revision.id);
  const copiedHash = revision.sha256;
  const exported = store.exportRevision(revision.id, path.join(copied, "export.png"));
  assert.equal(fs.readFileSync(exported.replace(/\.png$/i, ".prompt.txt"), "utf8"), originalPrompt);
  store.close();

  store = makeStore(copied);
  const reopenedRevision = store.find("revisions", revision.id);
  assert.equal(reopenedRevision.sha256, copiedHash);
  assert.deepEqual(learningHistory(store.data, learningRevisionChain(store.data, revision.id).revisions, revision.id), historyBefore);
  assert.equal((store.find("feedback", feedback.id) as Record<string, unknown>).guide_learning_runs instanceof Array, true);
  store.close();
});

test("legacy storage profiling migrates only a copied library, reports measurements and restores from its preimage", (context) => {
  const root = temp();
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, "source");
  let store = makeStore(source);
  const job = makeJob(store, basePrompt(140_000));
  const sourceHash = writeLegacyManifest(store, source);
  store.close();
  const output = path.join(root, "profile-output");
  const profile = writeFrozenPayloadProfile(source, output, resources);
  assert.equal(profile.report.source.sha256, sourceHash);
  assert.equal(profile.report.source.unchanged, true);
  assert.equal(profile.report.measured_target.met, true);
  assert.ok(Number(profile.report.before.manifest_bytes) > Number(profile.report.after.manifest_bytes));
  assert.ok(Number((profile.report.measurements as { before_open_ms: number }).before_open_ms) >= 0);
  const migratedRoot = path.join(output, "migrated-library");
  assert.ok(fs.existsSync(path.join(migratedRoot, "library.json.pre-frozen-payload-migration")));
  store = makeStore(migratedRoot);
  assert.equal(store.find("jobs", job.id).prompt, job.prompt);
  const restored = store.restoreFrozenPayloadMigration();
  assert.ok(restored.restored_sha256);
  assert.equal(fs.existsSync(path.join(migratedRoot, "library.json.post-frozen-payload-migration")), true);
  assert.equal(store.find("jobs", job.id).prompt, job.prompt);
  const restoredManifest = JSON.parse(fs.readFileSync(path.join(migratedRoot, "library.json"), "utf8")) as { jobs: Record<string, unknown>[] };
  assert.equal(Object.hasOwn(restoredManifest.jobs.find((item) => item.id === job.id)!, "_frozen_payloads"), false);
  store.close();
});

test("failed payload writes, manifest replacement and competing writes preserve the old commit", (context) => {
  const root = temp();
  context.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const payloadRoot = path.join(root, "payload-interruption");
  let failPayload = false;
  let store = makeStore(payloadRoot, { beforePayloadReplace: () => { if (failPayload) throw Error("simulated interrupted payload write"); } });
  const scene = store.createScene({ title: "Old", brief: "Old", tags: [], aspect: "1024x1024" });
  const before = hash(fs.readFileSync(path.join(payloadRoot, "library.json")));
  failPayload = true;
  assert.throws(() => store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", basePrompt(), [], [], "", "", [], undefined, "edit", undefined, promptStructure()), /interrupted payload/);
  assert.equal(hash(fs.readFileSync(path.join(payloadRoot, "library.json"))), before);
  assert.equal(store.data.jobs.length, 0);
  store.close();

  const manifestRoot = path.join(root, "manifest-interruption");
  let failManifest = false;
  store = makeStore(manifestRoot, { beforeManifestReplace: () => { if (failManifest) throw Error("simulated interrupted manifest replacement"); } });
  const manifestScene = store.createScene({ title: "Old", brief: "Old", tags: [], aspect: "1024x1024" });
  const manifestBefore = hash(fs.readFileSync(path.join(manifestRoot, "library.json")));
  failManifest = true;
  assert.throws(() => store.prepare(manifestScene.id, "", DEFAULT_WEIGHTS, "", basePrompt(), [], [], "", "", [], undefined, "edit", undefined, promptStructure()), /manifest replacement/);
  assert.equal(hash(fs.readFileSync(path.join(manifestRoot, "library.json"))), manifestBefore);
  store.close();

  const competingRoot = path.join(root, "competing-write");
  let armed = false, didCompete = false;
  store = makeStore(competingRoot, { afterPayloadsStaged: () => {
    if (armed && !didCompete) { didCompete = true; fs.writeFileSync(path.join(competingRoot, "library.json"), "external writer"); }
  } });
  const competingScene = store.createScene({ title: "Old", brief: "Old", tags: [], aspect: "1024x1024" });
  armed = true;
  assert.throws(() => store.prepare(competingScene.id, "", DEFAULT_WEIGHTS, "", basePrompt(), [], [], "", "", [], undefined, "edit", undefined, promptStructure()), /changed this library while the save was being prepared/);
  assert.equal(fs.readFileSync(path.join(competingRoot, "library.json"), "utf8"), "external writer");
  store.close();
});

test("missing, corrupt and escaping payload references recover from the pre-migration backup", (context) => {
  for (const failure of ["missing", "corrupt", "escaping"] as const) {
    const root = temp();
    context.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const libraryRoot = path.join(root, "library");
    let store = makeStore(libraryRoot);
    const job = makeJob(store, basePrompt(50_000));
    writeLegacyManifest(store, libraryRoot);
    store.close();
    store = makeStore(libraryRoot);
    const expected = store.find("jobs", job.id).prompt;
    store.migrateFrozenPayloads();
    store.close();
    const rawPath = path.join(libraryRoot, "library.json");
    const manifest = JSON.parse(fs.readFileSync(rawPath, "utf8")) as { jobs: Record<string, unknown>[] };
    const savedJob = manifest.jobs.find((item) => item.id === job.id)!;
    const ref = (savedJob._frozen_payloads as Record<string, { path: string; sha256: string }>).prompt;
    if (failure === "escaping") {
      (savedJob._frozen_payloads as Record<string, { path: string }>).prompt.path = "../../outside.json";
      fs.writeFileSync(rawPath, JSON.stringify(manifest, null, 2));
    } else {
      const payload = path.join(libraryRoot, ref.path);
      if (failure === "missing") fs.rmSync(payload);
      else fs.writeFileSync(payload, "corrupt");
    }
    store = makeStore(libraryRoot);
    assert.equal(store.find("jobs", job.id).prompt, expected);
    assert.ok(fs.readdirSync(libraryRoot).some((name) => name.includes("damaged-")));
    store.close();
  }
});
