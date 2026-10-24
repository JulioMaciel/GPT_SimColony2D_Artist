import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { EvaluationProvider, summarizeEvaluationCalls, assertEvaluationOutput, snapshotEvaluationLibrary } from "../tools/evaluation-provider";
import { sanitizeProviderResponse, type Provider } from "../src/main/provider";
import { LibraryStore, hash, pngHeader } from "../src/main/library";
import { DEFAULT_WEIGHTS } from "../src/shared/art";

const options = () => ({ signal: new AbortController().signal });
const result = (id: string) => ({ responseId: id, text: "{}", usage: { input_tokens: 0, output_tokens: 2 }, imageUsage: {}, revisedPrompt: "" });
function fixture() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-paid-budget-"));
  return { folder, close: () => fs.rmSync(folder, { recursive: true, force: true }) };
}
test("budgets reserve every provider call, reuse saved results and keep repetitions distinct", async () => {
  const f = fixture(); let calls = 0;
  const provider: Provider = { async request() { return result(`response-${++calls}`); } };
  try {
    const evaluation = new EvaluationProvider(provider, f.folder, { images: 1, text: 2 });
    await evaluation.scoped("repeat-1").request(["same"], options());
    await evaluation.scoped("repeat-1").request(["same"], options());
    await evaluation.scoped("repeat-2").request(["same"], options());
    await assert.rejects(evaluation.scoped("repeat-3").request(["same"], options()), /budget exhausted/);
    await evaluation.scoped("image").request(["image"], { ...options(), image: true });
    await assert.rejects(evaluation.scoped("image-2").request([], { ...options(), image: true }), /budget exhausted/);
    assert.equal(calls, 3);
    const resumed = new EvaluationProvider(provider, f.folder, { images: 1, text: 2 });
    await resumed.scoped("repeat-2").request(["same"], options());
    assert.equal(calls, 3);
    const summary = summarizeEvaluationCalls(resumed.snapshot());
    assert.equal(summary.totals.requestCount, 3);
    assert.equal(summary.totals.responseUsage.inputTokens, 0);
    assert.throws(() => new EvaluationProvider(provider, f.folder, { images: 2, text: 2 }), /budgets or runtime changed/);
  } finally { f.close(); }
});

test("parallel correction checks can reserve independently and retain both call receipts", async () => {
  const f = fixture();
  let active = 0, maximumActive = 0, started = 0;
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => { release = resolve; });
  const provider: Provider = { async request() {
    active++; started++; maximumActive = Math.max(maximumActive, active);
    if (started === 2) release();
    await barrier;
    active--;
    return result(`parallel-${started}`);
  } };
  try {
    const evaluation = new EvaluationProvider(provider, f.folder, { images: 0, text: 2 });
    await Promise.all([
      evaluation.scoped("overview-check").request(["overview"], options()),
      evaluation.scoped("detail-check").request(["detail"], options()),
    ]);
    assert.equal(maximumActive, 2);
    const journal = evaluation.snapshot();
    assert.equal(journal.attempts.length, 2);
    assert.ok(journal.attempts.every((attempt: any) => attempt.status === "completed"));
    assert.deepEqual(new Set(journal.attempts.map((attempt: any) => attempt.scope)), new Set(["overview-check", "detail-check"]));
    assert.equal(summarizeEvaluationCalls(journal).text_calls, 2);
    const restarted = new EvaluationProvider(provider, f.folder, { images: 0, text: 2 });
    assert.equal(restarted.snapshot().attempts.length, 2);
  } finally { f.close(); }
});

