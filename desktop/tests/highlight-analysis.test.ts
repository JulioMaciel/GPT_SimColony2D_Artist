import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { boundedRegionRect, MAX_HIGHLIGHT_CROP_SIDE } from "../src/main/regions";
import { highlightGuideContext } from "../src/main/highlight-context";
import { LibraryStore, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { annotationPrompt } from "../src/main/prompts";
import type { Provider, ProviderResult } from "../src/main/provider";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { preferenceReviewResponse } from "./preference-review-fixture";

const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
const sizedPng = (width: number, height: number) => {
  const bytes = Buffer.from(onePixelPng);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};
const response = (text: unknown, responseId = "highlight-test"): ProviderResult => ({
  text: JSON.stringify(text), responseId, usage: { input_tokens: 30, output_tokens: 20 }, imageUsage: {}, revisedPrompt: "",
});

function fixture(crop: ((bytes: Buffer, rect: { x: number; y: number; width: number; height: number }) => Buffer) | null =
  (_bytes, rect) => sizedPng(rect.width, rect.height)) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-highlight-analysis-"));
  const store = new LibraryStore(root, path.resolve("resources"), {
    inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }), ...(crop ? { crop } : {}),
  });
  const scene = store.createScene({ title: "Courtyard", brief: "A stone courtyard", tags: [], aspect: "1536x1024" });
  const job = store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", "frozen", []);
  const image = sizedPng(1024, 1024);
  const revision = store.importResult(job.id, image);
  const points = [{ x: .1, y: .1 }, { x: .13, y: .1 }, { x: .13, y: .13 }, { x: .1, y: .13 }];
  const annotation = store.createAnnotation(scene.id, revision.id, points, "Reduce rock mottling while keeping broad crisp facets across matching stone surfaces.",
    sizedPng(1024, 1024), DEFAULT_WEIGHTS);
  store.saveGuide("# Style guide\n\n## Stone surfaces\nUse quiet rock texture and crisp facets.\n\n## Timber\nKeep oak grain visible.\n\n## Lighting\nUse restrained localized glow.", "global");
  return {
    root, store, scene, annotation,
    close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); },
  };
}

