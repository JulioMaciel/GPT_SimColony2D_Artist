import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createController } from "../tools/work-order.mjs";

function fixture(t, options = {}) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "simcolony-work-order-test-"));
  const root = path.join(temporary, "workspace");
  const receiptDir = path.join(temporary, "receipts");
  const statePath = path.join(root, "progress.json");
  fs.mkdirSync(root);
  const tasks = [
    { id: "A", card: "A.md", depends_on: [], hold: null },
    { id: "B", card: "B.md", depends_on: ["A"], hold: null },
    { id: "C", card: "C.md", depends_on: [], hold: "Needs a human selection." }
  ].map((task) => ({ ...task, status: "pending", owner: null, checkpoint: null, handoff: null, completion: null, call_caps: { text: 0, image: 0 } }));
  for (const task of tasks) fs.writeFileSync(path.join(root, task.card), "# " + task.id + "\n");
  fs.writeFileSync(statePath, JSON.stringify({ schema_version: 1, current: null, last_handoff: null, tasks }));
  let builds = 0;
  const builtSnapshots = [];
  const runPackage = ({ log }) => {
    builds++;
    builtSnapshots.push(fs.readFileSync(statePath, "utf8"));
    fs.writeFileSync(log, "Fake package " + builds);
    return options.packageExit?.(builds) ?? 0;
  };
  const settings = { root, statePath, receiptDir, runPackage };
  const controller = createController(settings);
  t.after(() => {
    const resolved = path.resolve(temporary);
    const expectedParent = path.resolve(os.tmpdir()) + path.sep;
    assert.ok(resolved.startsWith(expectedParent) && path.basename(resolved).startsWith("simcolony-work-order-test-"));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return { root, receiptDir, statePath, controller, settings, builtSnapshots, builds: () => builds,
    read: () => JSON.parse(fs.readFileSync(statePath, "utf8")),
    write: (value) => fs.writeFileSync(statePath, JSON.stringify(value)) };
}
const complete = (controller, owner = "chat-1") => controller.finish({
  owner, result: "complete", summary: "One deliverable verified.", checks: ["Offline checks passed."], files: ["A.md"]
});

test("read-only selection respects dependencies and claims exactly one task", (t) => {
  const f = fixture(t);
  const before = fs.readFileSync(f.statePath, "utf8");
  assert.equal(f.controller.snapshot().selected.id, "A");
  assert.equal(fs.readFileSync(f.statePath, "utf8"), before);
  assert.throws(() => f.controller.start({ owner: "chat-1", id: "B" }), /not ready/);
  f.controller.start({ owner: "chat-1" });
  assert.equal(f.controller.snapshot().selected.id, "A");
  assert.throws(() => f.controller.start({ owner: "chat-2" }), /claimed/);
  assert.throws(() => f.controller.start({ owner: "chat-1", id: "B" }), /Only the current/);
  assert.equal(f.read().tasks.filter((task) => task.status === "in_progress").length, 1);
});

test("a fresh agent can read exact saved steps; takeover preserves that checkpoint", (t) => {
  const f = fixture(t);
  f.controller.start({ owner: "chat-1" });
  f.controller.checkpoint({ owner: "chat-1", summary: "Resolver done; stale-version check remains.",
    next: ["Reproduce stale-version case in A.md.", "Run the focused check."] });
  const fresh = createController(f.settings);
  assert.deepEqual(fresh.snapshot().selected.checkpoint.next_steps,
    ["Reproduce stale-version case in A.md.", "Run the focused check."]);
  assert.throws(() => fresh.start({ owner: "chat-2" }), /takeover/);
  fresh.start({ owner: "chat-2", takeover: true });
  assert.equal(fresh.snapshot().current, "A");
  assert.equal(fresh.snapshot().selected.checkpoint.summary, "Resolver done; stale-version check remains.");
});

test("finish writes the handoff before packaging and successful receipt unlocks a dependent", (t) => {
  const f = fixture(t);
  f.controller.start({ owner: "chat-1" });
  const result = complete(f.controller);
  assert.equal(result.status, "complete");
  assert.equal(f.builds(), 1);
  assert.equal(fs.readFileSync(f.statePath, "utf8"), f.builtSnapshots[0], "No progress edit after the required build");
  assert.match(fs.readFileSync(path.join(f.root, result.handoff), "utf8"), /One deliverable verified/);
  assert.equal(f.controller.snapshot().selected.id, "B");
  assert.equal(f.controller.snapshot().current, null, "Finish never starts the next card");
});

test("paused work resumes before a fresh card and carries the last stopping point", (t) => {
  const f = fixture(t);
  f.controller.start({ owner: "chat-1" });
  f.controller.finish({ owner: "chat-1", result: "paused", summary: "One focused test remains.",
    checks: ["Earlier test passed."], next: ["Run the final stale-version test."] });
  assert.equal(f.controller.snapshot().action, "resume");
  assert.equal(f.controller.snapshot().selected.id, "A");
  assert.equal(f.controller.snapshot().selected.checkpoint.next_steps[0], "Run the final stale-version test.");
});

test("failed packaging prevents advancement and recovery builds without rewriting progress", (t) => {
  const f = fixture(t, { packageExit: (attempt) => attempt === 1 ? 7 : 0 });
  f.controller.start({ owner: "chat-1" });
  const result = complete(f.controller);
  assert.equal(result.package_exit, 7);
  assert.equal(f.controller.snapshot().action, "finish_packaging");
  assert.throws(() => f.controller.start({ owner: "chat-2" }), /pending package/);
  const before = fs.readFileSync(f.statePath, "utf8");
  assert.equal(f.controller.package().status, "complete");
  assert.equal(fs.readFileSync(f.statePath, "utf8"), before);
  assert.equal(f.controller.snapshot().selected.id, "B");
});

test("a missing or stale receipt cannot approve modified completion data", (t) => {
  const f = fixture(t);
  f.controller.start({ owner: "chat-1" });
  const result = complete(f.controller);
  const state = f.read();
  state.tasks[0].checkpoint.summary = "Different outcome after the build.";
  f.write(state);
  assert.equal(f.controller.snapshot().action, "finish_packaging");
  assert.throws(() => f.controller.start({ owner: "chat-2", id: "A" }), /takeover/);
  assert.equal(f.controller.start({ owner: "chat-1", id: "A" }).id, "A");
  assert.equal(fs.existsSync(result.receipt), true, "Original receipt retained");
});

test("blocked work does not unlock dependents and requires actual evidence to release", (t) => {
  const f = fixture(t);
  f.controller.start({ owner: "chat-1" });
  f.controller.finish({ owner: "chat-1", result: "blocked", summary: "Needs supplied source.",
    checks: ["Source is absent."], next: ["Obtain the exact source selection."] });
  assert.equal(f.controller.snapshot().action, "no_ready_task");
  assert.throws(() => f.controller.unblock({ id: "A", evidence: "missing.md", summary: "Supplied" }), /Missing artifact/);
  f.controller.unblock({ id: "A", evidence: "A.md", summary: "The source was explicitly supplied." });
  assert.equal(f.controller.snapshot().action, "resume");
  assert.equal(f.controller.snapshot().selected.id, "A");
});

test("holds survive dependency completion and cannot be bypassed with an explicit ID", (t) => {
  const f = fixture(t);
  f.controller.start({ owner: "chat-1" });
  complete(f.controller);
  assert.throws(() => f.controller.start({ owner: "chat-2", id: "C" }), /not ready/);
  f.controller.unblock({ id: "C", evidence: "C.md", summary: "Selected class recorded." });
  assert.equal(f.controller.start({ owner: "chat-2", id: "C" }).id, "C");
});

test("a budget overrun must remain recorded as blocked, never hidden as success", (t) => {
  const f = fixture(t);
  f.controller.start({ owner: "chat-1" });
  const record = { owner: "chat-1", summary: "Unexpected attempted call.", checks: ["Observed one text attempt."], textCalls: 1 };
  assert.throws(() => f.controller.finish({ ...record, result: "complete" }), /cap exceeded/);
  assert.equal(f.builds(), 0);
  f.controller.finish({ ...record, result: "blocked", next: ["Review the budget incident before any more calls."] });
  assert.equal(f.controller.snapshot().tasks[0].budget_exceeded, true);
  assert.equal(f.controller.snapshot().tasks[0].effective_status, "blocked");
  assert.equal(f.read().tasks[0].paid_calls.text, 1);
});

test("mutation locks exclude another operation and live locks cannot be removed", (t) => {
  const f = fixture(t);
  fs.mkdirSync(f.receiptDir);
  fs.writeFileSync(path.join(f.receiptDir, "mutation.lock"), JSON.stringify({ pid: process.pid }));
  assert.throws(() => f.controller.start({ owner: "chat-1" }), /Another progress operation/);
  assert.throws(() => f.controller.unlock(), /still exists/);
});

test("resuming a card cannot reset its recorded paid attempts", (t) => {
  const f = fixture(t);
  const state = f.read();
  state.tasks[0].call_caps.text = 5;
  f.write(state);
  f.controller.start({ owner: "chat-1" });
  f.controller.finish({ owner: "chat-1", result: "paused", summary: "Two attempts retained.",
    checks: ["Two text attempts accounted for."], textCalls: 2, next: ["Inspect saved responses before spending again."] });
  f.controller.start({ owner: "chat-2" });
  assert.throws(() => f.controller.finish({ owner: "chat-2", result: "complete", summary: "Done.",
    checks: ["Checks passed."], textCalls: 0 }), /cannot decrease/);
  assert.equal(f.read().tasks[0].paid_calls.text, 2);
});

test("invalid dependency cycles fail before a claim or package", (t) => {
  const f = fixture(t);
  const state = f.read();
  state.tasks[0].depends_on = ["B"];
  f.write(state);
  assert.throws(() => f.controller.start({ owner: "chat-1" }), /Dependency cycle/);
  assert.equal(f.builds(), 0);
});