test("a failed billed response preserves evidence and stops new spending after restart", async () => {
  const f = fixture(); let calls = 0;
  const provider: Provider = { async request(_input, opt) {
    calls++;
    opt.onResponseEvidence?.(sanitizeProviderResponse({ id: "failed-paid", status: "incomplete", usage: { input_tokens: 23 } }, 200));
    throw Error("incomplete");
  } };
  try {
    const evaluation = new EvaluationProvider(provider, f.folder, { images: 0, text: 2 });
    await assert.rejects(evaluation.scoped("one").request([], options()), /incomplete/);
    const resumed = new EvaluationProvider(provider, f.folder, { images: 0, text: 2 });
    await assert.rejects(resumed.scoped("two").request([], options()), /earlier evaluation call/);
    assert.equal(calls, 1);
    const summary = summarizeEvaluationCalls(resumed.snapshot());
    assert.equal(summary.text_calls, 1);
    assert.equal(summary.totals.responseUsage.inputTokens, 23);
    assert.equal(summary.totals.responseUsage.outputTokens, null);
  } finally { f.close(); }
});
test("interrupted sends and corrupt saved PNGs cannot trigger a silent rebill", async () => {
  const f = fixture(); let calls = 0;
  const provider: Provider = { async request() { calls++; return { ...result("image"), image: Buffer.from("saved-png") }; } };
  try {
    const evaluation = new EvaluationProvider(provider, f.folder, { images: 2, text: 0 });
    await evaluation.scoped("one").request([], { ...options(), image: true });
    const saved = evaluation.snapshot();
    fs.writeFileSync(path.join(f.folder, `${saved.attempts[0].key}.png`), "changed");
    await assert.rejects(evaluation.scoped("one").request([], { ...options(), image: true }), /PNG failed verification/);
    saved.attempts.push({ key: "interrupted", kind: "images", status: "started" });
    fs.writeFileSync(evaluation.file, JSON.stringify(saved));
    await assert.rejects(evaluation.scoped("two").request([], { ...options(), image: true }), /earlier evaluation call/);
    assert.equal(calls, 1);
  } finally { f.close(); }
});

test("nested and linked evaluation outputs cannot write into the production library", (context) => {
  const f = fixture();
  try {
    const source = path.join(f.folder, "source"); fs.mkdirSync(source);
    assert.throws(() => assertEvaluationOutput(source, source), /outside the production/);
    assert.throws(() => assertEvaluationOutput(source, path.join(source, "new", "output")), /outside the production/);
    assert.doesNotThrow(() => assertEvaluationOutput(source, path.join(f.folder, "separate")));
    const link = path.join(f.folder, "link");
    try { fs.symlinkSync(source, link, process.platform === "win32" ? "junction" : "dir"); }
    catch { context.diagnostic("Link creation unavailable; direct path checks passed"); return; }
    assert.throws(() => assertEvaluationOutput(source, path.join(link, "new")), /outside the production/);
  } finally { f.close(); }
});

test("an evaluation snapshot copies and verifies migrated frozen payloads without writing the source", () => {
  const f = fixture();
  const source = path.join(f.folder, "source"), destination = path.join(f.folder, "copy");
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(source, path.resolve("resources"), codec);
  try {
    const scene = store.createScene({ title: "Snapshot", brief: "A courtyard", tags: [], aspect: "1536x1024" });
    const job = store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", "Frozen artwork requirement. ".repeat(700), []);
    const file = path.join(source, "library.json"), bytes = fs.readFileSync(file);
    store.close();
    snapshotEvaluationLibrary(bytes, source, destination);
    const copied = new LibraryStore(destination, path.resolve("resources"), codec);
    try { assert.equal(copied.find("jobs", job.id).prompt, job.prompt); }
    finally { copied.close(); }
    assert.equal(hash(fs.readFileSync(file)), hash(bytes));
    const manifest = JSON.parse(bytes.toString());
    const ref = manifest.jobs[0]._frozen_payloads.prompt;
    fs.writeFileSync(path.join(source, ref.path), "damaged");
    assert.throws(() => snapshotEvaluationLibrary(bytes, source, path.join(f.folder, "damaged-copy")), /failed verification/);
  } finally { store.close(); f.close(); }
});
