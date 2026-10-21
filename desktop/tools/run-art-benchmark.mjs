import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const writeStdout = (chunk) => process.stdout.write(chunk);
const writeStderr = (chunk) => process.stderr.write(chunk);

function signalExitCode(reason) {
  if (reason === "SIGINT") return 130;
  if (reason === "SIGTERM") return 143;
  return 1;
}

/** Run an evaluation child while keeping its output streams independent. */
export function runChildProcess(command, args, options = {}) {
  const {
    env = process.env,
    cwd,
    windowsHide = true,
    signal,
    outputStdout = writeStdout,
    outputStderr = writeStderr,
  } = options;

  if (signal?.aborted) return Promise.resolve({ exitCode: signalExitCode(signal.reason), signal: null, stderr: "" });

  return new Promise((resolve) => {
    const child = spawn(command, args, { env, cwd, stdio: ["inherit", "pipe", "pipe"], windowsHide });
    const stderrChunks = [];
    let spawnError;
    let interrupted = false;
    const stopChild = () => {
      interrupted = true;
      child.kill("SIGTERM");
    };
    signal?.addEventListener("abort", stopChild, { once: true });

    child.stdout.on("data", outputStdout);
    child.stderr.on("data", (chunk) => stderrChunks.push(Buffer.from(chunk)));
    child.once("error", (error) => { spawnError = error; });
    child.once("close", (code, childSignal) => {
      signal?.removeEventListener("abort", stopChild);
      const stderr = Buffer.concat(stderrChunks).toString("utf8");
      if (code === 0 && !spawnError && !interrupted) {
        // Electron writes routine Chromium diagnostics to stderr. Keep those
        // visible without exposing them to wrappers that treat stderr as fatal.
        if (stderr) outputStdout(stderr);
      } else {
        if (stderr) outputStderr(stderr);
        if (spawnError) outputStderr(`Unable to start evaluation process: ${spawnError.message}\n`);
      }

      const exitCode = spawnError
        ? 1
        : interrupted
          ? signalExitCode(signal?.reason)
          : code ?? 1;
      resolve({ exitCode, signal: childSignal, stderr });
    });
  });
}

async function main() {
  const require = createRequire(import.meta.url);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;

  const controller = new AbortController();
  const forwardInterrupt = (name) => () => controller.abort(name);
  const handlers = new Map([
    ["SIGINT", forwardInterrupt("SIGINT")],
    ["SIGTERM", forwardInterrupt("SIGTERM")],
  ]);
  for (const [name, handler] of handlers) process.once(name, handler);

  try {
    const result = await runChildProcess(require("electron"), [path.resolve("tools/art-benchmark.cjs"), ...process.argv.slice(2)], {
      env,
      signal: controller.signal,
    });
    process.exitCode = result.exitCode;
  } catch (error) {
    writeStderr(`${String(error?.message || error)}\n`);
    process.exitCode = 1;
  } finally {
    for (const [name, handler] of handlers) process.removeListener(name, handler);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
