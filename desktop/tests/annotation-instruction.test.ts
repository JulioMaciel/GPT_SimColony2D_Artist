import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { annotationInstructionSource } from "../src/shared/annotations";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { sameCorrection } from "../src/shared/corrections";
import type { Annotation } from "../src/shared/types";
import { LibraryStore, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { annotationPrompt } from "../src/main/prompts";
import type { Provider, ProviderResult } from "../src/main/provider";

const ROOT = path.resolve("tests/fixtures/cathedral-30");
const REGION_02 = (JSON.parse(fs.readFileSync(path.join(ROOT, "annotations.json"), "utf8")) as {
  annotations: { id: string; comment: string; instruction: string }[];
}).annotations.find((annotation) => annotation.id === "6e1d16fd42fc4cf4ba22f08aa262d8bf")!;
const onePixelPng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
const png = (width: number, height: number) => {
  const bytes = Buffer.from(onePixelPng);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};
const image = png(1024, 1024);
const codec: ImageCodec = { inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
const resources = path.resolve("resources");

function createFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "annotation-instruction-"));
  const store = new LibraryStore(root, resources, codec);
  const scene = store.createScene({ title: "Cathedral Close", brief: "A walled medieval courtyard", tags: [], aspect: "1024x1024" });
  const parentJob = store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", "Fixture parent", []);
  const parent = store.importResult(parentJob.id, image);
  const annotation = store.createAnnotation(scene.id, parent.id,
    [{ x: .1, y: .1 }, { x: .14, y: .1 }, { x: .14, y: .14 }, { x: .1, y: .14 }],
    REGION_02.comment, image, DEFAULT_WEIGHTS);
  store.commit(() => Object.assign(annotation, {
    status: "ready",
    instruction: REGION_02.instruction,
    turns: [],
  }));
  return { root, store, scene, parent, annotation };
}

function close(root: string, store: LibraryStore) {
  store.close();
  fs.rmSync(root, { recursive: true, force: true });
}

test("Region 02 keeps the original comment in generation and checks, and relative wording stays in the analysis prompt", () => {
  const fixture = createFixture();
  try {
    const studio = new Studio(fixture.store, { async request() { throw Error("Preparing prompts must not call a provider."); } }, () => {}, () => {});
    const job = studio.prepare({ sceneId: fixture.scene.id, parentId: fixture.parent.id,
      targets: DEFAULT_WEIGHTS, note: "", annotationIds: [fixture.annotation.id] });
    const checks = job.prompt_structure?.checks;
    assert.ok(job.prompt.includes(REGION_02.comment));
    assert.ok(checks?.overview_content.includes(REGION_02.comment));
    assert.ok(checks?.detail_content.includes(REGION_02.comment));
    const prompt = annotationPrompt(fixture.annotation, "");
    assert.ok(prompt.includes(REGION_02.comment));
    assert.match(prompt, /Never replace a relative reference such as "the left one" or "the highlighted one"/);
    assert.match(prompt, /offer it only as a suggested reading/);
  } finally { close(fixture.root, fixture.store); }
});

test("edited instructions persist without a provider call, survive re-analysis, and leave submitted jobs frozen", async () => {
  const fixture = createFixture();
  let store = fixture.store;
  try {
    let providerCalls = 0;
    const quietProvider: Provider = { async request() { providerCalls++; throw Error("Instruction editing must not call a provider."); } };
    let studio = new Studio(store, quietProvider, () => {}, () => {});
    const submitted = studio.prepare({ sceneId: fixture.scene.id, parentId: fixture.parent.id,
      targets: DEFAULT_WEIGHTS, note: "", annotationIds: [fixture.annotation.id] });
    const submittedPrompt = submitted.prompt;
    assert.equal(submitted.annotation_snapshots?.[0].instruction, REGION_02.instruction);

    const editedInstruction = "Keep the left one consistent with the highlighted one across the whole image.";
    const turnsBeforeEdit = structuredClone(fixture.annotation.turns);
    studio.editAnnotationInstruction(fixture.annotation.id, editedInstruction);
    assert.equal(providerCalls, 0);
    assert.deepEqual(fixture.annotation.turns, turnsBeforeEdit, "editing does not create a clarification turn");
    assert.equal(fixture.annotation.instruction_source, "user_edited");
    assert.equal(annotationInstructionSource(fixture.annotation), "user_edited");
    assert.equal(sameCorrection(fixture.annotation, submitted.annotation_snapshots![0]), false,
      "changing the instruction invalidates an earlier review of the correction");
    assert.equal(fixture.store.find("jobs", submitted.id).prompt, submittedPrompt,
      "the previously submitted job keeps its frozen prompt");

    const nextJob = studio.prepare({ sceneId: fixture.scene.id, parentId: fixture.parent.id,
      targets: DEFAULT_WEIGHTS, note: "", annotationIds: [fixture.annotation.id] });
    assert.ok(nextJob.prompt.includes(editedInstruction));
    assert.ok(nextJob.prompt.includes(REGION_02.comment));

    store.close();
    store = new LibraryStore(fixture.root, resources, codec);
    const reopened = store.find("annotations", fixture.annotation.id);
    assert.equal(reopened.instruction, editedInstruction);
    assert.equal(reopened.instruction_source, "user_edited");
    assert.equal(store.find("jobs", submitted.id).prompt, submittedPrompt);

    const analysisInput: unknown[] = [];
    const analysisProvider: Provider = { async request(input): Promise<ProviderResult> {
      providerCalls++;
      analysisInput.push(input);
      return { text: JSON.stringify({ status: "ready", instruction: "A narrower model interpretation", global_rule: "", slider_targets: {} }),
        responseId: "edited-instruction-reanalysis", usage: {}, imageUsage: {}, revisedPrompt: "" };
    } };
    studio = new Studio(store, analysisProvider, () => {}, () => {});
    studio.analyzeAnnotation(reopened.id);
    await studio.pending;
    assert.equal(providerCalls, 1);
    assert.ok(String((analysisInput[0] as any[])[0].content[0].text).includes("Never replace a relative reference"));
    assert.equal(reopened.instruction, editedInstruction);
    assert.equal(reopened.instruction_source, "user_edited");
    assert.equal(reopened.turns.filter((turn) => turn.role === "user").length, 0);

    const afterReanalysis = studio.prepare({ sceneId: fixture.scene.id, parentId: fixture.parent.id,
      targets: DEFAULT_WEIGHTS, note: "", annotationIds: [reopened.id] });
    assert.ok(afterReanalysis.prompt.includes(editedInstruction));
    assert.doesNotMatch(afterReanalysis.prompt, /A narrower model interpretation/);
    assert.equal(store.find("jobs", submitted.id).prompt, submittedPrompt);
  } finally { close(fixture.root, store); }
});

test("legacy annotations without instruction_source are treated as generated", () => {
  const fixture = createFixture();
  let store = fixture.store;
  try {
    store.commit(() => { delete fixture.annotation.instruction_source; });
    store.close();
    store = new LibraryStore(fixture.root, resources, codec);
    const legacy = store.find("annotations", fixture.annotation.id) as Annotation;
    assert.equal(legacy.instruction_source, undefined);
    assert.equal(annotationInstructionSource(legacy), "generated");
  } finally { close(fixture.root, store); }
});
