import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runChildProcess } from "../tools/run-art-benchmark.mjs";
import { EvaluationProvider } from "../tools/evaluation-provider";

test("routine child stderr does not fail a successful evaluation", async () => {
  let stdout = "";
  let stderr = "";
  const result = await runChildProcess(process.execPath, ["-e", "process.stdout.write('completed\\n'); process.stderr.write('Electron diagnostic\\n');"], {
    outputStdout: (chunk: Buffer) => { stdout += chunk.toString("utf8"); },
    outputStderr: (chunk: Buffer) => { stderr += chunk.toString("utf8"); },
  });

  assert.equal(result.exitCode, 0);
  assert.equal(result.stderr, "Electron diagnostic\n");
  assert.equal(stdout, "completed\nElectron diagnostic\n");
  assert.equal(stderr, "");
});

test("a genuine child failure preserves its stderr and exit status", async () => {
  let stdout = "";
  let stderr = "";
  const result = await runChildProcess(process.execPath, ["-e", "process.stdout.write('partial result\\n'); process.stderr.write('evaluation failed\\n'); process.exitCode = 23;"], {
    outputStdout: (chunk: Buffer) => { stdout += chunk.toString("utf8"); },
    outputStderr: (chunk: Buffer) => { stderr += chunk.toString("utf8"); },
  });

  assert.equal(result.exitCode, 23);
  assert.equal(stdout, "partial result\n");
  assert.equal(stderr, "evaluation failed\n");
});

test("an interrupted evaluation remains reserved and is not sent again after restart", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-launcher-interruption-"));
  const fixture = fileURLToPath(new URL("./fixtures/interrupted-evaluation-runner.mjs", import.meta.url));
  const controller = new AbortController();
  let stdout = "";
  let stderr = "";

  try {
    const result = await runChildProcess(process.execPath, ["--import", "tsx", fixture, folder], {
      signal: controller.signal,
      outputStdout: (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
        if (stdout.includes("PAID_ATTEMPT_STARTED")) controller.abort("SIGINT");
      },
      outputStderr: (chunk: Buffer) => { stderr += chunk.toString("utf8"); },
    });

    assert.equal(result.exitCode, 130);
    assert.match(stdout, /PAID_ATTEMPT_STARTED/);
    assert.equal(stderr, "");
    assert.equal(fs.existsSync(path.join(folder, "paid-calls.json")), true);

    const provider = { request: async () => { throw Error("interrupted attempts must not be resent"); } };
    const resumed = new EvaluationProvider(provider, folder, { images: 0, text: 1 });
    await assert.rejects(
      resumed.scoped("interrupted-run").request([], { signal: new AbortController().signal }),
      /earlier evaluation call/,
    );
    assert.equal(resumed.snapshot().attempts.length, 1);
    assert.equal(resumed.snapshot().attempts[0].status, "started");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
