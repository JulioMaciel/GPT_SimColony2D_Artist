import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OpenAIProvider,
  inputImage,
  inputText,
  parseResponse,
  sanitizeProviderResponse,
  type ProviderEvidence,
} from "../src/main/provider";
import { collectUsageLedger, summarizeUsage } from "../src/shared/usage";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=",
  "base64",
);

test("image detail is validated and existing callers keep high detail by default", () => {
  assert.equal(inputImage(png).detail, "high");
  assert.equal(inputImage(png, "low").detail, "low");
  assert.equal(inputImage(png, "auto").detail, "auto");
  assert.equal(inputImage(png, "original").detail, "original");
  assert.throws(() => inputImage(png, "ultra" as any), /supported image detail level/);
});

test("sanitized provider evidence keeps usage and tool metadata while dropping image bytes and credentials", () => {
  const parsed = parseResponse({
    id: "response-evidence",
    status: "completed",
    usage: { input_tokens: 18, output_tokens: 7, input_tokens_details: { cached_tokens: 4 } },
    api_key: "sk-test-secret",
    output: [{
      type: "image_generation_call",
      id: "ig_call_1",
      status: "completed",
      model: "gpt-image-1",
      revised_prompt: "A quiet stone courtyard",
      usage: { input_tokens: 9, output_tokens: 2, vendor_detail: { reused: 3 } },
      result: png.toString("base64"),
      authorization: "Bearer sk-test-secret",
    }],
  }, 200, ["sk-test-secret"]);

  assert.equal(parsed.image?.equals(png), true);
  assert.deepEqual(parsed.usage.input_tokens_details, { cached_tokens: 4 });
  assert.deepEqual(parsed.imageUsage.vendor_detail, { reused: 3 });
  assert.equal(parsed.evidence?.usage.input_tokens, 18);
  assert.equal(parsed.evidence?.imageUsage.output_tokens, 2);
  assert.equal(parsed.evidence?.imageToolCallIds[0], "ig_call_1");
  assert.equal(parsed.evidence?.imageToolCalls[0].model, "gpt-image-1");
  assert.equal(parsed.revisedPrompt, "A quiet stone courtyard");
  const sanitized = JSON.stringify(parsed.evidence);
  assert.doesNotMatch(sanitized, /sk-test-secret|authorization|iVBORw0KGgo/);
  assert.equal("result" in parsed.evidence!.imageToolCalls[0], false);
  assert.deepEqual(parsed.evidence?.imageToolCalls[0].usage, parsed.imageUsage);
});

test("image tool usage is read without an image result and stays unavailable when absent", () => {
  const withoutImage = parseResponse({
    id: "tool-without-result",
    status: "completed",
    output: [{ type: "image_generation_call", id: "ig_no_result", usage: { output_tokens: 5 } }],
  });
  assert.equal(withoutImage.image, undefined);
  assert.deepEqual(withoutImage.imageUsage, { output_tokens: 5 });

  const unfamiliar = parseResponse({
    id: "tool-unfamiliar",
    status: "completed",
    output: [{ type: "image_generation_call", vendor_field: { sample_count: 2 }, usage: { future_tool_units: 4 } }],
  });
  assert.deepEqual(unfamiliar.imageUsage, { future_tool_units: 4 });
  assert.deepEqual(unfamiliar.evidence?.imageToolCalls[0].vendor_field, { sample_count: 2 });

  const absent = parseResponse({
    id: "tool-usage-absent",
    status: "completed",
    output: [{ type: "image_generation_call", id: "ig-absent" }],
  });
  assert.deepEqual(absent.imageUsage, {});
});

