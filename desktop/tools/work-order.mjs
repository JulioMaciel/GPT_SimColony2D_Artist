import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const digest = (value) => crypto.createHash("sha256").update(value).digest("hex");
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = file + "." + crypto.randomUUID() + ".tmp";
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(temporary, file);
};
const requireText = (value, label) => {
  if (typeof value !== "string" || !value.trim()) throw Error(label + " is required.");
  return value.trim();
};

export function createController(options = {}) {
  const root = path.resolve(options.root || fileURLToPath(new URL("../..", import.meta.url)));
  const statePath = options.statePath || path.join(root, "desktop/docs/work-orders-2026-10-21/progress.json");
  const receiptDir = options.receiptDir || path.join(os.homedir(), ".codex", "work-order-receipts", digest(root.toLowerCase()).slice(0, 12));
  const lockPath = path.join(receiptDir, "mutation.lock");
  const relative = (file) => path.relative(root, file).replaceAll("\\", "/");
  const resolveArtifact = (file) => {
    const resolved = path.resolve(root, requireText(file, "Artifact path"));
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw Error("Missing artifact: " + resolved);
    return resolved;
  };
  function load() {
    const state = readJson(statePath);
    if (state.schema_version !== 1 || !Array.isArray(state.tasks)) throw Error("Unsupported progress schema.");
    const ids = new Set(state.tasks.map((task) => task.id));
    if (ids.size !== state.tasks.length) throw Error("Duplicate work-order IDs.");
    const allowed = new Set(["pending", "in_progress", "paused", "blocked", "awaiting_package", "discarded"]);
    for (const task of state.tasks) {
      if (!allowed.has(task.status) || !Array.isArray(task.depends_on)) throw Error("Invalid task: " + task.id);
      for (const id of task.depends_on) if (!ids.has(id)) throw Error("Missing dependency: " + id);
    }
    function visit(id, ancestors = []) {
      if (ancestors.includes(id)) throw Error("Dependency cycle: " + ancestors.concat(id).join(" -> "));
      for (const dependency of state.tasks.find((task) => task.id === id).depends_on) visit(dependency, ancestors.concat(id));
    }
    for (const id of ids) visit(id);
    const active = state.tasks.filter((task) => task.status === "in_progress");
    if (active.length > 1 || (state.current ? active.length !== 1 || active[0].id !== state.current : active.length !== 0)) {
      throw Error("Current claim and task statuses disagree; reconcile progress before editing.");
    }
    return state;
  }
  function status(task) {
    if (task.status !== "awaiting_package") return task.status;
    const completion = task.completion;
    if (!completion || !["complete", "paused", "blocked"].includes(completion.outcome)) throw Error("Invalid completion: " + task.id);
    const expectedReceipt = path.join(receiptDir, completion.attempt + ".json");
    if (path.resolve(completion.receipt) !== expectedReceipt) throw Error("Unexpected package receipt location.");
    if (!fs.existsSync(expectedReceipt)) return "needs_package";
    const receipt = readJson(expectedReceipt);
    return receipt.attempt === completion.attempt && receipt.task_sha256 === digest(JSON.stringify(task)) && receipt.exit_code === 0
      ? completion.outcome : "needs_package";
  }
  function snapshot(state = load()) {
    const statuses = new Map(state.tasks.map((task) => [task.id, status(task)]));
    const tasks = state.tasks.map((task) => ({
      ...task,
      effective_status: statuses.get(task.id),
      missing_dependencies: task.depends_on.filter((id) => statuses.get(id) !== "complete")
    }));
    const current = tasks.find((task) => task.id === state.current);
    const unbuilt = tasks.find((task) => task.effective_status === "needs_package");
    const resumed = tasks.find((task) => task.effective_status === "paused" && !task.hold && task.missing_dependencies.length === 0);
    const ready = tasks.find((task) => task.effective_status === "pending" && !task.hold && task.missing_dependencies.length === 0);
    const selected = current || unbuilt || resumed || ready || null;
    return { state_path: statePath, current: state.current, last_handoff: state.last_handoff, selected,
      action: current ? "resume_claim" : unbuilt ? "finish_packaging" : resumed ? "resume" : ready ? "start" : "no_ready_task",
      tasks };
  }
  function mutate(action) {
    fs.mkdirSync(receiptDir, { recursive: true });
    let lock;
    try { lock = fs.openSync(lockPath, "wx"); }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      throw Error("Another progress operation holds " + lockPath + ". Do not take over a running agent.");
    }
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, started_at: new Date().toISOString() }));
    try { return action(load()); }
    finally { fs.closeSync(lock); fs.unlinkSync(lockPath); }
  }
  function save(state) {
    state.updated_at = new Date().toISOString();
    writeJson(statePath, state);
  }
  function owned(state, owner) {
    const task = state.tasks.find((item) => item.id === state.current);
    if (!task || task.owner !== requireText(owner, "Owner")) throw Error("No task claimed by this owner.");
    return task;
  }
  function packageTask(task) {
    const completion = task.completion;
    const log = path.join(receiptDir, completion.attempt + ".log");
    const taskHash = digest(JSON.stringify(task));
    let exitCode = 1;
    let errorMessage = null;
    try {
      if (options.runPackage) {
        exitCode = options.runPackage({ root, log, task });
        if (!Number.isInteger(exitCode)) exitCode = 1;
      } else {
        const descriptor = fs.openSync(log, "w");
        try {
          const result = process.platform === "win32"
            ? spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", "npm.cmd run package"],
                { cwd: path.join(root, "desktop"), stdio: ["ignore", descriptor, descriptor], windowsHide: true })
            : spawnSync("npm", ["run", "package"],
                { cwd: path.join(root, "desktop"), stdio: ["ignore", descriptor, descriptor] });
          exitCode = result.status ?? 1;
          if (result.error) errorMessage = result.error.message;
          if (result.signal) errorMessage = "Packaging interrupted by " + result.signal;
        } finally { fs.closeSync(descriptor); }
      }
    } catch (error) { errorMessage = error.message; }
    // Receipts and locks live outside the workspace: no final status write may invalidate its required rebuild.
    writeJson(completion.receipt, { attempt: completion.attempt, task_id: task.id, task_sha256: taskHash,
      exit_code: exitCode, error: errorMessage, log, finished_at: new Date().toISOString() });
    return { task_id: task.id, status: status(task), package_exit: exitCode, log, receipt: completion.receipt, handoff: task.handoff };
  }
  return {
    snapshot,
    start({ owner, id, takeover = false }) {
      requireText(owner, "Owner");
      return mutate((state) => {
        const view = snapshot(state);
        if (view.action === "finish_packaging" && id !== view.selected.id) throw Error("Finish the pending package first, or explicitly resume that same ID to repair its failure.");
        const task = state.current ? state.tasks.find((item) => item.id === state.current)
          : id ? state.tasks.find((item) => item.id === id) : state.tasks.find((item) => item.id === view.selected?.id);
        if (!task) throw Error("No ready work order.");
        if (state.current) {
          if (id && id !== task.id) throw Error("Only the current task may be resumed.");
          if (task.owner !== owner && !takeover) throw Error(task.id + " is claimed by " + task.owner + ". Explicit stopped-agent takeover is required.");
          if (task.owner === owner) return snapshot(state).selected;
        } else {
          const item = view.tasks.find((candidate) => candidate.id === task.id);
          const repair = item.effective_status === "needs_package" && id === item.id;
          if (repair && task.owner !== owner && !takeover) throw Error("A different owner must confirm the stopped-agent takeover for this repair.");
          if ((!repair && !["pending", "paused"].includes(item.effective_status)) || task.hold || item.missing_dependencies.length) {
            throw Error("Task is not ready: " + task.id);
          }
        }
        resolveArtifact(task.card);
        task.status = "in_progress";
        task.owner = owner;
        task.updated_at = new Date().toISOString();
        task.completion = null;
        task.checkpoint ||= { summary: "Claimed; read the card before implementation.",
          next_steps: ["Read the selected card and latest handoff.", "Check prerequisites and existing changes.", "Complete only this card's deliverable and focused checks."] };
        state.current = task.id;
        save(state);
        return snapshot(state).selected;
      });
    },
    checkpoint({ owner, summary, next = [] }) {
      return mutate((state) => {
        const task = owned(state, owner);
        if (!next.length) throw Error("Supply at least one concrete --next step.");
        task.checkpoint = { summary: requireText(summary, "Summary"), next_steps: next.map((value) => requireText(value, "Next step")),
          updated_at: new Date().toISOString() };
        save(state);
        return snapshot(state).selected;
      });
    },
    finish({ owner, result, summary, next = [], checks = [], files = [], textCalls = 0, imageCalls = 0 }) {
      return mutate((state) => {
        const task = owned(state, owner);
        if (!["complete", "paused", "blocked"].includes(result)) throw Error("Result must be complete, paused or blocked.");
        requireText(summary, "Summary");
        if (!checks.length || checks.some((value) => !value.trim())) throw Error("Record actual check outcomes.");
        if (result !== "complete" && !next.length) throw Error("Incomplete work needs concrete remaining --next steps.");
        if (![textCalls, imageCalls].every((value) => Number.isInteger(value) && value >= 0)) throw Error("Call counts must be nonnegative integers.");
        if (textCalls < (task.paid_calls?.text || 0) || imageCalls < (task.paid_calls?.image || 0)) throw Error("Cumulative paid counts cannot decrease across a resumed card.");
        const overCap = textCalls > task.call_caps.text || imageCalls > task.call_caps.image;
        if (overCap && result !== "blocked") throw Error("Call cap exceeded. Stop requests and record the incident with result blocked; do not hide the actual counts.");
        const attempt = crypto.randomUUID();
        const handoff = path.join(path.dirname(statePath), "handoffs", task.id + "-" + attempt + ".md");
        task.status = "awaiting_package";
        task.checkpoint = { summary, next_steps: next, updated_at: new Date().toISOString() };
        task.handoff = relative(handoff);
        task.completion = { outcome: result, attempt, receipt: path.join(receiptDir, attempt + ".json") };
        task.checks = checks;
        task.changed_files = files;
        task.paid_calls = { text: textCalls, image: imageCalls };
        task.budget_exceeded = overCap;
        const lines = ["# " + task.id + " handoff", "", "Requested outcome: " + result + ". Completion requires the matching successful package receipt.", "",
          "Owner: " + task.owner, "", "## Last stopping point", "", summary, "",
          "## Exact remaining steps", "", ...(next.length ? next.map((value) => "- " + value) : ["No remaining work in this card. The next invocation selects a separate ready card."]), "",
          "## Changed files", "", ...(files.length ? files.map((value) => "- " + value) : ["No source files recorded; see the artifact/check outcomes."]), "",
          "## Checks and evidence", "", ...checks.map((value) => "- " + value), "",
          "Paid attempts: " + textCalls + " text; " + imageCalls + " image. Counts include downstream/unknown attempts.", "",
          "## Required final packaging", "", "This handoff and progress were written before the final desktop/portable rebuild. Its authoritative result is saved outside the workspace:",
          "", "- Receipt: " + task.completion.receipt, "- Log: " + path.join(receiptDir, attempt + ".log"), "",
          "A missing, mismatched or failed receipt prevents this task from being treated as complete.", ""];
        fs.mkdirSync(path.dirname(handoff), { recursive: true });
        fs.writeFileSync(handoff, lines.join("\n"));
        state.current = null;
        state.last_handoff = task.handoff;
        save(state);
        return packageTask(task);
      });
    },
    package() {
      return mutate((state) => {
        if (state.current) throw Error("Checkpoint/finish the current work before packaging its handoff.");
        const task = snapshot(state).tasks.find((item) => item.effective_status === "needs_package");
        if (!task) throw Error("No pending package.");
        return packageTask(state.tasks.find((item) => item.id === task.id));
      });
    },
    unblock({ id, evidence, summary }) {
      return mutate((state) => {
        if (state.current) throw Error("Finish the current claim before changing another card's gate.");
        const task = state.tasks.find((item) => item.id === id);
        if (!task || (!task.hold && status(task) !== "blocked")) throw Error("No gate or blocker to release for " + id);
        const artifact = resolveArtifact(evidence);
        const wasBlocked = status(task) === "blocked";
        task.hold = null;
        task.gate_evidence = { artifact: relative(artifact), summary: requireText(summary, "Gate evidence summary") };
        if (wasBlocked) { task.status = "paused"; task.completion = null; }
        save(state);
        return snapshot(state).tasks.find((item) => item.id === id);
      });
    },
    discard({ id, summary }) {
      return mutate((state) => {
        if (state.current) throw Error("Finish the current claim before discarding another card.");
        const task = state.tasks.find((item) => item.id === id);
        if (!task) throw Error("Unknown work order: " + id);
        const taskStatus = status(task);
        if (!["pending", "paused", "blocked"].includes(taskStatus)) {
          throw Error("Only unclaimed unfinished work can be discarded: " + id);
        }
        const dependents = state.tasks.filter((item) => item.depends_on.includes(id));
        if (dependents.length) throw Error("Cannot discard a work order with dependents: " + dependents.map((item) => item.id).join(", "));
        const reason = requireText(summary, "Discard reason");
        task.discarded = { reason, previous_hold: task.hold, at: new Date().toISOString() };
        task.status = "discarded";
        task.owner = null;
        task.hold = null;
        task.checkpoint = { summary: reason, next_steps: [], updated_at: task.discarded.at };
        task.updated_at = task.discarded.at;
        save(state);
        return snapshot(state).tasks.find((item) => item.id === id);
      });
    },
    unlock() {
      if (!fs.existsSync(lockPath)) return { unlocked: false };
      const lock = readJson(lockPath);
      if (!Number.isInteger(lock.pid)) throw Error("Invalid lock; inspect it before recovery.");
      try { process.kill(lock.pid, 0); }
      catch (error) {
        if (error.code !== "ESRCH") throw error;
        fs.unlinkSync(lockPath);
        return { unlocked: true, previous_pid: lock.pid };
      }
      throw Error("The progress-operation process still exists; do not remove its lock.");
    }
  };
}

