import { _electron as electron } from "playwright";
import electronPath from "electron";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const data = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-generation-ui-"));
const env = { ...process.env, STUDIO_DATA_DIR: data, STUDIO_TEST: "1", OPENAI_API_KEY: "generation-ui-test-key" };
delete env.ELECTRON_RUN_AS_NODE;
const errors = [];
let app;
async function launch() {
  app = await electron.launch({ executablePath: process.env.STUDIO_SMOKE_EXECUTABLE || electronPath,
    args: process.env.STUDIO_SMOKE_EXECUTABLE ? [] : ["."], cwd: process.cwd(), env });
  await app.evaluate(({ app, BrowserWindow }) => {
    const hide = (window) => {
      window.webContents.setBackgroundThrottling(false);
      window.setOpacity(0);
      window.setFocusable(false);
      window.setSkipTaskbar(true);
    };
    BrowserWindow.getAllWindows().forEach(hide);
    app.on("browser-window-created", (_event, window) => hide(window));
  });
  const page = await app.firstWindow();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.getByRole("heading", { name: "Scene library." }).waitFor();
  return page;
}
try {
  const page = await launch();
  await app.evaluate((_electron, base64) => {
    globalThis.imageRequests = 0;
    globalThis.imageMode = "wait";
    globalThis.fetch = async (url, options) => {
      if (url !== "https://api.openai.com/v1/responses") throw Error("Unexpected request");
      const payload = JSON.parse(options.body);
      if (!payload.stream || !payload.tools?.some((tool) => tool.type === "image_generation")) throw Error("Expected streamed image request");
      globalThis.imageRequests++;
      const event = (type, fields = {}) => new TextEncoder().encode(`data: ${JSON.stringify({ type, ...fields })}\n\n`);
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(event("response.created", { response: { id: "response-ui-stream", status: "in_progress" } }));
          controller.enqueue(event("response.image_generation_call.generating"));
          if (globalThis.imageMode === "drop") { controller.close(); return; }
          if (globalThis.imageMode === "success") controller.enqueue(event("response.completed", { response: {
            id: "response-ui-completed", status: "completed", output: [
              { type: "image_generation_call", result: base64, usage: { output_tokens: 5 } },
            ], usage: { input_tokens: 7, output_tokens: 11 },
          } }));
        },
      }), { headers: { "Content-Type": "text/event-stream" } });
    };
  }, fs.readFileSync("tests/fixtures/stronghold-ruins.png").toString("base64"));
  await page.getByRole("button", { name: "New random scene" }).click();
  await page.getByText(/OpenAI is drawing your image/).waitFor();
  await page.getByText(/0:\d{2} elapsed/).waitFor();
  const snapshot = await page.evaluate(() => window.studio.invoke("snapshot", undefined));
  const jobId = snapshot.busy.id;
  const frozen = snapshot.library.jobs.find((job) => job.id === jobId).prompt;
  await page.clock.install();
  await page.clock.fastForward(31_000);
  await page.getByText(/Image requests stop waiting after 60 seconds/).waitFor();
  fs.mkdirSync("test-results", { recursive: true });
  const window = await app.browserWindow(page);
  const capture = await window.evaluate(async (window) => (await window.webContents.capturePage(undefined,
    { stayHidden: true, stayAwake: true })).toPNG().toString("base64"));
  fs.writeFileSync("test-results/generation-progress.png", Buffer.from(capture, "base64"));
  await page.locator(".job-notice").getByRole("button", { name: "Cancel request" }).click();
  await page.getByText("Image request needs attention", { exact: true }).waitFor();
  await page.getByText(/Request cancelled/).first().waitFor();
  assert.equal(await app.evaluate(() => globalThis.imageRequests), 1);
  await app.evaluate(() => { globalThis.imageMode = "success"; });
  await page.locator(".job-notice").getByRole("button", { name: "Retry request" }).click();
  await page.waitForFunction(async () => {
    const value = await window.studio.invoke("snapshot", undefined);
    return !value.busy && value.library.revisions.length === 1;
  });
  assert.equal(await app.evaluate(() => globalThis.imageRequests), 2);
  const saved = await page.evaluate((id) => window.studio.invoke("snapshot", undefined).then((value) => value.library.jobs.find((job) => job.id === id)), jobId);
  assert.equal(saved.state, "imported");
  assert.equal(saved.prompt, frozen);
  await app.evaluate(() => { globalThis.imageMode = "drop"; });
  await page.getByRole("button", { name: "New random scene" }).click();
  await page.getByText("Image request needs attention", { exact: true }).waitFor();
  await page.getByText(/connection to OpenAI ended before/).waitFor();
  assert.equal(await app.evaluate(() => globalThis.imageRequests), 3);
  await app.evaluate(() => {
    globalThis.imageMode = "wait";
    const originalTimeout = globalThis.setTimeout;
    // Exercise the real default image deadline without waiting a minute in CI.
    globalThis.setTimeout = (callback, delay, ...args) => originalTimeout(callback, delay === 60_000 ? 250 : delay, ...args);
  });
  await page.getByRole("button", { name: "New random scene" }).click();
  await page.getByText(/did not finish this image request within 60 seconds/).waitFor();
  assert.equal(await app.evaluate(() => globalThis.imageRequests), 4);
  await app.close();
  const reopened = await launch();
  const recovered = await reopened.evaluate(() => window.studio.invoke("snapshot", undefined));
  assert.equal(recovered.busy, null);
  assert.equal(recovered.library.revisions.length, 1);
  assert.equal(recovered.library.jobs.length, 3);
  assert.equal(recovered.library.jobs.at(-1).state, "generation_failed");
  assert.equal(recovered.library.jobs.at(-1).response_id, "response-ui-stream");
  assert.match(recovered.library.jobs.at(-1).generation_error, /within 60 seconds/);
  assert.deepEqual(errors, []);
  console.log("Generation UI passed: streaming progress, 60-second deadline, cancellation, explicit retry, dropped connection and restart.");
} finally {
  await app?.close().catch(() => {});
  console.log(`Isolated test library: ${data}`);
}
