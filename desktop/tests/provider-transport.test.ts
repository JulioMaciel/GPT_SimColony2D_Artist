import { test } from "node:test";
import assert from "node:assert/strict";
import { OpenAIProvider, type ProviderEvidence } from "../src/main/provider";

const png = Buffer.from("a saved image");
const completed = {
  id: "response-streamed", status: "completed",
  output: [{ type: "image_generation_call", id: "ig_streamed", result: png.toString("base64"), usage: { output_tokens: 23 } }],
  usage: { input_tokens: 17, output_tokens: 29 },
};
const frame = (type: string, fields = {}) => `event: ${type}\r\ndata: ${JSON.stringify({ type, ...fields })}\r\n\r\n`;
const options = () => ({ image: true, signal: new AbortController().signal });

test("streamed image progress handles split events and finishes without waiting for connection close", async (context) => {
  let cancelled = false;
  let sent: any;
  const bytes = new TextEncoder().encode(
    ": heartbeat\r\n\r\n" + frame("response.created", { response: { id: completed.id, status: "in_progress" } }) +
    frame("response.image_generation_call.in_progress") + frame("response.image_generation_call.generating") +
    frame("response.image_generation_call.completed") + frame("response.completed", { response: completed }),
  );
  context.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    sent = JSON.parse(String(init?.body));
    return new Response(new ReadableStream({
      start(controller) {
        for (let offset = 0; offset < bytes.length; offset += 7) controller.enqueue(bytes.slice(offset, offset + 7));
        // Some proxies keep the connection open after response.completed.
      },
      cancel() { cancelled = true; },
    }), { headers: { "Content-Type": "text/event-stream" } });
  });
  const progress: string[] = [];
  const evidence: ProviderEvidence[] = [];
  const result = await new OpenAIProvider(() => "sk-test-secret").request([], {
    ...options(), onProgress: (message) => progress.push(message), onResponseEvidence: (value) => evidence.push(value),
  });
  assert.equal(sent.stream, true);
  assert.equal(sent.store, false);
  assert.equal(result.responseId, completed.id);
  assert.deepEqual(result.image, png);
  assert.equal(result.imageUsage.output_tokens, 23);
  assert.equal(result.usage.output_tokens, 29);
  assert.ok(progress.includes("OpenAI is drawing your image…"));
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].status, "completed");
  assert.doesNotMatch(JSON.stringify(evidence), /sk-test-secret|YSBzYXZlZCBpbWFnZQ==/);
  assert.equal(cancelled, true);
});

test("a dropped stream preserves the accepted response ID and makes no automatic retry", async (context) => {
  let calls = 0;
  context.mock.method(globalThis, "fetch", async () => {
    calls++;
    return new Response(frame("response.created", { response: { id: "response-dropped", status: "in_progress" } }) +
      frame("response.image_generation_call.generating"), { headers: { "Content-Type": "text/event-stream" } });
  });
  const evidence: ProviderEvidence[] = [];
  await assert.rejects(new OpenAIProvider(() => "test").request([], {
    ...options(), onResponseEvidence: (value) => evidence.push(value),
  }), /connection.*ended before/i);
  assert.equal(calls, 1);
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].responseId, "response-dropped");
  assert.equal(evidence[0].status, "failed");
});

test("streamed provider failures retain errors and usage before rejecting", async (context) => {
  const cases = [
    frame("response.failed", { response: { id: "response-failed", status: "failed", error: { message: "Quota exceeded" }, usage: { input_tokens: 12 } } }),
    frame("response.incomplete", { response: { id: "response-incomplete", status: "incomplete", usage: { input_tokens: 13 } } }),
    frame("error", { message: "Provider rejected sk-test-secret" }),
  ];
  let index = 0;
  context.mock.method(globalThis, "fetch", async () => new Response(cases[index++], { headers: { "Content-Type": "text/event-stream" } }));
  const evidence: ProviderEvidence[] = [];
  for (const _case of cases) await assert.rejects(new OpenAIProvider(() => "sk-test-secret").request([], {
    ...options(), onResponseEvidence: (value) => evidence.push(value),
  }));
  assert.equal(evidence.length, 3);
  assert.equal(evidence[0].usage.input_tokens, 12);
  assert.equal(evidence[1].usage.input_tokens, 13);
  assert.doesNotMatch(JSON.stringify(evidence), /sk-test-secret/);
});

test("the default image deadline is exactly 60 seconds and never resends the request", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  let settled = false;
  context.mock.method(globalThis, "fetch", () => { calls++; return new Promise<Response>(() => {}); });
  const pending = new OpenAIProvider(() => "test").request([], options());
  void pending.then(() => { settled = true; }, () => { settled = true; });
  const rejected = assert.rejects(pending, /within 60 seconds/);
  context.mock.timers.tick(59_999);
  await Promise.resolve();
  assert.equal(settled, false);
  context.mock.timers.tick(1);
  await rejected;
  assert.equal(calls, 1);
});

test("the deadline settles an unresponsive fetch even if it ignores its abort signal", async (context) => {
  let resolveFetch!: (response: Response) => void;
  let sentSignal!: AbortSignal;
  context.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit) => {
    sentSignal = init!.signal!;
    return new Promise<Response>((resolve) => { resolveFetch = resolve; });
  });
  const evidence: ProviderEvidence[] = [];
  const progress: string[] = [];
  await assert.rejects(new OpenAIProvider(() => "test", { image: 20, text: 20 }).request([], {
    ...options(), onResponseEvidence: (value) => evidence.push(value), onProgress: (message) => progress.push(message),
  }), /did not finish/);
  assert.equal(sentSignal.aborted, true);
  assert.equal(evidence[0].status, "failed");
  assert.equal((evidence[0].envelope.error as any).code, "local_timeout");
  const progressCount = progress.length;
  // A late success must not import an image or overwrite the saved failure.
  resolveFetch(new Response(JSON.stringify(completed)));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(evidence.length, 1);
  assert.equal(progress.length, progressCount);
});

test("the deadline also covers a stalled response body and closes its reader", async (context) => {
  let cancelled = false;
  context.mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode(frame("response.created", {
      response: { id: "response-stalled", status: "in_progress" },
    }))); },
    cancel() { cancelled = true; },
  }), { headers: { "Content-Type": "text/event-stream" } }));
  const evidence: ProviderEvidence[] = [];
  await assert.rejects(new OpenAIProvider(() => "test", { image: 20, text: 20 }).request([], {
    ...options(), onResponseEvidence: (value) => evidence.push(value),
  }), /did not finish/);
  assert.equal(cancelled, true);
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].responseId, "response-stalled");
});

test("cancellation settles an unresponsive transport and an already cancelled request never sends", async (context) => {
  let calls = 0;
  context.mock.method(globalThis, "fetch", () => { calls++; return new Promise<Response>(() => {}); });
  const controller = new AbortController();
  const provider = new OpenAIProvider(() => "test");
  const pending = provider.request([], { image: true, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, /cancelled/i);
  assert.equal(calls, 1);
  await assert.rejects(provider.request([], { image: true, signal: controller.signal }), /cancelled/i);
  assert.equal(calls, 1);
});