test("highlight analysis uses targeted guide context, a bounded close-up and a full-scene scope", async () => {
  const f = fixture();
  try {
    const calls: unknown[][] = [];
    const provider: Provider = { async request(input) {
      calls.push(input);
      const prompt = JSON.stringify(input);
      return prompt.includes("REVIEW REUSABLE GUIDE PREFERENCE")
        ? response(preferenceReviewResponse(input, { decision: "add", reason: "The explicit feedback supports this reusable preference.", applies_to: "Stone surfaces" }), `response-${calls.length}`)
        : response({ status: "ready", instruction: "Reduce fine mottling across matching stone surfaces while retaining crisp facets.",
          global_rule: "Use quiet stone facets with crisp edges.", slider_targets: {} }, `response-${calls.length}`);
    } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    studio.analyzeAnnotation(f.annotation.id, "", { version: 1, overview: "low", guide: "targeted" });
    await studio.pending;

    assert.equal(calls.length, 2, "interpretation completes before the separate full-guide rule review");
    const firstContent = (calls[0][0] as { content: Record<string, unknown>[] }).content;
    const firstPrompt = String(firstContent[0].text);
    assert.match(firstPrompt, /Search matching instances outside the crop/);
    assert.match(firstPrompt, /Review the entire clean image for clearly matching instances/);
    assert.match(firstPrompt, /Style guide context \(targeted\)/i);
    assert.match(firstPrompt, /Use quiet rock texture and crisp facets/);
    assert.doesNotMatch(firstPrompt, /Keep oak grain visible/);
    assert.match(firstPrompt, /Reduce rock mottling while keeping broad crisp facets/);
    const images = firstContent.filter((item) => item.type === "input_image");
    assert.deepEqual(images.map((item) => item.detail), ["low", "low", "high"]);
    const completedRun = (f.annotation.analysis_runs as any[])[0];
    assert.equal(completedRun.analysis_context.images.close_up.detail, "high");
    assert.equal(completedRun.analysis_context.images.close_up.width <= MAX_HIGHLIGHT_CROP_SIDE, true);
    assert.equal(completedRun.analysis_context.images.close_up.height <= MAX_HIGHLIGHT_CROP_SIDE, true);
    assert.equal(completedRun.analysis_context.guide.mode, "targeted");
    assert.equal(completedRun.analysis_context.guide.full_characters, 152);
    assert.equal(completedRun.analysis_context.guide.sent_characters, 58);
    assert.equal(completedRun.analysis_context.guide.omitted_characters, 94);
    assert.ok(completedRun.analysis_context.guide.omitted_characters > 0);
    assert.ok(completedRun.analysis_context.guide.source_version_id);
    assert.equal(completedRun.analysis_context.guide.source_version_sha256.length, 64);
    assert.match(String((calls[1][0] as { content: { text: string }[] }).content[0].text), /Keep oak grain visible/,
      "the separate novelty review still receives the complete guide");
    assert.equal(f.annotation.global_guide_learning_status, "completed");
  } finally { f.close(); }
});

test("an explicit guide reference selects the complete guide context", () => {
  const guide = "## Material rules\nUse crisp stone facets.\n\n## Timber\nKeep oak grain visible.";
  const selected = highlightGuideContext(guide, { comment: "Does the current guide rule about oak grain apply here?", turns: [] } as any);
  assert.equal(selected.mode, "full-guide");
  assert.equal(selected.text, guide);
  assert.equal(selected.omittedGuideCharacters, 0);
});

test("normal highlights use high-detail overviews and the complete guide; opt-in policy is frozen", async () => {
  const f = fixture();
  try {
    const inputs: any[] = [];
    const studio = new Studio(f.store, { async request(input) {
      inputs.push(input);
      return response({ status: "ready", instruction: "Reduce mottling across matching stone surfaces.", global_rule: "", slider_targets: {} });
    } }, () => {}, () => {});
    studio.analyzeAnnotation(f.annotation.id);
    await studio.pending;
    assert.deepEqual(inputs[0][0].content.filter((p: any) => p.type === "input_image").map((p: any) => p.detail), ["high", "high", "high"]);
    assert.match(inputs[0][0].content[0].text, /Keep oak grain visible/);
    assert.deepEqual((f.annotation.analysis_runs as any[])[0].analysis_context.policy, { version: 1, overview: "high", guide: "full" });
    const policy = { version: 1 as const, overview: "low" as const, guide: "full" as const };
    studio.analyzeAnnotation(f.annotation.id, "", policy);
    Object.assign(policy, { overview: "high" });
    await studio.pending;
    assert.equal((f.annotation.analysis_runs as any[])[1].analysis_context.policy.overview, "low");
    assert.deepEqual(inputs[1][0].content.filter((p: any) => p.type === "input_image").map((p: any) => p.detail), ["low", "low", "high"]);
    assert.throws(() => studio.analyzeAnnotation(f.annotation.id, "", { version: 2 } as any), /supported highlight/);
    assert.equal((f.annotation.analysis_runs as any[]).length, 2);
  } finally { f.close(); }
});

test("local feedback stays local while scene-wide checks still search matching instances", () => {
  const annotation: any = { base_targets: DEFAULT_WEIGHTS, points: [{ x: .2, y: .2 }],
    comment: "Only change this highlighted corner.", turns: [] };
  const prompt = annotationPrompt(annotation, "", { guideContextMode: "protected-only" });
  assert.match(prompt, /The highlighted example and any close-up are not the full edit boundary unless the user explicitly requests locality/);
  assert.match(prompt, /Search matching instances outside the crop/);
  assert.match(prompt, /Only change this highlighted corner/);
});

test("boundary, invalid and oversized locators safely omit the crop", () => {
  assert.deepEqual(boundedRegionRect([{ x: 0, y: 0 }, { x: .02, y: .02 }], 1024, 1024),
    { x: 0, y: 0, width: 45, height: 45 });
  assert.equal(boundedRegionRect([{ x: -0.01, y: 0 }, { x: .2, y: .2 }], 1024, 1024), undefined);
  assert.equal(boundedRegionRect([{ x: 0, y: 0 }, { x: 1, y: 1 }], 1024, 1024), undefined);
  assert.equal(boundedRegionRect([{ x: 0, y: 0 }, { x: .1, y: .1 }], 1024, 1024, 32), undefined);
});

test("a missing crop falls back to high-detail full-scene images and an unclear request can be retried after cancellation", async () => {
  const f = fixture(null);
  try {
    let calls = 0;
    const provider: Provider = { async request(input, options) {
      calls++;
      if (calls === 1) return new Promise<ProviderResult>((_resolve, reject) => {
        options.signal.addEventListener("abort", () => reject(Error("cancelled")), { once: true });
      });
      const content = (input[0] as { content: Record<string, unknown>[] }).content;
      assert.deepEqual(content.filter((item) => item.type === "input_image").map((item) => item.detail), ["high", "high"]);
      return response({ status: "needs_clarification", clarification_question: "Which matching surfaces should change?", instruction: "", global_rule: "", slider_targets: {} }, "retry");
    } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    studio.analyzeAnnotation(f.annotation.id);
    studio.cancel();
    await studio.pending;
    assert.equal(f.annotation.status, "analysis_failed");
    assert.equal((f.annotation.analysis_runs as any[])[0].status, "failed");
    assert.equal((f.annotation.analysis_runs as any[])[0].analysis_context.images.crop_status, "crop_unavailable");

    f.annotation.comment = "Fix this.";
    studio.analyzeAnnotation(f.annotation.id);
    await studio.pending;
    assert.equal(calls, 2);
    assert.equal(f.annotation.status, "needs_clarification");
    assert.equal(f.annotation.clarifying_question, "Which matching surfaces should change?");
    assert.equal((f.annotation.analysis_runs as any[])[1].status, "completed");
    assert.equal((f.annotation.analysis_runs as any[])[1].analysis_context.images.low_detail_overview_experiment, "not_used_fallback_high_detail");
  } finally { f.close(); }
});