function parseArguments(args) {
  const flags = {};
  for (let index = 0; index < args.length; index++) {
    const name = args[index];
    if (!name.startsWith("--")) throw Error("Unexpected argument: " + name);
    if (name === "--takeover") { flags.takeover = true; continue; }
    const value = args[++index];
    if (!value || value.startsWith("--")) throw Error("Missing value for " + name);
    if (["--next", "--check", "--file"].includes(name)) (flags[name.slice(2)] ||= []).push(value);
    else {
      if (!["--owner", "--id", "--summary", "--result", "--evidence", "--text-calls", "--image-calls"].includes(name)) throw Error("Unknown option: " + name);
      flags[name.slice(2)] = value;
    }
  }
  return flags;
}

function main() {
  const [command = "next", ...args] = process.argv.slice(2);
  if (command === "help" || command === "--help") {
    console.log("work-order commands:\nnext | status\nstart --owner TOKEN [--id ID] [--takeover]\ncheckpoint --owner TOKEN --summary TEXT --next STEP [--next STEP]\nfinish --owner TOKEN --result complete|paused|blocked --summary TEXT --check OUTCOME [--next STEP] [--file PATH] [--text-calls N] [--image-calls N]\ndiscard --id ID --summary REASON\npackage\nunblock --id ID --evidence FILE --summary TEXT\nunlock\n\nfinish writes the handoff, then runs the required desktop/portable package. Paid counts are cumulative for the card, including earlier sessions. next/status are read-only. --takeover requires user confirmation that the previous agent stopped. Discard only unclaimed work with no dependents. unlock only clears a dead operation's external lock.");
    return;
  }
  const flags = parseArguments(args);
  const controller = createController();
  let output;
  if (command === "next") {
    const view = controller.snapshot();
    output = { action: view.action, current: view.current, last_handoff: view.last_handoff, selected: view.selected,
      blockers: view.selected ? undefined : view.tasks.filter((task) => !["complete", "discarded"].includes(task.effective_status))
        .map((task) => ({ id: task.id, status: task.effective_status, hold: task.hold, missing_dependencies: task.missing_dependencies, checkpoint: task.checkpoint })) };
  } else if (command === "status") output = controller.snapshot();
  else if (command === "start") output = controller.start(flags);
  else if (command === "checkpoint") output = controller.checkpoint(flags);
  else if (command === "finish") output = controller.finish({ ...flags, checks: flags.check || [], files: flags.file || [],
    textCalls: Number(flags["text-calls"] || 0), imageCalls: Number(flags["image-calls"] || 0) });
  else if (command === "discard") output = controller.discard(flags);
  else if (command === "package") output = controller.package();
  else if (command === "unblock") output = controller.unblock(flags);
  else if (command === "unlock") output = controller.unlock();
  else throw Error("Unknown command: " + command);
  console.log(JSON.stringify(output, null, 2));
  if (output?.package_exit !== undefined && output.package_exit !== 0) process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