test("sanitized saved usage envelopes keep response and image-tool availability separate", () => {
  // These small, synthetic envelopes mirror saved provider evidence without request content or credentials.
  const responseUsageEnvelope = sanitizeProviderResponse({
    id: "fixture-response-usage",
    status: "completed",
    usage: {
      input_tokens: 41,
      output_tokens: 6,
      total_tokens: 47,
      input_tokens_details: { cached_tokens: 12, cache_write_tokens: 3 },
    },
    output: [],
  });
  const imageToolUsageEnvelope = sanitizeProviderResponse({
    id: "fixture-image-tool-usage",
    status: "completed",
    output: [{
      type: "image_generation_call",
      id: "fixture-image-tool-call",
      usage: { output_tokens: 8, generated_image_tokens: 8 },
    }],
  });
  const absentImageToolUsageEnvelope = sanitizeProviderResponse({
    id: "fixture-image-tool-usage-absent",
    status: "completed",
    usage: { input_tokens: 29, output_tokens: 4 },
    output: [{ type: "image_generation_call", id: "fixture-image-tool-call-absent" }],
  });

  // Reparse the sanitized envelopes, as the ledger does with persisted response metadata.
  const responseUsage = parseResponse(responseUsageEnvelope.envelope);
  const imageToolUsage = parseResponse(imageToolUsageEnvelope.envelope);
  const absentImageToolUsage = parseResponse(absentImageToolUsageEnvelope.envelope);
  assert.deepEqual(responseUsage.usage, {
    input_tokens: 41,
    output_tokens: 6,
    total_tokens: 47,
    input_tokens_details: { cached_tokens: 12, cache_write_tokens: 3 },
  });
  assert.deepEqual(imageToolUsage.imageUsage, { output_tokens: 8, generated_image_tokens: 8 });
  assert.deepEqual(absentImageToolUsage.imageUsage, {});

  const ledger = collectUsageLedger({
    annotations: [{
      id: "response-only",
      analysis_runs: [{
        id: "response-only-attempt",
        status: "completed",
        response_id: responseUsage.responseId,
        usage: responseUsage.usage,
        image_usage: responseUsage.imageUsage,
      }],
    }],
    jobs: [
      {
        id: "image-tool-measured",
        provider_response_runs: [{
          id: "image-tool-measured-attempt",
          status: "completed",
          response_id: imageToolUsage.responseId,
          usage: imageToolUsage.usage,
          image_usage: imageToolUsage.imageUsage,
        }],
      },
      {
        id: "image-tool-unavailable",
        provider_response_runs: [{
          id: "image-tool-unavailable-attempt",
          status: "completed",
          response_id: absentImageToolUsage.responseId,
          usage: absentImageToolUsage.usage,
          image_usage: absentImageToolUsage.imageUsage,
        }],
      },
    ],
  });
  const summary = summarizeUsage(ledger.entries, ledger);
  const responseEntry = ledger.entries.find((entry) => entry.responseId === responseUsage.responseId)!;
  const imageToolEntry = ledger.entries.find((entry) => entry.responseId === imageToolUsage.responseId)!;
  const absentToolEntry = ledger.entries.find((entry) => entry.responseId === absentImageToolUsage.responseId)!;

  assert.equal(responseEntry.responseUsage.availability, "recorded");
  assert.deepEqual(responseEntry.usageEnvelope, responseUsage.usage);
  assert.equal(responseEntry.toolUsage.availability, "not_applicable");
  assert.equal(imageToolEntry.responseUsage.availability, "unavailable");
  assert.equal(imageToolEntry.toolUsage.availability, "recorded");
  assert.deepEqual(imageToolEntry.imageUsageEnvelope, { output_tokens: 8, generated_image_tokens: 8 });
  assert.equal(absentToolEntry.responseUsage.availability, "recorded");
  assert.equal(absentToolEntry.responseUsage.inputTokens, 29);
  assert.equal(absentToolEntry.toolUsage.availability, "unavailable");
  assert.deepEqual(absentToolEntry.imageUsageEnvelope, {});
  assert.deepEqual(absentToolEntry.toolUsage.raw, {});
  assert.equal(absentToolEntry.toolUsage.outputTokens, null);
  assert.equal(summary.responseUsage.recordedRequests, 2);
  assert.equal(summary.responseUsage.unavailableRequests, 1);
  assert.equal(summary.toolUsage.recordedRequests, 1);
  assert.equal(summary.toolUsage.unavailableRequests, 1);
  assert.equal(summary.toolUsage.notApplicableRequests, 1);
  assert.equal(summary.toolUsage.outputTokens, 8);
});

test("incomplete and failed provider responses report evidence before parse errors", async () => {
  const originalFetch = globalThis.fetch;
  const cases = [
    { status: 200, body: { id: "response-incomplete", status: "incomplete", usage: { input_tokens: 11 }, output: [{ type: "image_generation_call", id: "ig_incomplete", usage: { output_tokens: 2 } }] } },
    { status: 500, body: { id: "response-failed", status: "failed", usage: { input_tokens: 13 }, error: { message: "Provider failed" } } },
  ];
  const seen: ProviderEvidence[] = [];
  let current = 0;
  globalThis.fetch = async () => {
    const item = cases[current++];
    return new Response(JSON.stringify(item.body), { status: item.status });
  };
  try {
    const provider = new OpenAIProvider(() => "sk-test-secret");
    for (let index = 0; index < cases.length; index++) {
      await assert.rejects(provider.request([], {
        signal: new AbortController().signal,
        onResponseEvidence: (evidence) => seen.push(evidence),
      }));
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(seen.length, 2);
  assert.equal(seen[0].responseId, "response-incomplete");
  assert.equal(seen[0].status, "incomplete");
  assert.equal(seen[0].usage.input_tokens, 11);
  assert.equal(seen[0].imageUsage.output_tokens, 2);
  assert.equal(seen[1].responseId, "response-failed");
  assert.equal(seen[1].status, "failed");
  assert.equal(seen[1].httpStatus, 500);
  assert.equal(seen[1].usage.input_tokens, 13);
  assert.doesNotMatch(JSON.stringify(seen), /sk-test-secret/);
});

test("the Responses API receives only the supported explicit cache settings and breakpoint", async () => {
  const originalFetch = globalThis.fetch;
  let request: any;
  globalThis.fetch = async (_url, init) => {
    request = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ id: "cache-option-test", status: "completed", output: [] }), { status: 200 });
  };
  try {
    const provider = new OpenAIProvider(() => "sk-test-secret");
    await provider.request([{ role: "developer", content: [inputText("Stable policy", true)] }], {
      signal: new AbortController().signal,
      promptCache: { mode: "explicit", ttl: "30m" },
    });
  } finally { globalThis.fetch = originalFetch; }
  assert.deepEqual(request.prompt_cache_options, { mode: "explicit", ttl: "30m" });
  assert.deepEqual(request.input[0].content[0].prompt_cache_breakpoint, { mode: "explicit" });
});
