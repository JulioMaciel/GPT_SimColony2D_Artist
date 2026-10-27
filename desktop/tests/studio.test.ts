import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  LibraryStore,
  hash,
  migrate,
  pngHeader,
  rebaseLibrary,
  type ImageCodec,
} from "../src/main/library";
import { Studio } from "../src/main/studio";
import { pendingControlRequests } from "../src/main/control-outcomes";
import {
  sanitizeProviderResponse,
  OpenAIProvider,
  parseResponse,
  jsonObject,
  type Provider,
  type ProviderResult,
} from "../src/main/provider";
import {
  DEFAULT_WEIGHTS,
  CONTROLS,
  mergeLearning,
  normalizeWeights,
  adjustWeight,
  describeWeightChange,
} from "../src/shared/art";
import { compose, GENERATION_INSTRUCTIONS, resolveMentions, validateStablePrefixPromptStructure } from "../src/main/prompts";
import { comparisonCropRegions, comparisonTransform } from "../src/main/regions";
import { CREATURE_WEIGHTS } from "../src/shared/creatures";
import { branchAnnotations, includesAnnotation } from "../src/shared/annotations";
import { latestGlobalGuide, sceneHasLatestGlobalGuide } from "../src/shared/guides";
import { WALL_FEATURES } from "../src/shared/wall-target";
import { collectUsageLedger, summarizeUsage } from "../src/shared/usage";
import { preferenceReviewResponse } from "./preference-review-fixture";
const resources = path.resolve("resources");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=",
  "base64",
);
function pngWithDimensions(width: number, height: number) {
  const bytes = Buffer.from(png);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}
const codec = {
  inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }),
};
function setup(imageCodec: ImageCodec = codec) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-test-"));
  const store = new LibraryStore(root, resources, imageCodec);
  return {
    root,
    store,
    close() {
      store.close();
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}
function scene(store: LibraryStore) {
  return store.createScene({
    title: "Old abbey",
    brief: "A stone abbey",
    tags: ["abbey"],
    aspect: "1536x1024",
  });
}
function result(overrides: Partial<ProviderResult> = {}): ProviderResult {
  let text = overrides.text;
  if (text) {
    try {
      const value = JSON.parse(text);
      if (Array.isArray(value.corrections)) {
        // Current-prompt provider fixtures report explicit progress by default;
        // legacy behavior is covered with saved records and parser tests.
        value.corrections = value.corrections.map((item: Record<string, unknown>) => item && typeof item === "object" && item.progress === undefined
          ? { ...item, progress: { version: 1, outcome: item.status === "unmet" ? "improved" : item.status === "uncertain" ? "uncertain" : "unchanged",
            evidence: `Mock comparison of the requested outcome: ${String(item.evidence || "the requested visible feature")}` } }
          : item);
        text = JSON.stringify(value);
      }
    } catch { /* Non-JSON provider responses stay unchanged for failure-path tests. */ }
  }
  return {
    responseId: "response-test",
    text: "",
    usage: { input_tokens: 20, output_tokens: 10 },
    imageUsage: { input_tokens: 10, output_tokens: 5 },
    revisedPrompt: "",
    ...overrides,
    ...(text !== undefined ? { text } : {}),
  };
}
function imported(store: LibraryStore, sceneId: string, parentId = "") {
  return store.importResult(
    store.prepare(sceneId, parentId, DEFAULT_WEIGHTS, "", "frozen prompt", [])
      .id,
    png,
  );
}
function highlight(store: LibraryStore, sceneId: string, revisionId: string,
  comment: string, status = "ready", instruction = comment, guide = png) {
  const annotation = store.createAnnotation(sceneId, revisionId, [
    { x: 0.1, y: 0.1 }, { x: 0.8, y: 0.1 }, { x: 0.8, y: 0.8 },
  ], comment, guide, DEFAULT_WEIGHTS);
  store.commit(() => Object.assign(annotation, { status, instruction }));
  return annotation;
}

test("comparison canvases normalize proportional size changes and reject aspect changes", () => {
  assert.deepEqual(comparisonTransform({ width: 1536, height: 1024 }, { width: 768, height: 512 }), {
    method: "resize", source_width: 1536, source_height: 1024,
    comparison_width: 768, comparison_height: 512, scale_x: .5, scale_y: .5,
  });
  assert.equal(comparisonTransform({ width: 768, height: 512 }, { width: 768, height: 512 })?.method, "identity");
  assert.equal(comparisonTransform({ width: 1024, height: 1024 }, { width: 768, height: 512 }), undefined);

  const edgeRegions = comparisonCropRegions([
    { x: .005, y: .08 }, { x: .035, y: .08 }, { x: .035, y: .14 }, { x: .005, y: .14 },
  ], 768, 512, true);
  assert.deepEqual(edgeRegions.map((item) => item.view), ["north", "east", "south"]);
  for (const [index, item] of edgeRegions.entries()) {
    assert.ok(item.rect.x >= Math.floor(768 * index / 3));
    assert.ok(item.rect.x + item.rect.width <= Math.ceil(768 * (index + 1) / 3));
    assert.ok(item.rect.y >= 0 && item.rect.y + item.rect.height <= 512);
  }
});

test("creature correction detail uses normalized N/E/S crops and records inherited localization fallbacks", async () => {
  const cropCodec: ImageCodec = {
    inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
    resize: (_bytes, width, height) => pngWithDimensions(width, height),
    crop: (_bytes, rect) => Buffer.concat([pngWithDimensions(rect.width, rect.height), Buffer.from(`crop-${rect.x}-${rect.y}`)]),
  };
  const f = setup(cropCodec);
  try {
    const creature = f.store.createCreature({ kind: "pawn", species: "human", gender: "female", profession: "blacksmith", aspect: "768x512" });
    const parentBytes = Buffer.concat([pngWithDimensions(768, 512), Buffer.from("parent-canvas")]);
    const initial = f.store.prepare(creature.id, "", CREATURE_WEIGHTS, "", "fixture parent", []);
    const firstParent = f.store.importResult(initial.id, parentBytes);
    const mark = highlight(f.store, creature.id, firstParent.id, "Make the torso and arm boundary less pronounced.", "ready",
      "Soften the internal torso and arm separation.", parentBytes);
    mark.points = [{ x: .405, y: .31 }, { x: .45, y: .31 }, { x: .45, y: .51 }, { x: .405, y: .51 }];
    // A changed current Parent exercises the inherited-locator path without touching any library artwork.
    const intervening = f.store.prepare(creature.id, firstParent.id, CREATURE_WEIGHTS, "", "moved-feature fixture", []);
    const movedParent = f.store.importResult(intervening.id, Buffer.concat([pngWithDimensions(768, 512), Buffer.from("feature-moved") ]));
    const providerPng = Buffer.concat([pngWithDimensions(1536, 1024), Buffer.from("transparent-alpha-fixture")]);
    const detailBodies: unknown[][] = [];
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) return result({ image: providerPng });
      if (JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK")) detailBodies.push(input);
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: "unmet",
        evidence: "The marked internal boundary is still prominent.", repair_instruction: "Soften the boundary.",
        progress: { version: 1, outcome: "unchanged", evidence: "The requested boundary has not improved." },
        remaining_regions: [{ x: .4, y: .3, width: .05, height: .2 }] }] }) });
    } }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: creature.id, parentId: movedParent.id, targets: CREATURE_WEIGHTS,
      note: "Make the separation less evident.", annotationIds: [mark.id] });
    await studio.pending;

    const job = f.store.find("jobs", jobId), review = job.correction_review!;
    assert.equal(review.crop_evidence?.status, "available");
    assert.deepEqual(review.crops?.map((crop) => crop.view), ["north", "east", "south"]);
    assert.ok(review.crops?.every((crop) => crop.rect.width > 0 && crop.rect.height > 0 &&
      crop.rect.x >= 0 && crop.rect.x + crop.rect.width <= 768 && crop.rect.y >= 0 && crop.rect.y + crop.rect.height <= 512));
    assert.ok(review.crops?.every((crop) => crop.result_original_width === 1536 && crop.result_original_height === 1024));
    assert.ok(review.crops?.every((crop) => crop.result_transform?.method === "resize" && crop.result_transform.scale_x === .5));
    assert.ok(review.crops?.every((crop) => crop.inherited_locator && crop.localization?.includes("inherited")));
    assert.ok(review.crops?.every((crop) => crop.localization_note?.includes("may have moved")));
    assert.equal(review.crop_evidence?.result.sha256, hash(providerPng), "the provider PNG, including its alpha-bearing source bytes, remains the recorded original");
    assert.equal(review.crop_evidence?.result.comparison_sha256, hash(pngWithDimensions(768, 512)));
    assert.equal(detailBodies.length, 1);
    const detailText = JSON.stringify(detailBodies[0]);
    assert.match(detailText, /Resized crops are comparison-scale pixels, never native provider pixels/);
    assert.match(detailText, /locate moved or uncertain features/i);
    assert.match(detailText, /Parent comparison close-up/);
    assert.match(detailText, /Result comparison close-up/);
    const savedRevision = f.store.revision(job.result_revision_id!);
    assert.equal(savedRevision.width, 768);
    assert.equal(savedRevision.height, 512);
    assert.equal(hash(f.store.image(savedRevision.image_path)), hash(pngWithDimensions(768, 512)));
  } finally { f.close(); }
});

test("equal-size creature crops use identity transforms when resizing is unavailable", async () => {
  const identityCodec: ImageCodec = {
    inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
    crop: (_bytes, rect) => pngWithDimensions(rect.width, rect.height),
  };
  const f = setup(identityCodec);
  try {
    const creature = f.store.createCreature({ kind: "pawn", species: "human", gender: "female", profession: "blacksmith", aspect: "768x512" });
    const parent = f.store.importResult(f.store.prepare(creature.id, "", CREATURE_WEIGHTS, "", "fixture parent", []).id,
      pngWithDimensions(768, 512));
    const mark = highlight(f.store, creature.id, parent.id, "Soften a boundary.", "ready", "Soften it.", pngWithDimensions(768, 512));
    mark.points = [{ x: .4, y: .3 }, { x: .45, y: .3 }, { x: .45, y: .5 }, { x: .4, y: .5 }];
    const studio = new Studio(f.store, { async request(_input, options) {
      if (options.image) return result({ image: pngWithDimensions(768, 512) });
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: "unmet",
        evidence: "The boundary remains.", repair_instruction: "Soften it.",
        progress: { version: 1, outcome: "unchanged", evidence: "The boundary has not improved." },
        remaining_regions: [{ x: .4, y: .3, width: .05, height: .2 }] }] }) });
    } }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: creature.id, parentId: parent.id, targets: CREATURE_WEIGHTS,
      note: "Soften it.", annotationIds: [mark.id] });
    await studio.pending;
    const review = f.store.find("jobs", jobId).correction_review!;
    assert.equal(review.crop_evidence?.status, "available");
    assert.equal(review.crop_evidence?.result.transform?.method, "identity");
    assert.equal(review.crop_evidence?.result.transform?.scale_x, 1);
    assert.deepEqual(review.crops?.map((crop) => crop.view), ["north", "east", "south"]);
    assert.ok(review.crops?.every((crop) => crop.result_transform?.method === "identity"));
  } finally { f.close(); }
});

test("comparison detail records why crops are unavailable for missing crop support, bad aspect, and malformed results", async () => {
  const cases = [
    { name: "missing crop support", resultSize: [768, 512] as const, crop: false, malformed: false, expected: /crop extraction/ },
    { name: "unsupported aspect", resultSize: [1024, 1024] as const, crop: true, malformed: false, expected: /aspect ratio/ },
    { name: "malformed image", resultSize: [768, 512] as const, crop: true, malformed: true, expected: /could not be decoded/ },
  ];
  for (const scenario of cases) {
    const testCodec: ImageCodec = {
      inspect: (bytes) => {
        if (bytes.includes(Buffer.from("malformed-result"))) throw Error("PNG decoder rejected the fixture.");
        return { ...pngHeader(bytes), thumbnail: bytes };
      },
      resize: (_bytes, width, height) => pngWithDimensions(width, height),
      ...(scenario.crop ? { crop: (_bytes: Buffer, rect: import("../src/shared/types").PixelRect) => pngWithDimensions(rect.width, rect.height) } : {}),
    };
    const f = setup(testCodec);
    try {
      const creature = f.store.createCreature({ kind: "pawn", species: "human", gender: "female", profession: "blacksmith", aspect: "768x512" });
      const parent = f.store.importResult(f.store.prepare(creature.id, "", CREATURE_WEIGHTS, "", "fixture parent", []).id,
        pngWithDimensions(768, 512));
      const mark = highlight(f.store, creature.id, parent.id, "Soften one internal boundary.", "ready", "Soften it.", pngWithDimensions(768, 512));
      mark.points = [{ x: .4, y: .3 }, { x: .45, y: .3 }, { x: .45, y: .5 }, { x: .4, y: .5 }];
      const providerPng = Buffer.concat([pngWithDimensions(scenario.resultSize[0], scenario.resultSize[1]), ...(scenario.malformed ? [Buffer.from("malformed-result")] : [])]);
      const detailBodies: unknown[][] = [];
      const studio = new Studio(f.store, { async request(input, options) {
        if (options.image) return result({ image: providerPng });
        if (JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK")) detailBodies.push(input);
        return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: "unmet",
          evidence: "The boundary remains visible.", repair_instruction: "Soften it.",
          progress: { version: 1, outcome: "unchanged", evidence: "The boundary has not improved." },
          remaining_regions: [{ x: .4, y: .3, width: .05, height: .2 }] }] }) });
      } }, () => {}, () => {});
      const jobId = studio.generate({ sceneId: creature.id, parentId: parent.id, targets: CREATURE_WEIGHTS,
        note: "Soften the boundary.", annotationIds: [mark.id] });
      await studio.pending;
      const review = f.store.find("jobs", jobId).correction_review!;
      assert.equal(review.crop_evidence?.status, "unavailable", scenario.name);
      assert.match(review.crop_evidence?.reason || "", scenario.expected, scenario.name);
      assert.equal(review.crops?.length, 0, scenario.name);
      if (scenario.malformed) {
        assert.equal(review.status, "failed", scenario.name);
        assert.match(review.error || "", /could not be decoded/);
        assert.equal(detailBodies.length, 0, "malformed output is not sent as whole-image evidence");
      } else {
        assert.equal(detailBodies.length, 1, scenario.name);
        assert.match(JSON.stringify(detailBodies[0]), /No additional crop evidence is supplied/);
        assert.match(JSON.stringify(detailBodies[0]), /whole-image evidence/);
      }
    } finally { f.close(); }
  }
});

test("equivalent highlight submissions are idempotent and legacy duplicate copies enter the request only once", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const mark = highlight(f.store, s.id, parent.id, "Remove the terrain grid.", "queued", "");
    const repeated = f.store.createAnnotation(s.id, parent.id, mark.points, mark.comment, png, DEFAULT_WEIGHTS);
    assert.equal(mark.id, repeated.id);
    assert.equal(f.store.data.annotations.length, 1);
    const analyzed = { ...structuredClone(mark), id: "legacy-duplicate", status: "ready", instruction: mark.comment };
    f.store.commit((data) => { data.annotations.push(analyzed); });
    const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const job = studio.prepare({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [], focusAnnotationId: mark.id });
    assert.deepEqual(job.annotation_ids, [analyzed.id]);
    assert.equal(job.focus_annotation_id, analyzed.id);
    assert.equal(job.references.filter((reference) => reference.role === "Target region guide").length, 1);
    assert.equal(f.store.data.annotations.length, 2);
    f.store.commit(() => { mark.excluded_from_refinement = true; analyzed.excluded_from_refinement = true; });
    assert.notEqual(f.store.createAnnotation(s.id, parent.id, mark.points, mark.comment, png, DEFAULT_WEIGHTS).id, mark.id);
  } finally { f.close(); }
});

test("clean evidence checks stop a disputed verdict without another image and exclude historical locator pixels", async () => {
  const full = fs.readFileSync(path.resolve("tests/fixtures/stronghold-ruins.png"));
  const locator = Buffer.concat([full, Buffer.from("historical grid locator")]);
  const f = setup();
  try {
    const s = scene(f.store), parent = f.store.importResult(f.store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "initial", []).id, full);
    const mark = highlight(f.store, s.id, parent.id, "Remove the terrain grid.", "ready", "Remove it.", locator);
    let images = 0, checks = 0;
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) { images++; return result({ image: full }); }
      checks++;
      const sent = JSON.stringify(input), detail = sent.includes("INDEPENDENT DETAIL CHECK");
      assert.doesNotMatch(sent, /Target region guide —/);
      assert.ok(!sent.includes(locator.toString("base64")));
      assert.match(sent, /REQUEST LOCATIONS IN CLEAN IMAGES/);
      assert.match(sent, /remaining_regions/);
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: detail ? "unmet" : "satisfied",
        evidence: detail ? "A square patch appears beside the right path." : "The lawn has no visible square cell lines.",
        repair_instruction: detail ? "Remove that patch." : "", visible_change: "unchanged",
        remaining_regions: detail ? [{ x: .7, y: .6, width: .1, height: .1 }] : [] }] }) });
    } }, () => {}, () => {});
    const id = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", id);
    assert.equal(images, 1); assert.equal(checks, 2);
    assert.equal(job.correction_review?.status, "uncertain");
    assert.equal(job.automatic_correction?.stop_reason, "review_required");
    assert.equal(job.automatic_correction?.next_job_id, undefined);
    assert.equal(f.store.data.revisions.length, 2);
    studio.checkCorrections(id); await studio.pending;
    assert.equal(images, 1); assert.equal(checks, 4);
  } finally { f.close(); }
});

test("unverified control-only requests carry forward until checked and wall controls receive positive geometry targets", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    let images = 0;
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) {
        images++;
        if (images > 1) assert.match(JSON.stringify(input), /CONTROL OUTCOMES STILL TO VERIFY/);
        return result({ image: png });
      }
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: "control-texture", status: images === 1 ? "unmet" : "satisfied",
        evidence: images === 1 ? "The grass still has dense fine marks." : "The requested sparse surface marks are visible.",
        repair_instruction: images === 1 ? "Remove excess surface marks." : "", visible_change: images === 1 ? "unchanged" : "changed",
        remaining_regions: images === 1 ? [{ x: .1, y: .1, width: .2, height: .2 }] : [] }] }) });
    } }, () => {}, () => {});
    const targets = { ...DEFAULT_WEIGHTS, texture: 12 };
    const id = studio.generate({ sceneId: s.id, parentId: parent.id, targets, note: "", annotationIds: [] });
    await studio.pending;
    const root = f.store.find("jobs", id), child = f.store.find("jobs", root.automatic_correction!.next_job_id!);
    assert.equal(images, 2);
    assert.deepEqual(root.annotation_ids, []);
    assert.deepEqual(child.control_requests, root.control_requests);
    assert.equal(child.automatic_correction?.stop_reason, "passed");
    assert.equal(studio.prepare({ sceneId: s.id, parentId: child.result_revision_id, targets, note: "", annotationIds: [] }).control_requests, undefined);
    const wall = studio.prepare({ sceneId: s.id, parentId: child.result_revision_id,
      targets: { ...targets, wall_faces: 8 }, note: "", annotationIds: [] });
    assert.ok(wall.references.some((reference) => reference.role === "Wall construction target" && reference.target_annotation_ids?.includes("control-wall_faces")));
    assert.match(wall.prompt_structure!.checks!.overview_content, /control-wall_faces/);
    assert.match(wall.prompt_structure!.checks!.overview_content, /left_lateral_face/);
  } finally { f.close(); }
});

test("saved completed image recovery is offline, idempotent and leaves the candidate unchecked", () => {
  const f = setup();
  let reopened: LibraryStore | undefined;
  try {
    const s = scene(f.store), parent = imported(f.store, s.id), job = f.store.prepare(s.id, parent.id, DEFAULT_WEIGHTS, "", "request", []);
    const folder = path.join(f.root, "jobs", job.id);
    fs.writeFileSync(path.join(folder, "generated.png"), png);
    fs.writeFileSync(path.join(folder, "response.json"), JSON.stringify({ response_id: "saved-response", provider_status: "completed", provider_http_status: 200,
      scene_id: "untrusted-metadata-scene", state: "accepted", usage: { input_tokens: 12 } }));
    f.store.commit(() => { job.state = "generating"; job.response_id = "saved-response"; });
    f.store.close(); reopened = new LibraryStore(f.root, resources, codec);
    assert.equal(reopened.find("jobs", job.id).saved_result_available, true);
    const revision = reopened.recoverSavedResult(job.id);
    assert.equal(revision.status, "candidate");
    assert.equal(revision.scene_id, s.id);
    assert.equal(reopened.scene(s.id).accepted_revision_id, "");
    assert.equal(reopened.find("jobs", job.id).recovered_result?.review_pending, true);
    assert.equal(reopened.find("jobs", job.id).automatic_correction?.stop_reason, "review_required");
    assert.equal(reopened.recoverSavedResult(job.id).id, revision.id);
    assert.equal(reopened.data.revisions.length, 2);
    assert.equal(hash(fs.readFileSync(revision.image_path)), hash(png));
  } finally { reopened?.close(); f.close(); }
});

test("legacy unverified controls survive automatic ancestors and stop carrying after a confirmed outcome", () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const targets = { ...DEFAULT_WEIGHTS, texture: 12 };
    const changed = f.store.prepare(s.id, parent.id, targets, "", "legacy control request", []);
    const first = f.store.importResult(changed.id, png);
    const redraw = f.store.prepare(s.id, first.id, targets, "", "legacy redraw", []);
    const second = f.store.importResult(redraw.id, png);
    const controls = pendingControlRequests("scenes", targets, second, redraw, f.store.data.jobs);
    assert.deepEqual(controls.map((request) => request.control_key), ["texture"]);
    assert.equal(controls[0].from_value, DEFAULT_WEIGHTS.texture);
    assert.equal(controls[0].revision_id, parent.id);
    f.store.commit(() => { changed.correction_review = { id: "control-check", created_at: "now", status: "passed", corrections: [{
      annotation_id: "control-texture", status: "satisfied", evidence: "The selected surface treatment is visible.", repair_instruction: "" }] }; });
    assert.deepEqual(pendingControlRequests("scenes", targets, second, redraw, f.store.data.jobs), []);
  } finally { f.close(); }
});

test("image usage is recovered from the provider aggregate without counting it twice", () => {
  const aggregate = { input_tokens: 6032, output_tokens: 343, total_tokens: 6375,
    input_tokens_details: { image_tokens: 5664, text_tokens: 368 } };
  const response = { id: "saved-aggregate", status: "completed", output: [{ type: "image_generation_call", result: png.toString("base64") }],
    tool_usage: { image_gen: aggregate } };
  assert.deepEqual(sanitizeProviderResponse(response).imageUsage, aggregate);
  assert.deepEqual(parseResponse(response).imageUsage, aggregate);
  response.output[0] = { ...response.output[0], usage: { output_tokens: 7 } } as typeof response.output[number];
  assert.deepEqual(parseResponse(response).imageUsage, { output_tokens: 7 });
});

test("startup finalizes a valid saved covered-rule response and refuses recovery when its source changed", async () => {
  for (const changed of [false, true]) {
    const f = setup(); let reopened: LibraryStore | undefined;
    try {
      const s = scene(f.store), parent = imported(f.store, s.id);
      const rule = f.store.guide()!.rules![0].text;
      const mark = highlight(f.store, s.id, parent.id, "Use the existing drawing language.");
      let calls = 0;
      const studio = new Studio(f.store, { async request(input) {
        calls++;
        return result({ text: JSON.stringify(calls === 1 ? { status: "ready", instruction: mark.comment, global_rule: rule, slider_targets: {} }
          : preferenceReviewResponse(input, { decision: "covered", reason: "The existing rule already covers this request.", citationText: rule })) });
      } }, () => {}, () => {});
      studio.analyzeAnnotation(mark.id); await studio.pending;
      assert.equal(mark.global_guide_learning_status, "completed_no_change");
      const guideCount = f.store.data.guides.length;
      f.store.commit(() => {
        mark.global_guide_learning_status = "updating";
        (mark.guide_rule_reviews as Record<string, unknown>[])[0].status = "reviewing";
        if (changed) mark.comment = "Change the requested preference.";
      });
      f.store.close(); reopened = new LibraryStore(f.root, resources, codec);
      assert.equal(reopened.find("annotations", mark.id).global_guide_learning_status, changed ? "failed" : "completed_no_change");
      assert.equal(reopened.data.guides.length, guideCount);
      assert.equal(calls, 2);
    } finally { reopened?.close(); f.close(); }
  }
});

test("new random scenes use saved drawing history immediately and after reopening the library", (context) => {
  const f = setup();
  context.mock.method(Math, "random", () => 0.02);
  const createRandom = (store: LibraryStore) => store.createScene({
    title: "", brief: "", tags: [], aspect: "1536x1024", random: true,
  });
  try {
    const first = createRandom(f.store);
    assert.equal(first.biome, "Forest");
    assert.equal(createRandom(f.store).biome, "Forest");
    // Empty and failed requests are not drawings; rejected saved images still are.
    const failed = f.store.prepare(first.id, "", DEFAULT_WEIGHTS, "", "failed request", []);
    f.store.commit(() => { failed.state = "generation_failed"; });
    assert.equal(createRandom(f.store).biome, "Forest");
    f.store.decide(imported(f.store, first.id).id, "rejected");
    const next = createRandom(f.store);
    assert.equal(next.biome, "Jungle");
    assert.match(next.title, /^Jungle · /);
    assert.match(next.brief, /jungle environment/);
    assert.ok(next.tags.includes("jungle"));
    f.store.close();
    const reopened = new LibraryStore(f.root, resources, codec);
    try { assert.equal(createRandom(reopened).biome, "Jungle"); }
    finally { reopened.close(); }
  } finally { f.close(); }
});

test("global-rule freshness requires a generated image from this scene and the latest applied guide", () => {
  const f = setup();
  try {
    const s = scene(f.store), guide = f.store.guide()!;
    assert.equal(latestGlobalGuide(f.store.data)?.id, guide.id);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
    const queued = f.store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "queued", []);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
    const importedPng = f.store.importResult(queued.id, png);
    assert.ok(importedPng.guide_ids.includes(guide.id));
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
    const other = scene(f.store);
    f.store.importResult(f.store.prepare(other.id, "", DEFAULT_WEIGHTS, "", "other scene", []).id, png, true);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
    const generated = f.store.importResult(f.store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "generated", []).id, png, true);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), true);
    // Selecting or rejecting an older result does not undo the fact it was tried.
    f.store.decide(generated.id, "rejected");
    f.store.saveGuide("Environment-only update.", "environment");
    f.store.saveGuide("Scene-only update.", "scene", s.id);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), true);
    const updated = f.store.saveGuide("Updated global rules.", "global");
    assert.equal(latestGlobalGuide(f.store.data)?.id, updated.id);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
    f.store.commit(() => f.store.data.guides.push({ ...updated, id: "unsaved-guide", status: "draft" }));
    assert.equal(latestGlobalGuide(f.store.data)?.id, updated.id);
    const restored = f.store.saveGuide(guide.text, "global", "", { restored_from_id: guide.id });
    assert.notEqual(restored.id, guide.id);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
  } finally { f.close(); }
});

test("latest-rule redraw uses the brief and base controls, preserving version edits and kept artwork", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    f.store.decide(parent.id, "accepted");
    const annotation = highlight(f.store, s.id, parent.id, "A version-only correction.");
    const draftTargets = { ...DEFAULT_WEIGHTS, texture: 2 };
    f.store.saveDraft(s.id, parent.id, draftTargets, "A version-only edit note.", [annotation.id], annotation.id);
    f.store.addReference(s.id, parent.image_path, "Layout");
    const guide = f.store.saveGuide("Latest global drawing rule: use quiet stone planes.", "global");
    f.store.saveGuide("Environment drawing rule: use legible paths.", "environment");
    f.store.saveGuide("Scene content rule: keep an abbey courtyard.", "scene", s.id);
    const before = structuredClone({ revision: parent, draft: f.store.data.refinement_drafts, annotation });
    let requests = 0;
    const studio = new Studio(f.store, { async request(input, options) {
      requests++;
      assert.equal(options.image, true);
      assert.equal(options.edit, false);
      const sent = JSON.stringify(input);
      assert.match(sent, /A stone abbey/);
      assert.match(sent, /Latest global drawing rule/);
      assert.match(sent, /Environment drawing rule/);
      assert.match(sent, /Scene content rule/);
      assert.doesNotMatch(sent, /Outline emphasis:\s*60|Shading depth:\s*40/);
      assert.doesNotMatch(sent, /version-only|REQUIRED HIGHLIGHTED CORRECTIONS|PARENT IMAGE/);
      return result({ image: png });
    } }, () => {}, () => { throw Error("Redraw must not change saved global controls"); });
    const jobId = studio.redrawLatest(s.id);
    assert.throws(() => studio.redrawLatest(s.id), /current request/);
    await studio.pending;
    const job = f.store.find("jobs", jobId), revision = f.store.revision(job.result_revision_id);
    assert.equal(requests, 1);
    assert.equal(job.state, "imported");
    assert.equal(job.parent_id, "");
    assert.equal(job.note, "");
    assert.deepEqual(job.targets, DEFAULT_WEIGHTS);
    assert.deepEqual(job.annotation_snapshots, []);
    assert.equal(job.automatic_correction, undefined);
    assert.ok(job.guide_ids.includes(guide.id));
    assert.equal(job.references.some((ref) => ref.role === "Master style"), false);
    assert.ok(job.references.some((ref) => ref.role === "Layout"));
    assert.equal(job.references.some((ref) => /Parent|correction|Target region/.test(ref.role)), false);
    assert.equal(revision.parent_id, "");
    assert.equal(revision.status, "candidate");
    assert.equal(f.store.scene(s.id).accepted_revision_id, parent.id);
    assert.deepEqual(parent, before.revision);
    assert.deepEqual(f.store.data.refinement_drafts, before.draft);
    assert.deepEqual(annotation, before.annotation);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), true);
    assert.throws(() => studio.redrawLatest(s.id), /already has a drawing/);
    const normal = studio.prepare({ sceneId: s.id, parentId: parent.id, targets: draftTargets,
      note: "A version-only edit note.", annotationIds: [], focusAnnotationId: annotation.id });
    assert.equal(normal.parent_id, parent.id);
    assert.match(normal.prompt, /version-only edit note/);
    assert.deepEqual(normal.annotation_ids, [annotation.id]);
    f.store.close();
    const reopened = new LibraryStore(f.root, resources, codec);
    try { assert.equal(sceneHasLatestGlobalGuide(reopened.data, s.id), true); }
    finally { reopened.close(); }
  } finally { f.close(); }
});

test("failed and old-guide retries leave the latest-rule redraw available", async () => {
  const f = setup();
  try {
    const s = scene(f.store), originalGuide = f.store.guide()!;
    let fail = true;
    const studio = new Studio(f.store, { async request() {
      if (fail) throw Error("Mock generation failed");
      return result({ image: png });
    } }, () => {}, () => {});
    const failedId = studio.redrawLatest(s.id);
    await studio.pending;
    assert.equal(f.store.find("jobs", failedId).state, "generation_failed");
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
    const latest = f.store.saveGuide("Newer global art rules after a failed request.", "global");
    fail = false;
    studio.runJob(failedId);
    await studio.pending;
    const oldJob = f.store.find("jobs", failedId);
    assert.ok(oldJob.result_revision_id);
    assert.deepEqual(oldJob.guide_ids, [originalGuide.id]);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
    const latestId = studio.redrawLatest(s.id);
    await studio.pending;
    assert.deepEqual(f.store.find("jobs", latestId).guide_ids, [latest.id]);
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), true);
    f.store.saveGuide("Another global rule update.", "global");
    assert.equal(sceneHasLatestGlobalGuide(f.store.data, s.id), false);
  } finally { f.close(); }
});

test("latest-rule redraw requires a global guide and keeps practice in its score workflow", () => {
  const f = setup();
  try {
    const s = scene(f.store), practice = f.store.createScene({ title: "", brief: "", tags: [], aspect: "1536x1024", practice: true });
    const studio = new Studio(f.store, { async request() { throw Error("No request expected"); } }, () => {}, () => {});
    assert.throws(() => studio.redrawLatest(practice.id), /scores and feedback/);
    f.store.commit(() => { f.store.data.guides = []; });
    assert.throws(() => studio.redrawLatest(s.id), /Save global drawing instructions/);
    assert.equal(f.store.data.jobs.length, 0);
  } finally { f.close(); }
});

test("saved highlights reach the image request without Apply to draft, including unfinished reviews", async () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store), parent = imported(fixture.store, s.id);
    const ready = highlight(fixture.store, s.id, parent.id,
      "Remove the second floor", "ready", "Replace the raised platform with ground-level timber.");
    const unresolved = highlight(fixture.store, s.id, parent.id,
      "Avoid cliffs; use a wall of rocks", "needs_clarification", "Obsolete interpretation");
    fixture.store.commit(() => unresolved.turns.push({ role: "user", text: "Use separate rocks around the entire boundary." }));
    let sent = "";
    const imageInputs: unknown[][] = [];
    const studio = new Studio(fixture.store, {
      async request(input, options) {
        if (!options.image) return result({ text: JSON.stringify({ corrections: [ready, unresolved].map((annotation) => ({
          annotation_id: annotation.id, status: "satisfied", evidence: "The requested change is visible.", repair_instruction: "",
        })) }) });
        assert.equal(options.edit, true);
        assert.equal((input[0] as { role: string }).role, "developer");
        sent = JSON.stringify(input);
        imageInputs.push(input);
        return result({ image: png });
      },
    }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id,
      targets: DEFAULT_WEIGHTS, note: "Revisit my region instructions", annotationIds: [] });
    await studio.pending;
    const job = fixture.store.find("jobs", jobId);
    assert.equal(job.state, "imported");
    assert.equal(job.prompt_structure?.version, 3);
    assert.equal((imageInputs[0][0] as any).content[0].text, job.prompt_structure!.developer_policy);
    assert.equal((imageInputs[0][1] as any).content[0].text, job.prompt_structure!.user_content);
    assert.equal(((job.prompt_structure!.user_content.match(/Remove the second floor/g)) || []).length, 1);
    assert.equal(((job.prompt_structure!.user_content.match(/Revisit my region instructions/g)) || []).length, 1);
    assert.equal(job.correction_review?.status, "passed");
    assert.deepEqual(job.annotation_ids, [ready.id, unresolved.id]);
    assert.equal(job.references.filter((ref) => ref.role === "Target region guide").length, 2);
    assert.match(sent, /Remove the second floor/);
    assert.match(sent, /Replace the raised platform/);
    assert.match(sent, /Avoid cliffs; use a wall of rocks/);
    assert.match(sent, /Use separate rocks around the entire boundary/);
    assert.doesNotMatch(sent, /Obsolete interpretation/);
    assert.match(sent, /Requested replacements and removals take precedence/);
    assert.equal((job.annotation_snapshots as { revision_id: string }[])[0].revision_id, parent.id);
    fixture.store.commit(() => { ready.comment = "Later changed comment"; });
    assert.match(job.prompt, /Remove the second floor/);
    assert.equal((job.annotation_snapshots as { comment: string }[])[0].comment, "Remove the second floor");
    assert.equal(fixture.store.data.refinement_drafts.length, 0);
  } finally { fixture.close(); }
});

test("version 3 prompts freeze authority, keep dynamic evidence once, and invalidate stable identity on guide changes", () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const annotation = highlight(f.store, s.id, parent.id, "Turn the chest north and remove its raised lid.", "ready",
      "Turn the chest north and remove its raised lid.");
    const studio = new Studio(f.store, { async request() { throw Error("No provider request expected"); } }, () => {}, () => {});
    const first = studio.prepare({ sceneId: s.id, parentId: parent.id,
      targets: { ...DEFAULT_WEIGHTS, svg_style: 33, shading: 15 },
      note: "Keep the square camera and brighten the existing stone lines.", annotationIds: [], includeStyleChanges: true });
    const structure = first.prompt_structure!;
    assert.equal(structure.version, 3);
    assert.ok(structure.stable_input_hash);
    assert.match(structure.developer_policy, /PROMPT AUTHORITY — VERSION 3/);
    assert.match(structure.developer_policy, /No isometric view/);
    const order = ["Protected camera", "latest explicit user note", "User-selected controls", "Saved explicit preferences outrank", "score-inferred preferences outrank"]
      .map((label) => structure.developer_policy.indexOf(label));
    order.push(structure.developer_policy.lastIndexOf("baseline style"));
    assert.ok(order.every((index) => index >= 0));
    assert.ok(order.every((index, position) => position === 0 || order[position - 1] < index));
    assert.match(structure.user_content, /SVG drawing style: make a slight decrease relative to the Parent, toward more organic controlled contours/);
    assert.match(structure.user_content, /drawing treatment, not a file-format control/);
    assert.match(structure.user_content, /Shading depth: make a pronounced decrease relative to the Parent.*finish below the documented base-style level/);
    assert.match(structure.user_content, /Never override camera/);
    assert.equal((structure.user_content.match(/Turn the chest north and remove its raised lid\./g) || []).length, 1);
    assert.equal((structure.user_content.match(/Keep the square camera and brighten the existing stone lines\./g) || []).length, 1);
    assert.equal((structure.checks!.overview_content.match(/Turn the chest north and remove its raised lid\./g) || []).length, 1);
    assert.equal((structure.checks!.detail_content.match(/Keep the square camera and brighten the existing stone lines\./g) || []).length, 1);

    f.store.commit(() => { s.brief = "A walled stone abbey with a rain barrel."; });
    const sameStableInputs = studio.prepare({ sceneId: s.id, parentId: parent.id,
      targets: { ...DEFAULT_WEIGHTS, svg_style: 50, shading: 24 }, note: "A different scene request.", annotationIds: [] });
    assert.equal(sameStableInputs.prompt_structure!.developer_policy, structure.developer_policy);
    assert.equal(sameStableInputs.prompt_structure!.stable_input_hash, structure.stable_input_hash);
    assert.notEqual(sameStableInputs.prompt_structure!.user_content, structure.user_content);

    f.store.saveGuide("A new explicit guide revision for this comparison.", "global");
    const changedGuide = studio.prepare({ sceneId: s.id, parentId: parent.id,
      targets: { ...DEFAULT_WEIGHTS, svg_style: 50, shading: 24 }, note: "A different scene request.", annotationIds: [] });
    assert.equal(changedGuide.prompt_structure!.developer_policy, structure.developer_policy);
    assert.notEqual(changedGuide.prompt_structure!.stable_input_hash, structure.stable_input_hash);
  } finally { f.close(); }
});

test("stable-prefix/v1 freezes scene guides without the creature master and records cache identity", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    f.store.saveGuide("Stable guide preference: keep stone marks quiet and crisp.", "global");
    f.store.addReference(s.id, parent.image_path, "Layout reference");
    const requests: unknown[][] = [], optionsSeen: any[] = [];
    const studio = new Studio(f.store, { async request(input, options) {
      requests.push(structuredClone(input)); optionsSeen.push(options);
      return result({ image: png });
    } }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id,
      targets: { ...DEFAULT_WEIGHTS, svg_style: 33, shading: 15 }, note: "Vary this edit note.",
      annotationIds: [], promptExperiment: "stable-prefix/v1" });
    await studio.pending;
    const sent = requests[0] as any[];
    assert.deepEqual(sent.map((message) => message.role), ["developer", "user", "user"]);
    assert.equal(f.store.find("jobs", jobId).prompt_structure?.version, 4);
    const stableMessage = sent[1], dynamicMessage = sent[2];
    const stableText = stableMessage.content.filter((part: any) => part.type === "input_text").map((part: any) => part.text).join("\n");
    const dynamicText = dynamicMessage.content.filter((part: any) => part.type === "input_text").map((part: any) => part.text).join("\n");
    assert.match(stableText, /Stable guide preference: keep stone marks quiet and crisp/);
    assert.doesNotMatch(stableText, /Master style|MASTER STYLE REFERENCES/);
    assert.doesNotMatch(stableText, /Vary this edit note|SCENE BRIEF|PARENT IMAGE/);
    assert.match(dynamicText, /Vary this edit note/);
    assert.match(dynamicText, /SCENE BRIEF/);
    assert.match(dynamicText, /PARENT IMAGE/);
    assert.equal(stableMessage.content.some((part: any) => part.type === "input_image"), false);
    assert.ok(dynamicMessage.content.some((part: any) => part.type === "input_image"));
    const breakpoints = sent.flatMap((message) => message.content)
      .map((part: any, index: number) => part.prompt_cache_breakpoint?.mode === "explicit" ? index : -1)
      .filter((index: number) => index >= 0);
    assert.equal(breakpoints.length, 1);
    assert.equal(stableMessage.content.at(-1).prompt_cache_breakpoint.mode, "explicit");
    assert.equal(optionsSeen[0].promptCache.mode, "explicit");
    assert.equal(optionsSeen[0].promptCache.ttl, "30m");

    const annotation = highlight(f.store, s.id, parent.id, "Remove the duplicate western stair.");
    const input = { sceneId: s.id, parentId: parent.id, targets: { ...DEFAULT_WEIGHTS, svg_style: 33 },
      note: "Latest edit note.", annotationIds: [annotation.id], includeStyleChanges: true, promptExperiment: "stable-prefix/v1" as const };
    const prepared = studio.prepare(input), structure = prepared.prompt_structure;
    assert.ok(structure && structure.version === 4);
    if (!structure || structure.version !== 4) throw Error("Expected a frozen v4 stable-prefix payload.");
    assert.equal(validateStablePrefixPromptStructure(structure), true);
    assert.deepEqual(structure.payload_identity.ordered_message_roles, ["developer", "user", "user"]);
    assert.equal(structure.payload_identity.ordered_reference_roles.some((role) => /master/i.test(role)), false);
    assert.equal(structure.payload_identity.cache.mode, "explicit");
    assert.equal(structure.payload_identity.cache.ttl, "30m");
    assert.deepEqual(structure.payload_identity.stable.references, []);
    assert.match(structure.dynamic_user_content, /SVG drawing style/);
    assert.match(structure.dynamic_user_content, /Remove the duplicate western stair/);
    assert.match(structure.dynamic_user_content, /SCENE BRIEF/);
    assert.match(structure.dynamic_user_content, /PARENT IMAGE/);
    const changedDynamic = studio.prepare({ ...input, note: "A different edit note.", targets: { ...DEFAULT_WEIGHTS, svg_style: 60 } });
    assert.equal(changedDynamic.prompt_structure?.version, 4);
    if (changedDynamic.prompt_structure?.version !== 4) throw Error("Expected the opt-in payload to remain version 4.");
    assert.equal(changedDynamic.prompt_structure.stable_input_hash, structure.stable_input_hash);
    assert.notEqual(changedDynamic.prompt_structure.payload_identity_hash, structure.payload_identity_hash);

    const unsupportedCache = structuredClone(structure);
    (unsupportedCache.cache as any).ttl = "12h";
    assert.equal(validateStablePrefixPromptStructure(unsupportedCache), false);
    const master = f.store.data.references.find((ref) => /master/i.test(ref.role))! as any;
    f.store.commit(() => { master.detail = "low"; });
    const changedDetail = studio.prepare(input);
    assert.ok(changedDetail.prompt_structure?.version === 4);
    if (changedDetail.prompt_structure?.version !== 4) throw Error("Expected the opt-in payload to remain version 4.");
    assert.equal(changedDetail.prompt_structure.stable_input_hash, structure.stable_input_hash);
    assert.deepEqual(changedDetail.prompt_structure.payload_identity.stable.references, []);
    f.store.commit(() => { master.image_path = parent.image_path; });
    const changedReference = studio.prepare(input);
    assert.ok(changedReference.prompt_structure?.version === 4);
    if (changedReference.prompt_structure?.version !== 4) throw Error("Expected the opt-in payload to remain version 4.");
    assert.equal(changedReference.prompt_structure.stable_input_hash, changedDetail.prompt_structure.stable_input_hash);
    assert.deepEqual(changedReference.prompt_structure.payload_identity.stable.references, []);
    f.store.saveGuide("Stable guide preference: use crisp but broader stone joints.", "global");
    const changedGuide = studio.prepare(input);
    assert.ok(changedGuide.prompt_structure?.version === 4);
    if (changedGuide.prompt_structure?.version !== 4) throw Error("Expected the opt-in payload to remain version 4.");
    assert.notEqual(changedGuide.prompt_structure.stable_input_hash, changedReference.prompt_structure.stable_input_hash);
  } finally { f.close(); }
});

test("version 3 frozen generation retries preserve their original provider input order", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const requests: string[] = [];
    let failFirst = true;
    const studio = new Studio(f.store, { async request(input) {
      requests.push(JSON.stringify(input));
      if (failFirst) { failFirst = false; throw Error("Offline retry fixture"); }
      return result({ image: png });
    } }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id,
      targets: DEFAULT_WEIGHTS, note: "Frozen version 3 request.", annotationIds: [] });
    await studio.pending;
    assert.equal(f.store.find("jobs", jobId).state, "generation_failed");
    assert.equal(f.store.find("jobs", jobId).prompt_structure?.version, 3);
    studio.runJob(jobId);
    await studio.pending;
    assert.equal(f.store.find("jobs", jobId).state, "imported");
    assert.equal(requests.length, 2);
    assert.equal(requests[0], requests[1]);
    assert.deepEqual((JSON.parse(requests[0]) as any[]).map((message) => message.role), ["developer", "user"]);
  } finally { f.close(); }
});

test("Catacombs corrections are visually checked individually and missing geometry edits guide the next refinement", async () => {
  const fixture = setup();
  try {
    const store = fixture.store, s = scene(store), parent = imported(store, s.id);
    const chests = highlight(store, s.id, parent.id, "these chests angle are quite wrong to the camera");
    const moss = highlight(store, s.id, parent.id, "wierd moss effect", "ready", "Remove smeared moss from constructed floor tiles.");
    const wall = highlight(store, s.id, parent.id, "great drawing of the wall right side. try doing the same to the left side as well");
    let images = 0, checks = 0, checked = "";
    const imageInputs: unknown[][] = [], checkInputs: unknown[][] = [], checkOptions: any[] = [];
    const studio = new Studio(store, {
      async request(input, options) {
        if (options.image) {
          images++;
          imageInputs.push(input);
          const sent = JSON.stringify(input);
          assert.ok(sent.indexOf("REQUIRED HIGHLIGHTED CORRECTIONS") < sent.indexOf("GLOBAL GUIDE"));
          assert.match(sent, /Explicitly allow redrawing the targeted geometry/);
          // Changing live feedback during the request cannot rewrite what is checked.
          store.commit(() => { chests.comment = "New request made after generation started"; });
          return result({ image: png });
        }
        checks++;
        checkInputs.push(input); checkOptions.push(options);
        if (images === 1) checked = JSON.stringify(input);
        assert.equal(options.json, true);
        if (images > 1) return result({ text: JSON.stringify({ corrections: [chests, moss, wall].map((annotation) => ({
          annotation_id: annotation.id, status: "satisfied", evidence: "The requested change is now visible.", repair_instruction: "",
        })) }) });
        return result({ text: JSON.stringify({ corrections: [
          { annotation_id: chests.id, status: "unmet", evidence: "Both chest angles remain unchanged.", repair_instruction: "Redraw both chests with cardinal-aligned geometry.", remaining_regions: [{ x: .1, y: .1, width: .2, height: .2 }] },
          { annotation_id: moss.id, status: "satisfied", evidence: "The constructed floor is clear of moss smears.", repair_instruction: "" },
          { annotation_id: wall.id, status: "unmet", evidence: "The left wall still lacks a side face.", repair_instruction: "Add the missing left lateral wall face.", remaining_regions: [{ x: .1, y: .1, width: .2, height: .2 }] },
        ] }) });
      },
    }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = store.find("jobs", jobId);
    assert.equal(job.state, "imported");
    assert.equal(job.prompt_structure?.version, 3);
    assert.equal(job.correction_review?.status, "needs_changes");
    assert.equal(job.correction_review_runs?.length, 1);
    assert.equal(images, 2);
    assert.equal(checks, 4);
    const frozenChecks = job.prompt_structure!.checks!;
    const overview = checkInputs[0] as any[], detail = checkInputs[1] as any[];
    assert.equal((overview[0] as any).content[0].text, frozenChecks.developer_policy);
    assert.equal((overview[1] as any).role, "user");
    const sharedEnd = (overview[1] as any).content.findIndex((part: any) => part.prompt_cache_breakpoint?.mode === "explicit");
    assert.ok(sharedEnd >= 3);
    assert.ok(sharedEnd < (overview[1] as any).content.findIndex((part: any) => part.text === frozenChecks.overview_content));
    assert.deepEqual((overview[1] as any).content.slice(0, sharedEnd + 1), (detail[1] as any).content.slice(0, sharedEnd + 1));
    assert.equal(checkOptions[0].promptCache.mode, "explicit");
    assert.equal((imageInputs[0][0] as any).content[0].text, job.prompt_structure!.developer_policy);
    assert.equal((imageInputs[0][1] as any).content[0].text, job.prompt_structure!.user_content);
    const automatic = store.find("jobs", job.automatic_correction!.next_job_id!);
    assert.equal(automatic.parent_id, job.result_revision_id);
    assert.equal(automatic.correction_review?.status, "passed");
    assert.equal(automatic.automatic_correction?.stop_reason, "passed");
    assert.match(checked, /these chests angle are quite wrong to the camera/);
    assert.doesNotMatch(checked, /New request made after generation started/);
    assert.match(checked, /Generated result/);
    const next = studio.prepare({ sceneId: s.id, parentId: job.result_revision_id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.match(next.prompt, /Add the missing left lateral wall face/);
    // A stale repair hint must not override an edited or excluded comment.
    assert.doesNotMatch(next.prompt, /Redraw both chests with cardinal-aligned geometry/);
    studio.applyAnnotation(wall.id, true);
    const excluded = studio.prepare({ sceneId: s.id, parentId: job.result_revision_id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.doesNotMatch(excluded.prompt, /Add the missing left lateral wall face/);
    assert.equal(store.revision(parent.id).sha256, hash(png));
  } finally { fixture.close(); }
});

test("disputed camera corrections carry evidence and repairs into the next edit, including older saved reviews", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const camera = highlight(f.store, s.id, parent.id, "Use a 75 degree overhead camera throughout the scene");
    const studio = new Studio(f.store, { async request(input, options) {
      const sent = JSON.stringify(input);
      if (options.image) return result({ image: png });
      assert.match(sent, /A corrected example cannot certify unchanged matching instances elsewhere/);
      assert.match(sent, /An improvement toward the target is not completion/);
      const detail = sent.includes("INDEPENDENT DETAIL CHECK");
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: camera.id,
        status: detail ? "satisfied" : "unmet",
        evidence: detail ? "The highlighted beam is straighter." : "Other props retain large side faces.",
        repair_instruction: detail ? "" : "Redraw all camera-dependent forms from a steeper overhead view." }] }) });
    } }, () => {}, () => {});
    const input = { sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
      note: "Keep the yard and furnace", annotationIds: [] };
    const jobId = studio.generate(input);
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.equal(job.correction_review?.status, "uncertain");
    assert.match(job.correction_review!.corrections[0].repair_instruction, /Redraw all camera-dependent forms/);
    // Reproduce a review saved before disputed repair instructions were retained.
    f.store.commit(() => { job.correction_review!.corrections[0].repair_instruction = ""; });
    const next = studio.prepare({ ...input, parentId: job.result_revision_id });
    assert.match(next.prompt, /Redraw all camera-dependent forms/);
    assert.match(next.prompt, /Other props retain large side faces/);
    assert.match(next.prompt, /uncertain suggestions are unconfirmed/);
    const finalCheck = next.prompt.slice(next.prompt.indexOf("FINAL EDIT CHECK"));
    assert.match(finalCheck, new RegExp(`correction IDs: ${camera.id}`));
    assert.doesNotMatch(finalCheck, /75 degree overhead camera throughout the scene/);
    assert.equal((next.prompt_structure!.user_content.match(/Use a 75 degree overhead camera throughout the scene/g) || []).length, 1);
    assert.equal((next.prompt_structure!.user_content.match(/Keep the yard and furnace/g) || []).length, 1);
    // A frozen assessment must not override a later edited request.
    f.store.commit(() => { camera.comment = "Keep the camera; only lower the walls"; });
    assert.doesNotMatch(studio.prepare({ ...input, parentId: job.result_revision_id }).prompt, /Redraw all camera-dependent forms/);
  } finally { f.close(); }
});

test("failed checks preserve the PNG; an uncertain recheck never starts another image", async () => {
  const fixture = setup();
  let reopened: LibraryStore | undefined;
  try {
    const store = fixture.store, s = scene(store), parent = imported(store, s.id);
    const mark = highlight(store, s.id, parent.id, "Correct the wall side face");
    let images = 0, checks = 0;
    const provider: Provider = { async request(_input, options) {
      if (options.image) { images++; return result({ image: png }); }
      checks++;
      return result({ text: checks <= 2 ? '{"corrections":[]}' : JSON.stringify({ corrections: [{
        annotation_id: mark.id, status: "uncertain", evidence: "The side face cannot be confirmed.", repair_instruction: "",
      }] }) });
    } };
    const studio = new Studio(store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = store.find("jobs", jobId), revisionId = job.result_revision_id;
    assert.equal(job.state, "imported");
    assert.equal(job.correction_review?.status, "failed");
    assert.match(job.correction_review?.error || "", /omitted/);
    store.close();
    reopened = new LibraryStore(fixture.root, resources, codec);
    const restored = new Studio(reopened, provider, () => {}, () => {});
    restored.checkCorrections(jobId);
    await restored.pending;
    const restoredJob = reopened.find("jobs", jobId);
    assert.equal(restoredJob.correction_review?.status, "uncertain");
    assert.equal(restoredJob.correction_review_runs?.length, 2);
    assert.equal(restoredJob.result_revision_id, revisionId);
    assert.equal(reopened.data.revisions.length, 2);
    assert.equal(images, 1);
    assert.equal(checks, 4);
    const last = reopened.data.jobs.at(-1)!;
    assert.equal(last.automatic_correction?.attempt, 0);
    assert.equal(last.automatic_correction?.stop_reason, "review_required");
    const count = reopened.data.jobs.length;
    restored.checkCorrections(jobId);
    await restored.pending;
    assert.equal(reopened.data.jobs.length, count);
    assert.equal(images, 1);
    assert.ok(fs.existsSync(reopened.revision(revisionId).image_path));
  } finally { reopened?.close(); fixture.close(); }
});

test("automatic corrections use each preceding result, preserve focus and user instructions, and stop when checks pass", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const wall = highlight(f.store, s.id, parent.id, "Show the left wall side face");
    const moss = highlight(f.store, s.id, parent.id, "Remove moss from the floor");
    let images = 0, checks = 0;
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) {
        images++;
        if (images > 1) {
          assert.match(JSON.stringify(input), new RegExp(`Repair from check ${images - 1}`));
          assert.doesNotMatch(JSON.stringify(input), /Remove moss from the floor/);
        }
        return result({ image: png });
      }
      checks++;
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: wall.id,
        status: images === 3 ? "satisfied" : "unmet", evidence: "Visible wall side-face comparison.",
        repair_instruction: images === 3 ? "" : `Repair from check ${images}`,
        remaining_regions: images === 3 ? [] : [{ x: .1, y: .1, width: .2, height: .2 }] },
        ...(images === 1 ? [{ annotation_id: "control-texture", status: "satisfied", evidence: "Surface marks are quieter.", repair_instruction: "" }] : []),
      ] }) });
    } }, () => {}, () => {});
    const targets = { ...DEFAULT_WEIGHTS, texture: 12 };
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets,
      note: "Keep the courtyard open.", annotationIds: [], focusAnnotationId: wall.id, includeStyleChanges: true });
    await studio.pending;
    const sequence = f.store.data.jobs.filter((job) => job.automatic_correction?.root_job_id === jobId);
    assert.equal(sequence.length, 3);
    assert.equal(images, 3); assert.equal(checks, 6);
    sequence.forEach((job, index) => {
      assert.equal(job.parent_id, index ? sequence[index - 1].result_revision_id : parent.id);
      assert.deepEqual(job.targets, targets);
      assert.equal(job.note, "Keep the courtyard open.");
      assert.deepEqual(job.annotation_ids, [wall.id]);
      assert.deepEqual(job.deferred_annotation_ids, [moss.id]);
      assert.equal(job.focus_annotation_id, wall.id);
      assert.equal(job.automatic_correction?.attempt, index);
      const frozen = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8"));
      assert.equal(frozen.automatic_correction.attempt, index);
      assert.equal(frozen.automatic_correction.limit, 3);
      if (index) assert.equal(sequence[index - 1].automatic_correction?.next_job_id, job.id);
    });
    assert.equal(sequence.at(-1)?.automatic_correction?.stop_reason, "passed");
    assert.equal(f.store.revision(parent.id).sha256, hash(png));
    assert.equal(studio.busy, null);
  } finally { f.close(); }
});

test("agreed no-progress or regression stops before any automatic redraw after the first edit", async () => {
  for (const outcome of ["unchanged", "regressed"] as const) {
    const f = setup();
    try {
      const s = scene(f.store), parent = imported(f.store, s.id);
      const mark = highlight(f.store, s.id, parent.id, "Make the torso and arm boundary less evident.");
      let images = 0;
      const studio = new Studio(f.store, { async request(input, options) {
        if (options.image) { images++; return result({ image: png }); }
        const pass = JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
        return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: "unmet",
          evidence: "The torso and arm boundary remains visible in the result.", repair_instruction: "Soften that boundary.",
          visible_change: "changed", progress: { version: 1, outcome,
            evidence: `${pass} confirms the torso and arm boundary ${outcome === "regressed" ? "became more prominent" : "did not become less prominent"}.` },
          remaining_regions: [{ x: .2, y: .3, width: .1, height: .1 }] }] }) });
      } }, () => {}, () => {});
      const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
      await studio.pending;
      const job = f.store.find("jobs", jobId);
      assert.equal(images, 1);
      assert.equal(job.prompt_structure?.checks?.developer_policy.includes("CORRECTION PROGRESS CONTRACT — VERSION 1"), true);
      assert.equal(job.automatic_correction?.stop_reason, outcome === "regressed" ? "regressed" : "no_improvement");
      assert.equal(job.automatic_correction?.next_job_id, undefined);
      assert.ok(job.correction_review?.assessments?.every((pass) => pass.corrections[0].progress?.outcome === outcome));
    } finally { f.close(); }
  }
});

test("improved but incomplete corrections still honor the existing automatic attempt limit", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const mark = highlight(f.store, s.id, parent.id, "Align the chest with the camera grid.");
    let images = 0, checks = 0;
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) { images++; return result({ image: png }); }
      checks++;
      const pass = JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
      return result({ text: correctionAnswer(mark.id, pass, "unmet") });
    } }, () => {}, () => {});
    const rootId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const sequence = f.store.data.jobs.filter((job) => job.automatic_correction?.root_job_id === rootId);
    assert.equal(images, 4, "the root image plus three automatic attempts are allowed");
    assert.equal(checks, 8);
    assert.equal(sequence.length, 4);
    assert.equal(sequence.at(-1)?.automatic_correction?.attempt, 3);
    assert.equal(sequence.at(-1)?.automatic_correction?.stop_reason, "limit");
    assert.equal(sequence.at(-1)?.automatic_correction?.next_job_id, undefined);
  } finally { f.close(); }
});

test("Feudal Village wall misses switch to a fresh redraw, keep current detail crops and stop on confirmed lack of progress", async () => {
  const full = fs.readFileSync(path.resolve("tests/fixtures/stronghold-ruins.png"));
  const cropCodec: ImageCodec = { ...codec, crop: (bytes, rect) => Buffer.concat([pngWithDimensions(rect.width, rect.height), Buffer.from(hash(bytes) + JSON.stringify(rect))]) };
  const f = setup(cropCodec);
  let reopened: LibraryStore | undefined;
  try {
    const s = scene(f.store);
    const parent = f.store.importResult(f.store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "initial", []).id, full);
    const addHighlight = (comment: string) => highlight(f.store, s.id, parent.id, comment, "ready", comment, full);
    const walls = [
      addHighlight("make the vertical oriented walls to show their lateral sides"),
      addHighlight("once again, the vertical oriented walls should be drawn like in rimworld, where its sides which illustrates their top to bottom sides visible"),
    ];
    const doors = addHighlight("doors should be visible");
    const sentEdits: boolean[] = [], sentInputs: unknown[][] = [];
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) {
        sentEdits.push(!!options.edit);
        sentInputs.push(input);
        const text = JSON.stringify(input);
        assert.match(text, /vertical oriented walls to show their lateral sides/);
        if (sentEdits.length === 2) {
          assert.match(text, /REQUIRED REDRAW/);
          assert.doesNotMatch(text, /Edit the exact supplied Parent image/);
          assert.doesNotMatch(text, /Clean correction close-up: Region 01/);
        }
        assert.match(text, /BOTH left and right masonry side faces/);
        assert.match(text, /Wall construction target/);
        return result({ image: Buffer.concat([full, Buffer.from(`mock version ${sentEdits.length}`)]) });
      }
      assert.match(JSON.stringify(input), /visible_change/);
      return result({ text: JSON.stringify({ corrections: [...walls, doors].map((a) => ({
        annotation_id: a.id, status: a.id === doors.id ? "satisfied" : "unmet", visible_change: sentEdits.length === 1 ? "changed" : "unchanged",
        progress: { version: 1, outcome: sentEdits.length === 1 && a.id !== doors.id ? "improved" : "unchanged",
          evidence: sentEdits.length === 1 && a.id !== doors.id ? "The wall side planes are becoming more distinct." : "The requested wall side-plane geometry did not move toward the target." },
        evidence: a.id === doors.id ? "Door panels remain visible." : "The vertical walls remain columns of block tops without a separate lateral wall plane.",
        repair_instruction: a.id === doors.id ? "" : "Rebuild every vertical stone wall with distinct top and lateral planes.",
        remaining_regions: a.id === doors.id ? [] : [{ x: .1, y: .1, width: .2, height: .2 }],
        ...(a.id !== doors.id ? { features: WALL_FEATURES.map((name) => ({ name, status: "unmet", evidence: "The wall still consists of full-width cap blocks without separate side planes." })) } : {}),
      })) }) });
    } }, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
      note: "Keep the doors visible.", annotationIds: [] });
    await studio.pending;
    const root = f.store.find("jobs", jobId), redraw = f.store.find("jobs", root.automatic_correction!.next_job_id!);
    assert.deepEqual(sentEdits, [true, false]);
    assert.equal(root.prompt_structure?.version, 3);
    assert.equal((sentInputs[0][0] as any).content[0].text, root.prompt_structure!.developer_policy);
    assert.equal((sentInputs[1][0] as any).content[0].text, redraw.prompt_structure!.developer_policy);
    assert.equal((sentInputs[1][1] as any).content[0].text, redraw.prompt_structure!.user_content);
    assert.match(redraw.prompt_structure!.user_content, /REQUIRED REDRAW/);
    assert.equal(redraw.generation_strategy, "redraw");
    assert.equal(redraw.parent_id, root.result_revision_id);
    assert.equal(redraw.automatic_correction?.stop_reason, "no_improvement");
    assert.equal(redraw.automatic_correction?.attempt, 1);
    assert.equal(redraw.automatic_correction?.next_job_id, undefined);
    assert.equal(redraw.correction_review?.status, "needs_changes");
    assert.equal(redraw.references.filter((ref) => ref.role === "Wall construction target").length, 1);
    assert.equal(redraw.references.filter((ref) => ref.generation_use === false).length, 6);
    assert.deepEqual(redraw.correction_review?.corrections[0].features?.map((feature) => feature.name), [...WALL_FEATURES]);
    assert.equal(redraw.correction_review?.corrections.find((c) => c.annotation_id === doors.id)?.status, "satisfied");
    assert.equal(redraw.correction_review?.crops?.length, 3, JSON.stringify(redraw.correction_review?.crop_evidence));
    assert.ok(redraw.correction_review!.crops!.every((crop) => crop.inherited_locator));
    const current = f.store.revision(root.result_revision_id);
    const details = redraw.references.filter((ref) => ref.role === "Clean correction close-up");
    assert.equal(details.length, 3);
    for (const detail of details) {
      assert.equal(detail.source_sha256, current.sha256);
      assert.match(detail.title, /approximate location inherited/);
    }
    assert.equal(f.store.revision(parent.id).sha256, hash(full));
    const frozen = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", redraw.id, "request.json"), "utf8"));
    assert.equal(frozen.generation_strategy, "redraw");
    assert.equal(studio.busy, null);
    f.store.close();
    reopened = new LibraryStore(f.root, resources, cropCodec);
    assert.equal(reopened.find("jobs", redraw.id).automatic_correction?.stop_reason, "no_improvement");
    assert.equal(reopened.find("jobs", redraw.id).generation_strategy, "redraw");
  } finally { reopened?.close(); f.close(); }
});

test("older saved unmet wall checks trigger redraw without changing original history or using edited/excluded feedback", () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const wall = highlight(f.store, s.id, parent.id, "Show the vertical wall lateral sides");
    const parentJob = f.store.find("jobs", parent.job_id);
    f.store.commit(() => {
      parentJob.annotation_snapshots = structuredClone([wall]);
      parentJob.correction_review = { id: "old-check", created_at: "old", status: "needs_changes", corrections: [{
        annotation_id: wall.id, status: "unmet", evidence: "Only block tops are visible.", repair_instruction: "Rebuild the lateral planes.",
      }] };
    });
    const saved = structuredClone(parentJob);
    const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const input = { sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] };
    assert.equal(studio.prepare(input).generation_strategy, "redraw");
    assert.deepEqual(parentJob, saved);
    f.store.commit(() => { wall.comment = "Keep the wall geometry."; });
    assert.equal(studio.prepare(input).generation_strategy, "edit");
    f.store.commit(() => { wall.comment = saved.annotation_snapshots![0].comment; wall.excluded_from_refinement = true; });
    assert.equal(studio.prepare(input).generation_strategy, "edit");
  } finally { f.close(); }
});

test("opt-in clean-crop bounds requests keep the Parent first, retain wall constraints and freeze retries", async () => {
  const full = fs.readFileSync(path.resolve("tests/fixtures/stronghold-ruins.png"));
  const cropCodec: ImageCodec = { ...codec, crop: (_bytes, rect) => pngWithDimensions(rect.width, rect.height) };
  const f = setup(cropCodec);
  try {
    const s = scene(f.store);
    const parent = f.store.importResult(f.store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "initial", []).id, full);
    const wall = highlight(f.store, s.id, parent.id, "make the vertical oriented walls to show their lateral sides", "ready",
      "make the vertical oriented walls to show their lateral sides", full);
    const points = [
      { x: 0.0107456, y: 0.5490872 }, { x: 0.0470791, y: 0.5490872 },
      { x: 0.0470791, y: 0.6286672 }, { x: 0.0107456, y: 0.6286672 },
    ];
    f.store.commit(() => { wall.points = points; });
    const imageBodies: string[] = [];
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) {
        imageBodies.push(JSON.stringify(input));
        if (imageBodies.length === 1) throw Error("Temporary transport failure for frozen retry coverage.");
        return result({ image: full });
      }
      return result({ text: JSON.stringify({ corrections: [{
        annotation_id: wall.id, status: "satisfied", evidence: "The requested separate wall planes are visible.",
        repair_instruction: "", visible_change: "changed",
        features: WALL_FEATURES.map((name) => ({ name, status: "satisfied", evidence: "Both wall faces and the narrow cap are visible." })),
      }] }) });
    } }, () => {}, () => {});
    const input = { sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] };
    const legacy = studio.prepare(input);
    assert.equal(legacy.image_treatment_experiment, undefined);
    assert.equal(legacy.references.find((ref) => ref.role === "Target region guide")?.generation_use, true);
    const job = studio.prepare({ ...input, imageTreatmentExperiment: "clean-crop-bounds/v1" });
    const treatment = job.image_treatment_experiment!;
    assert.equal(treatment.mode, "clean_crop_bounds");
    assert.equal(treatment.parent_revision_id, parent.id);
    assert.equal(treatment.parent_sha256, parent.sha256);
    assert.equal(treatment.source_sha256, parent.sha256);
    assert.deepEqual(treatment.normalized_bounds, {
      x: points[0].x, y: points[0].y, width: points[1].x - points[0].x, height: points[3].y - points[0].y,
    });
    const parentRef = job.references.find((ref) => ref.role === "Parent image")!;
    const locatorRef = job.references.find((ref) => ref.role === "Target region guide")!;
    const cropRef = job.references.find((ref) => ref.role === "Clean correction close-up")!;
    assert.equal(parentRef.id, parent.id);
    assert.equal(parentRef.sha256, parent.sha256);
    assert.equal(locatorRef.generation_use, false);
    assert.equal(cropRef.generation_use, true);
    assert.equal(cropRef.sha256, treatment.crop_sha256);
    assert.deepEqual(cropRef.crop_rect, treatment.crop_rect);
    assert.match(job.prompt_structure!.user_content, /REQUIRED WALL CONSTRUCTION TARGET/);
    assert.match(job.prompt_structure!.user_content, /inspect the full parent for clear matching instances/i);
    assert.doesNotMatch(job.prompt_structure!.user_content, /Target region guide:/);
    const requestSnapshot = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8"));
    assert.deepEqual(requestSnapshot.image_treatment_experiment, treatment);
    assert.match(job.prompt_structure!.stable_input_hash, /^[a-f0-9]{64}$/);

    studio.runJob(job.id);
    await studio.pending;
    assert.equal(job.state, "generation_failed");
    studio.runJob(job.id);
    await studio.pending;
    assert.equal(imageBodies.length, 2);
    assert.equal(imageBodies[0], imageBodies[1]);
    const request = JSON.parse(imageBodies[1]) as { role: string; content: { type: string; text?: string; image_url?: string }[] }[];
    const userContent = request.find((message) => message.role === "user")!.content;
    const parentCaptionIndex = userContent.findIndex((item) => item.type === "input_text" && item.text?.startsWith("Parent image —"));
    const wallCaptionIndex = userContent.findIndex((item) => item.type === "input_text" && item.text?.startsWith("Wall construction target —"));
    assert.ok(parentCaptionIndex >= 0 && wallCaptionIndex > parentCaptionIndex);
    assert.equal(userContent[parentCaptionIndex + 1].image_url, `data:image/png;base64,${full.toString("base64")}`);
    assert.equal(userContent.some((item) => item.type === "input_text" && item.text?.startsWith("Target region guide —")), false);
    const cropBytes = fs.readFileSync(cropRef.image_path);
    assert.match(userContent.at(-2)!.text!, /Normalized bounds in the full Parent image/);
    assert.match(userContent.at(-2)!.text!, new RegExp(JSON.stringify(treatment.normalized_bounds).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(userContent.at(-1)!.image_url, `data:image/png;base64,${cropBytes.toString("base64")}`);
    assert.equal(job.result_revision_id.length > 0, true);
  } finally { f.close(); }
});

test("opt-in crop experiment falls back to the locator when a clean crop is invalid or missing", () => {
  const full = fs.readFileSync(path.resolve("tests/fixtures/stronghold-ruins.png"));
  for (const [codecForCase, expectedReason] of [
    [{ ...codec, crop: () => pngWithDimensions(1, 1) }, "clean_crop_dimensions_mismatch"],
    [codec, "clean_crop_missing"],
  ] as [ImageCodec, string][]) {
    const f = setup(codecForCase);
    try {
      const s = scene(f.store);
      const parent = f.store.importResult(f.store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "initial", []).id, full);
      const wall = highlight(f.store, s.id, parent.id, "Show the vertical wall side faces", "ready", "Show the vertical wall side faces", full);
      f.store.commit(() => { wall.points = [
        { x: 0.0107456, y: 0.5490872 }, { x: 0.0470791, y: 0.5490872 },
        { x: 0.0470791, y: 0.6286672 }, { x: 0.0107456, y: 0.6286672 },
      ]; });
      const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
      const job = studio.prepare({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [],
        imageTreatmentExperiment: "clean-crop-bounds/v1" });
      assert.equal(job.image_treatment_experiment?.mode, "locator_fallback");
      assert.equal(job.image_treatment_experiment?.fallback_reason, expectedReason);
      assert.equal(job.references.find((ref) => ref.role === "Target region guide")?.generation_use, true);
      assert.equal(job.references.some((ref) => ref.role === "Clean correction close-up"), false);
      assert.match(job.prompt_structure!.user_content, /Target region guide:/);
    } finally { f.close(); }
  }
});

// Deterministic crop bytes exercise provenance without real artwork or provider calls.
const multiCropCodec: ImageCodec = { ...codec, crop: (bytes, rect) =>
  Buffer.concat([pngWithDimensions(rect.width, rect.height), Buffer.from(hash(bytes) + JSON.stringify(rect))]) };
function multiCropScene(store: LibraryStore, inherited = false) {
  const full = fs.readFileSync(path.resolve("tests/fixtures/stronghold-ruins.png"));
  const s = scene(store);
  let parent = store.importResult(store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "initial", []).id, full);
  const first = highlight(store, s.id, parent.id, "Remove windows across the full image.", "ready", "Remove windows across the full image.", full);
  if (inherited) parent = store.importResult(store.prepare(s.id, parent.id, DEFAULT_WEIGHTS, "", "next", []).id, full);
  const notes = [first,
    highlight(store, s.id, parent.id, "Show both lateral faces of every vertical wall", "ready", "Show both lateral faces of every vertical wall", full),
    highlight(store, s.id, parent.id, "Remove the large plant pots", "ready", "Remove the large plant pots", full)];
  store.commit(() => notes.forEach((note, index) => { note.points = [
    { x: .1 + index * .2, y: .2 }, { x: .2 + index * .2, y: .2 },
    { x: .2 + index * .2, y: .4 }, { x: .1 + index * .2, y: .4 }]; }));
  return { full, s, parent, notes, input: { sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
    note: "", annotationIds: [], imageTreatmentExperiment: "clean-crop-bounds/v2" as const } };
}
function imageItems(input: unknown[]) {
  return (input as { content: { type: string; text?: string; image_url?: string }[] }[])
    .flatMap((message) => message.content).filter((item) => item.type === "input_image");
}

for (const promptExperiment of [undefined, "stable-prefix/v1"] as const) {
  test(`v2 sends three clean crops, archives locators and retries the exact frozen images after restart (${promptExperiment || "standard"})`, async () => {
    const f = setup(multiCropCodec);
    let reopened: LibraryStore | undefined;
    try {
      const { input, full, notes } = multiCropScene(f.store);
      const bodies: unknown[][] = [];
      const provider: Provider = { async request(input, options) {
        assert.equal(options.image, true); bodies.push(input);
        throw Error("Simulated transport failure");
      } };
      const studio = new Studio(f.store, provider, () => {}, () => {});
      const job = studio.prepare({ ...input, promptExperiment });
      const treatment = job.image_treatment_experiment!;
      assert.equal(treatment.experiment, "clean-crop-bounds/v2");
      if (treatment.experiment !== "clean-crop-bounds/v2") throw Error("Missing v2 treatment");
      assert.equal(treatment.payload_version, 2);
      assert.equal(treatment.corrections.filter((item) => item.mode === "clean_crop_bounds").length, 3);
      assert.equal(job.references.length, 8);
      assert.equal(job.references.some((ref) => /master/i.test(ref.role)), false);
      assert.equal(job.references.filter((ref) => ref.generation_use !== false).length, 5);
      for (const ref of job.references.filter((ref) => ref.role === "Target region guide")) {
        assert.equal(ref.generation_use, false); assert.ok(fs.existsSync(ref.image_path));
      }
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8")).image_treatment_experiment, treatment);
      studio.runJob(job.id); await studio.pending;
      assert.equal(imageItems(bodies[0]).length, 5);
      const user = (bodies[0] as any[]).filter((message) => message.role === "user").at(-1).content;
      assert.equal(user.find((item: any) => item.type === "input_image").image_url, `data:image/png;base64,${full.toString("base64")}`);
      assert.doesNotMatch(JSON.stringify(bodies[0]), /Target region guide —/);
      assert.match(JSON.stringify(bodies[0]), /across the full image/);
      assert.equal(user.filter((item: any) => item.text?.startsWith("CLEAN CORRECTION CROP AND NORMALIZED BOUNDS")).length, 3);
      assert.match(JSON.stringify(bodies[0]), /do not change the correction's explicit matching-instance scope/);
      f.store.commit(() => { notes[0].instruction = "A later edit must not change this saved request"; });
      f.store.close(); reopened = new LibraryStore(f.root, resources, multiCropCodec);
      const retried = new Studio(reopened, provider, () => {}, () => {});
      retried.runJob(job.id); await retried.pending;
      assert.equal(bodies.length, 2);
      assert.equal(JSON.stringify(bodies[0]), JSON.stringify(bodies[1]));
    } finally { reopened?.close(); f.close(); }
  });
}

test("v2 keeps only the inherited note's locator and records its approximate location", async () => {
  const f = setup(multiCropCodec);
  try {
    const { input, notes } = multiCropScene(f.store, true);
    const bodies: unknown[][] = [];
    const studio = new Studio(f.store, { async request(body) { bodies.push(body); throw Error("Offline stop"); } }, () => {}, () => {});
    const job = studio.prepare(input), treatment = job.image_treatment_experiment!;
    if (treatment.experiment !== "clean-crop-bounds/v2") throw Error("Missing v2 treatment");
    assert.deepEqual(treatment.corrections.filter((item) => item.fallback_reason).map((item) => [item.annotation_id, item.fallback_reason]),
      [[notes[0].id, "annotation_bounds_are_not_from_current_parent"]]);
    assert.equal(job.references.filter((ref) => ref.role === "Target region guide" && ref.generation_use !== false).length, 1);
    assert.match(job.references.find((ref) => ref.role === "Clean correction close-up" && ref.annotation_id === notes[0].id)!.title, /approximate location inherited/);
    studio.runJob(job.id); await studio.pending;
    assert.equal(imageItems(bodies[0]).length, 6);
  } finally { f.close(); }
});

for (const corruption of ["unreadable", "dimensions", "bytes"] as const) {
  test(`v2 falls back for only one cached ${corruption} crop before freezing`, async () => {
    const f = setup(multiCropCodec);
    try {
      const { input, notes } = multiCropScene(f.store);
      let requests = 0;
      const studio = new Studio(f.store, { async request(body) { requests++; assert.equal(imageItems(body).length, 6); throw Error("Offline stop"); } }, () => {}, () => {});
      const before = studio.prepare(input);
      const cached = before.references.find((ref) => ref.role === "Clean correction close-up" && ref.annotation_id === notes[0].id)!;
      const sourcePath = String(cached.source_image_path);
      const saved = fs.readFileSync(sourcePath);
      fs.writeFileSync(sourcePath, corruption === "unreadable" ? Buffer.from("not a PNG") : corruption === "dimensions"
        ? pngWithDimensions(1, 1) : Buffer.concat([saved, Buffer.from("changed pixels")]));
      const job = studio.prepare(input), treatment = job.image_treatment_experiment!;
      if (treatment.experiment !== "clean-crop-bounds/v2") throw Error("Missing v2 treatment");
      assert.deepEqual(treatment.corrections.filter((item) => item.mode === "locator_fallback").map((item) => item.annotation_id), [notes[0].id]);
      assert.ok(treatment.corrections[0].fallback_reason);
      assert.equal(treatment.corrections.filter((item) => item.mode === "clean_crop_bounds").length, 2);
      assert.equal(job.references.find((ref) => ref.role === "Target region guide" && ref.annotation_id === notes[0].id)!.generation_use, true);
      assert.ok(job.references.filter((ref) => ref.role === "Clean correction close-up" && ref.generation_use !== false).every((ref) => ref.annotation_id !== notes[0].id));
      studio.runJob(job.id); await studio.pending;
      assert.equal(requests, 1);
      assert.ok(fs.existsSync(sourcePath), "source evidence remains archived");
    } finally { f.close(); }
  });
}

for (const change of ["crop bytes", "bounds", "order", "caption", "treatment"] as const) {
  test(`v2 refuses a changed frozen ${change} before any provider request`, async () => {
    const f = setup(multiCropCodec);
    try {
      const { input } = multiCropScene(f.store);
      let requests = 0;
      const studio = new Studio(f.store, { async request() { requests++; throw Error("Must not send changed evidence"); } }, () => {}, () => {});
      const job = studio.prepare(input), crop = job.references.find((ref) => ref.role === "Clean correction close-up")!;
      if (change === "crop bytes") fs.appendFileSync(crop.image_path, "changed frozen file");
      else f.store.commit(() => {
        if (change === "bounds") crop.bounds = { x: 0, y: 0, width: 1, height: 1 };
        if (change === "order") job.references.reverse();
        if (change === "caption") crop.title = "Different caption";
        if (change === "treatment") job.image_treatment_experiment!.mode = "locator_fallback";
      });
      studio.runJob(job.id); await studio.pending;
      assert.equal(requests, 0);
      assert.equal(job.state, "generation_failed");
      assert.match(job.generation_error!, /frozen v2 clean-crop evidence failed integrity/);
    } finally { f.close(); }
  });
}

test("v2 withholds an invalid cached crop during the established redraw fallback", () => {
  const f = setup(multiCropCodec);
  try {
    const { input, full, notes } = multiCropScene(f.store);
    f.store.commit(() => { notes[1].excluded_from_refinement = true; });
    const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const first = studio.prepare(input);
    const cached = first.references.find((ref) => ref.role === "Clean correction close-up" && ref.annotation_id === notes[0].id)!;
    const parent = f.store.importResult(first.id, full);
    f.store.commit(() => { first.correction_review = { id: "redraw-check", created_at: "now", status: "needs_changes",
      corrections: [notes[0], notes[2]].map((note) => ({ annotation_id: note.id, status: "unmet", evidence: "The unwanted detail remains.", repair_instruction: "Remove the unwanted detail." })) }; });
    fs.writeFileSync(String(cached.source_image_path), pngWithDimensions(1, 1));
    const redraw = studio.prepare({ ...input, parentId: parent.id }), treatment = redraw.image_treatment_experiment!;
    if (treatment.experiment !== "clean-crop-bounds/v2") throw Error("Missing v2 treatment");
    assert.equal(redraw.generation_strategy, "redraw");
    assert.equal(treatment.corrections.find((item) => item.annotation_id === notes[0].id)?.fallback_reason, "clean_crop_dimensions_mismatch");
    assert.equal(treatment.corrections.find((item) => item.annotation_id === notes[2].id)?.fallback_reason, "edit_strategy_required");
    assert.equal(redraw.references.find((ref) => ref.role === "Clean correction close-up" && ref.annotation_id === notes[0].id)?.generation_use, false);
    assert.equal(redraw.references.find((ref) => ref.role === "Clean correction close-up" && ref.annotation_id === notes[2].id)?.generation_use, true);
  } finally { f.close(); }
});

test("automatic follow-ups keep v2 and preserve the existing redraw fallback", async () => {
  const f = setup(multiCropCodec);
  try {
    const { input, full, notes } = multiCropScene(f.store);
    f.store.commit(() => { notes[1].excluded_from_refinement = true; }); // Keep this an ordinary non-wall edit.
    let images = 0;
    const studio = new Studio(f.store, { async request(_body, options) {
      if (options.image) { images++; return result({ image: full }); }
      return result({ text: JSON.stringify({ corrections: [notes[0], notes[2]].map((note) => ({
        annotation_id: note.id, status: images === 1 ? "unmet" : "satisfied", evidence: images === 1 ? "The unwanted detail is still visible." : "The unwanted detail is gone.",
        repair_instruction: images === 1 ? "Remove the unwanted detail." : "", visible_change: "changed",
        remaining_regions: images === 1 ? [{ x: .1, y: .2, width: .1, height: .2 }] : [] })) }) });
    } }, () => {}, () => {});
    const id = studio.generate(input); await studio.pending;
    const root = f.store.find("jobs", id), followup = f.store.find("jobs", root.automatic_correction!.next_job_id!);
    assert.equal(images, 2);
    assert.equal(followup.image_treatment_experiment?.experiment, "clean-crop-bounds/v2");
    const treatment = followup.image_treatment_experiment!;
    if (treatment.experiment !== "clean-crop-bounds/v2") throw Error("Missing v2 treatment");
    assert.equal(followup.generation_strategy, "redraw");
    assert.ok(treatment.corrections.every((item) => item.fallback_reason === "edit_strategy_required"));
    assert.ok(followup.references.filter((ref) => ref.role === "Clean correction close-up").every((ref) => ref.generation_use !== false));
    assert.equal(followup.automatic_correction?.stop_reason, "passed");
  } finally { f.close(); }
});

test("a stalled wall redraw uses a frozen targeted mask and reuses localization after an explicit generation retry", async () => {
  const full = fs.readFileSync(path.resolve("tests/fixtures/stronghold-ruins.png"));
  const cleared = Buffer.concat([full, Buffer.from("temporary wall holes")]);
  const f = setup({ ...codec, mask: () => full, clearRegions: () => cleared });
  try {
    const s = scene(f.store);
    const parent = f.store.importResult(f.store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "initial", []).id, full);
    const wall = highlight(f.store, s.id, parent.id, "Show both lateral sides of the north-south walls", "ready", "Show both faces", full);
    f.store.commit(() => Object.assign(f.store.find("jobs", parent.job_id), {
      annotation_snapshots: structuredClone([wall]), generation_strategy: "redraw",
      automatic_correction: { root_job_id: "old-sequence", attempt: 0, limit: 3, stop_reason: "stalled" },
      correction_review: { id: "review", created_at: "old", status: "needs_changes", corrections: [{
        annotation_id: wall.id, status: "unmet", evidence: "The walls are unchanged.", repair_instruction: "Rebuild the side planes.",
      }] },
    }));
    let plans = 0, images = 0; const imageInputs: unknown[][] = [];
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) {
        images++;
        imageInputs.push(input);
        assert.equal(options.edit, true);
        assert.equal(hash(options.mask!), hash(full));
        const firstImage = (input[1] as any).content.find((item: any) => item.type === "input_image");
        assert.equal(firstImage.image_url, `data:image/png;base64,${cleared.toString("base64")}`);
        if (images === 1) throw Error("Temporary image failure");
        return result({ image: full });
      }
      if (JSON.stringify(input).includes("LOCATE WALLS FOR TARGETED REPAINT")) {
        plans++;
        return result({ text: JSON.stringify({ regions: [{ annotation_ids: [wall.id], rect: { x: 100, y: 100, width: 30, height: 200 } }] }) });
      }
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: wall.id, status: "satisfied", evidence: "Both faces are present.", repair_instruction: "", visible_change: "changed",
        features: WALL_FEATURES.map((name) => ({ name, status: "satisfied", evidence: "This structural plane is present." })),
      }] }) });
    } }, () => {}, () => {});
    const id = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", id);
    assert.equal(job.generation_strategy, "masked_edit");
    assert.equal(job.prompt_structure?.version, 3);
    assert.equal((imageInputs[0][0] as any).content[0].text, job.prompt_structure!.developer_policy);
    assert.equal((imageInputs[0][1] as any).content[0].text, job.prompt_structure!.user_content);
    assert.equal(job.state, "generation_failed");
    assert.equal(job.repaint_plan?.status, "completed");
    assert.equal(job.repaint_plan?.canvas_sha256, hash(cleared));
    assert.ok(job.repaint_plan?.usage);
    studio.runJob(id);
    await studio.pending;
    assert.equal(plans, 1);
    assert.equal(images, 2);
    assert.deepEqual(imageInputs[0], imageInputs[1]);
    assert.equal(job.state, "imported");
    assert.equal(job.correction_review?.status, "passed");
    assert.equal(job.automatic_correction?.next_job_id, undefined);
  } finally { f.close(); }
});

test("cancelling an automatic correction stops the sequence and keeps completed images", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const mark = highlight(f.store, s.id, parent.id, "Fix the chest angle");
    let images = 0;
    let started!: () => void;
    const automaticStarted = new Promise<void>((resolve) => { started = resolve; });
    const studio = new Studio(f.store, { async request(_input, options) {
      if (options.image) {
        images++;
        if (images === 1) return result({ image: png });
        return new Promise<ProviderResult>((_resolve, reject) => {
          options.signal!.addEventListener("abort", () => reject(Error("Cancelled mock generation")), { once: true });
          started();
        });
      }
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id,
        status: "unmet", evidence: "Chest still has the wrong angle.", repair_instruction: "Redraw the chest angle.", remaining_regions: [{ x: .1, y: .1, width: .2, height: .2 }] }] }) });
    } }, () => {}, () => {});
    const rootId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await automaticStarted;
    assert.match(studio.busy!.label, /automatic correction 1 of 3/);
    studio.cancel();
    await studio.pending;
    const root = f.store.find("jobs", rootId), automatic = f.store.data.jobs.at(-1)!;
    assert.equal(root.state, "imported");
    assert.equal(root.automatic_correction?.next_job_id, automatic.id);
    assert.equal(automatic.state, "generation_failed");
    assert.equal(automatic.automatic_correction?.stop_reason, "cancelled");
    assert.equal(f.store.data.revisions.length, 2);
    assert.equal(images, 2);
    assert.equal(studio.busy, null);
  } finally { f.close(); }
});

test("an automatic generation failure is saved on its own request and waits for explicit retry", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const mark = highlight(f.store, s.id, parent.id, "Fix the chest angle");
    let images = 0;
    const studio = new Studio(f.store, { async request(_input, options) {
      if (options.image) {
        images++;
        if (images === 2) throw Error("Mock image provider unavailable");
        return result({ image: png });
      }
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id,
        status: images === 1 ? "unmet" : "satisfied", evidence: "Chest angle comparison.",
        repair_instruction: images === 1 ? "Redraw the chest angle." : "", remaining_regions: images === 1 ? [{ x: .1, y: .1, width: .2, height: .2 }] : [] }] }) });
    } }, () => {}, () => {});
    const rootId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const root = f.store.find("jobs", rootId), automatic = f.store.data.jobs.at(-1)!;
    assert.equal(root.state, "imported");
    assert.equal(automatic.state, "generation_failed");
    assert.match(automatic.generation_error!, /provider unavailable/);
    assert.equal(automatic.automatic_correction?.stop_reason, "generation_failed");
    assert.equal(images, 2);
    studio.runJob(automatic.id);
    await studio.pending;
    assert.equal(images, 3);
    assert.equal(automatic.state, "imported");
    assert.equal(automatic.automatic_correction?.attempt, 1);
    assert.equal(automatic.automatic_correction?.stop_reason, "passed");
    assert.equal(root.automatic_correction?.next_job_id, automatic.id);
  } finally { f.close(); }
});

test("cancelling a visual check saves its generated image and starts no automatic follow-up", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const mark = highlight(f.store, s.id, parent.id, "Fix the chest angle");
    let images = 0;
    const studio = new Studio(f.store, { async request(_input, options) {
      if (options.image) { images++; return result({ image: png }); }
      studio.cancel();
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id,
        status: "unmet", evidence: "Chest still has the wrong angle.", repair_instruction: "Redraw the chest angle." }] }) });
    } }, () => {}, () => {});
    const rootId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    const root = f.store.find("jobs", rootId);
    assert.equal(root.state, "imported");
    assert.equal(root.automatic_correction?.stop_reason, "cancelled");
    assert.equal(root.automatic_correction?.next_job_id, undefined);
    assert.equal(images, 1);
    assert.equal(f.store.data.revisions.length, 2);
  } finally { f.close(); }
});

test("import recovery reuses both the saved image and correction check after restart", async () => {
  let failImport = false;
  const fixture = setup({ inspect(bytes: Buffer) {
    if (failImport) throw Error("Temporary image import failure");
    return codec.inspect(bytes);
  } });
  let reopened: LibraryStore | undefined;
  try {
    const store = fixture.store, s = scene(store), parent = imported(store, s.id);
    const mark = highlight(store, s.id, parent.id, "Fix the chest angle");
    let images = 0, checks = 0;
    const provider: Provider = { async request(_input, options) {
      if (options.image) { images++; return result({ image: png }); }
      checks++;
      failImport = true;
      return result({ text: JSON.stringify({ corrections: [{
        annotation_id: mark.id, status: "satisfied", evidence: "Chest edges align with the camera.", repair_instruction: "",
      }] }) });
    } };
    const studio = new Studio(store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    await studio.pending;
    assert.equal(store.find("jobs", jobId).state, "generation_failed");
    assert.equal(store.find("jobs", jobId).correction_review?.status, "passed");
    // Simulate a close after the check file was saved but before its metadata was committed.
    store.commit(() => {
      delete store.find("jobs", jobId).correction_review;
      delete store.find("jobs", jobId).correction_review_runs;
    });
    store.close();
    reopened = new LibraryStore(fixture.root, resources, codec);
    const restored = new Studio(reopened, provider, () => {}, () => {});
    restored.runJob(jobId);
    await restored.pending;
    assert.equal(reopened.find("jobs", jobId).state, "imported");
    assert.equal(reopened.find("jobs", jobId).correction_review_runs?.length, 1);
    assert.equal(images, 1);
    assert.equal(checks, 2);
    assert.equal(reopened.data.revisions.length, 2);
  } finally { reopened?.close(); fixture.close(); }
});

test("conditional checks persist their skip, freeze the policy into follow-ups and reuse it on a recheck after restart", async () => {
  const fixture = setup();
  let reopened: LibraryStore | undefined;
  let images = 0, checks = 0, automaticStarted!: () => void;
  const automaticWait = new Promise<void>((resolve) => { automaticStarted = resolve; });
  const mark = (() => {
    const s = scene(fixture.store), parent = imported(fixture.store, s.id);
    return { s, parent, mark: highlight(fixture.store, s.id, parent.id, "Align the chest with the camera grid") };
  })();
  const provider: Provider = { async request(_input, options) {
    if (options.image) {
      images++;
      if (images === 1) throw Error("Temporary mocked image failure");
      if (images === 2) return result({ image: png });
      return new Promise<ProviderResult>((_resolve, reject) => {
        options.signal!.addEventListener("abort", () => reject(Error("Cancelled mock automatic generation")), { once: true });
        automaticStarted();
      });
    }
    checks++;
    return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.mark.id, status: "unmet",
      evidence: "The chest still points diagonally to the camera.", repair_instruction: "Rebuild the chest with camera-aligned edges.", remaining_regions: [{ x: .1, y: .1, width: .2, height: .2 }] }] }) });
  } };
  try {
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const rootId = studio.generate({ sceneId: mark.s.id, parentId: mark.parent.id, targets: DEFAULT_WEIGHTS,
      note: "", annotationIds: [], correctionCheckPolicy: "conditional" });
    await studio.pending;
    assert.equal(fixture.store.find("jobs", rootId).state, "generation_failed");
    assert.equal(fixture.store.find("jobs", rootId).correction_check_policy?.mode, "conditional");
    studio.runJob(rootId);
    await automaticWait;
    studio.cancel();
    await studio.pending;
    const root = fixture.store.find("jobs", rootId);
    const child = fixture.store.find("jobs", root.automatic_correction!.next_job_id!);
    assert.deepEqual(root.correction_check_policy, { version: 1, mode: "conditional" });
    assert.deepEqual(child.correction_check_policy, { version: 1, mode: "conditional" });
    assert.equal(root.correction_review?.status, "needs_changes");
    assert.equal(root.correction_review?.assessments?.length, 1);
    assert.equal(root.correction_review?.assessments?.[0].pass, "overview");
    assert.deepEqual(root.correction_review?.skipped_passes?.map((item) => [item.pass, item.reason]), [
      ["detail", "conditional_all_required_corrections_unmet"],
    ]);
    assert.equal(child.automatic_correction?.stop_reason, "cancelled");
    assert.equal(checks, 1);

    fixture.store.close();
    reopened = new LibraryStore(fixture.root, resources, codec);
    const restored = new Studio(reopened, provider, () => {}, () => {});
    restored.checkCorrections(rootId);
    await restored.pending;
    const rechecked = reopened.find("jobs", rootId);
    assert.deepEqual(rechecked.correction_check_policy, { version: 1, mode: "conditional" });
    assert.equal(rechecked.correction_review_runs?.length, 2);
    assert.ok(rechecked.correction_review_runs?.every((run) => run.assessments?.length === 1 && run.skipped_passes?.length === 1));
    assert.equal(checks, 2);
    assert.equal(images, 3);
  } finally { reopened?.close(); fixture.close(); }
});

test("new jobs default to frozen dual checks and malformed conditional overviews still run detail", async () => {
  const fixture = setup();
  try {
    const store = fixture.store, s = scene(store), parent = imported(store, s.id);
    const mark = highlight(store, s.id, parent.id, "Remove the extra doorway");
    const provider: Provider = { async request(_input, options) {
      if (options.image) return result({ image: png });
      if (JSON.stringify(_input).includes("INDEPENDENT OVERVIEW")) return result({ text: "{\"corrections\":[]}" });
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: "unmet",
        evidence: "The extra doorway remains.", repair_instruction: "Remove the doorway." }] }) });
    } };
    const studio = new Studio(store, provider, () => {}, () => {});
    const defaultJob = studio.prepare({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.deepEqual(defaultJob.correction_check_policy, { version: 1, mode: "dual" });
    // Keep the mock sequence focused on the explicitly selected conditional request.
    store.commit(() => { defaultJob.state = "archived"; });
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
      note: "", annotationIds: [], correctionCheckPolicy: "conditional" });
    await studio.pending;
    const job = store.find("jobs", jobId);
    assert.equal(job.correction_check_policy?.mode, "conditional");
    assert.equal(job.correction_review?.assessments?.length, 2);
    assert.equal(job.correction_review?.assessments?.[0].error?.includes("omitted"), true);
    assert.equal(job.correction_review?.assessments?.[1].pass, "detail");
    assert.equal(job.correction_review?.skipped_passes?.length || 0, 0);
  } finally { fixture.close(); }
});

test("legacy jobs without a frozen check policy continue to use both independent passes", async () => {
  const fixture = setup();
  try {
    const store = fixture.store, s = scene(store), parent = imported(store, s.id);
    const mark = highlight(store, s.id, parent.id, "Show the missing stone lintel");
    let images = 0, checks = 0;
    const studio = new Studio(store, { async request(_input, options) {
      if (options.image) { images++; return result({ image: png }); }
      checks++;
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: mark.id, status: "satisfied",
        evidence: "The lintel spans the doorway in the result.", repair_instruction: "" }] }) });
    } }, () => {}, () => {});
    const job = studio.prepare({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    store.commit(() => { delete job.correction_check_policy; });
    studio.runJob(job.id);
    await studio.pending;
    assert.equal(job.correction_check_policy, undefined);
    assert.equal(job.correction_review?.assessments?.length, 2);
    assert.deepEqual(job.correction_review?.assessments?.map((assessment) => assessment.pass), ["overview", "detail"]);
    assert.equal(images, 1);
    assert.equal(checks, 2);
  } finally { fixture.close(); }
});

test("refinements carry ancestor highlights only on their branch and preserve exclusion across restart", () => {
  const fixture = setup();
  let reopened: LibraryStore | undefined;
  try {
    const store = fixture.store, s = scene(store), original = imported(store, s.id),
      next = imported(store, s.id, original.id), sibling = imported(store, s.id, original.id),
      other = scene(store), otherImage = imported(store, other.id);
    const first = highlight(store, s.id, original.id, "Remove the isolated diagonal timber");
    const second = highlight(store, s.id, next.id, "Keep all structures single-level");
    const siblingEdit = highlight(store, s.id, sibling.id, "Sibling-only change");
    highlight(store, other.id, otherImage.id, "Other scene change");
    const dismissed = highlight(store, s.id, original.id, "Dismissed change", "dismissed");
    const studio = new Studio(store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const input = { sceneId: s.id, parentId: next.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] };
    const job = studio.prepare(input);
    assert.deepEqual(job.annotation_ids, [first.id, second.id]);
    assert.deepEqual(branchAnnotations(store.data, s.id, next.id).map((a) => a.id), [first.id, second.id]);
    assert.ok(job.references.find((ref) => ref.annotation_id === first.id)?.title.includes("earlier version"));
    assert.equal((job.annotation_snapshots as { revision_id: string }[])[0].revision_id, original.id);
    assert.throws(() => studio.prepare({ ...input, annotationIds: [siblingEdit.id] }), /selected branch/);
    assert.throws(() => studio.prepare({ ...input, annotationIds: [dismissed.id] }), /selected branch/);
    studio.applyAnnotation(first.id, true);
    assert.deepEqual(studio.prepare(input).annotation_ids, [second.id]);
    assert.equal(includesAnnotation(first), false);
    store.close();
    reopened = new LibraryStore(fixture.root, resources, codec);
    const restored = new Studio(reopened, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    assert.deepEqual(restored.prepare(input).annotation_ids, [second.id]);
    restored.applyAnnotation(first.id);
    assert.deepEqual(restored.prepare(input).annotation_ids, [first.id, second.id]);
    // Existing requests remain frozen even after the inclusion state changes.
    assert.deepEqual(reopened.find("jobs", job.id).annotation_ids, [first.id, second.id]);
  } finally { reopened?.close(); fixture.close(); }
});

test("focused refinement freezes one correction and defers the others without excluding them", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const wall = highlight(f.store, s.id, parent.id, "Show the left wall side face");
    const moss = highlight(f.store, s.id, parent.id, "Remove moss from the floor");
    const studio = new Studio(f.store, { async request(input, options) {
      if (options.image) return result({ image: png });
      return result({ text: JSON.stringify({ corrections: [{ annotation_id: wall.id, status: "satisfied", evidence: "The left wall side face is visible.", repair_instruction: "" }] }) });
    } }, () => {}, () => {});
    f.store.saveDraft(s.id, parent.id, DEFAULT_WEIGHTS, "", [], wall.id);
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [], focusAnnotationId: wall.id });
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.deepEqual(job.annotation_ids, [wall.id]); assert.deepEqual(job.deferred_annotation_ids, [moss.id]);
    assert.match(job.prompt, /FOCUSED REFINEMENT/); assert.doesNotMatch(job.prompt, /Remove moss from the floor/);
    const next = studio.prepare({ sceneId: s.id, parentId: job.result_revision_id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.deepEqual(next.annotation_ids, [wall.id, moss.id]);
    assert.equal(f.store.find("annotations", moss.id).excluded_from_refinement, undefined);
    assert.throws(() => studio.prepare({ sceneId: s.id, parentId: parent.id, targets: {}, note: "", annotationIds: [], focusAnnotationId: "missing" }), /included highlight/);
    const frozen = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8"));
    assert.equal(frozen.focus_annotation_id, wall.id); assert.deepEqual(frozen.deferred_annotation_ids, [moss.id]);
  } finally { f.close(); }
});

test("unfinished reviews keep their status when excluded and corrupt highlight sources cannot be submitted", () => {
  const fixture = setup();
  try {
    const store = fixture.store, s = scene(store), parent = imported(store, s.id);
    const annotation = highlight(store, s.id, parent.id, "Show wall side faces", "needs_clarification", "");
    const studio = new Studio(store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    studio.applyAnnotation(annotation.id, true);
    assert.equal(annotation.status, "needs_clarification");
    studio.applyAnnotation(annotation.id);
    assert.equal(annotation.status, "needs_clarification");
    const input = { sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] };
    assert.deepEqual(studio.prepare(input).annotation_ids, [annotation.id]);
    store.commit(() => { annotation.image_hash = "damaged"; });
    const count = store.data.jobs.length;
    assert.throws(() => studio.prepare(input), /highlighted image changed/);
    assert.equal(store.data.jobs.length, count);
  } finally { fixture.close(); }
});
test("inherited outline hierarchy adds no prompt change to default controls", () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const legacy = { ...DEFAULT_WEIGHTS };
    delete legacy.outline_hierarchy;
    delete parent.targets.outline_hierarchy;
    assert.equal(normalizeWeights(legacy).outline_hierarchy, 0);
    assert.equal(normalizeWeights({ outline_hierarchy: NaN }).outline_hierarchy, 0);
    // Intentional snapshot change: numeric control lists now compile to semantic directions.
    assert.equal(hash(compose(s, undefined, legacy, "", [], [])),
      "913bb020409fdceb38165554d0a943bc26b87c31f1c9ec58fc160d9af7f7cf12");
    assert.equal(hash(compose(s, parent, normalizeWeights(legacy), "", [], [])),
      "c7e5d281c6a569341b6186ce326d048742798ea0a6d9f6bc55198a52b94cdd2a");
    parent.targets.outline_hierarchy = 12;
    assert.doesNotMatch(compose(s, parent, DEFAULT_WEIGHTS, "", [], []), /OUTLINE HIERARCHY|Signed hierarchy offset/);
  } finally { f.close(); }
});

test("explicit outline hierarchy survives drafts and frozen requests without changing guides or outline emphasis", () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    delete parent.targets.outline_hierarchy;
    const guidesBefore = structuredClone(f.store.data.guides);
    const targets = { ...normalizeWeights(parent.targets), outline_hierarchy: 6.125 };
    f.store.saveDraft(s.id, parent.id, targets, "", []);
    const saved = JSON.parse(fs.readFileSync(path.join(f.root, "library.json"), "utf8"));
    assert.equal(saved.refinement_drafts.at(-1).targets.outline_hierarchy, 6.125);
    const studio = new Studio(f.store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const job = studio.prepare({ sceneId: s.id, parentId: parent.id, targets, note: "", annotationIds: [] });
    assert.match(job.prompt, /Outline hierarchy: make a clear increase relative to the Parent/);
    assert.match(job.prompt, /clearer standalone-object contours against quieter continuous ground cover and background masses/);
    assert.doesNotMatch(job.prompt, /Signed hierarchy offset: 6\.125|Parent offset: 0/);
    assert.match(job.prompt, /no isometric view/i);
    const frozen = JSON.parse(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8"));
    assert.equal(frozen.targets.outline_hierarchy, 6.125);
    assert.equal(frozen.prompt, job.prompt);
    const activeParent = f.store.importResult(job.id, png);
    const unchanged = studio.prepare({ sceneId: s.id, parentId: activeParent.id, targets, note: "", annotationIds: [] });
    assert.match(unchanged.prompt, /CONTROL OUTCOMES STILL TO VERIFY/);
    assert.deepEqual(unchanged.control_requests, job.control_requests);
    const less = studio.prepare({ sceneId: s.id, parentId: activeParent.id,
      targets: { ...targets, outline_hierarchy: -3 }, note: "", annotationIds: [] });
    assert.match(less.prompt, /Outline hierarchy: make a pronounced decrease relative to the Parent/);
    assert.match(less.prompt, /more even contour prominence across gameplay objects and background/);
    const inherit = studio.prepare({ sceneId: s.id, parentId: activeParent.id,
      targets: { ...targets, outline_hierarchy: 0 }, note: "", annotationIds: [] });
    assert.match(inherit.prompt, /Outline hierarchy: withdraw this explicit adjustment and use Current \/ inherit/);
    assert.match(inherit.prompt, /zero does not mean to undo or reverse an earlier image change/);
    assert.equal(activeParent.targets.outline_hierarchy, 6.125);
    assert.deepEqual(f.store.data.guides, guidesBefore);
  } finally { f.close(); }
});

test("hierarchy highlight suggestions can leave zero and be undone for old annotations", async () => {
  const f = setup();
  try {
    const s = scene(f.store), parent = imported(f.store, s.id);
    const annotation = highlight(f.store, s.id, parent.id,
      "Make gameplay-object outlines stand out more from the background throughout this scene.");
    delete annotation.base_targets.outline_hierarchy;
    const provider: Provider = { async request() { return result({ text: JSON.stringify({
      status: "ready", instruction: annotation.comment, global_rule: "", slider_targets: { outline_hierarchy: 12 },
    }) }); } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    studio.analyzeAnnotation(annotation.id);
    await studio.pending;
    assert.equal(annotation.slider_targets.outline_hierarchy, 12);
    studio.applyAnnotation(annotation.id);
    assert.equal(f.store.data.refinement_drafts.at(-1)?.targets.outline_hierarchy, 12);
    studio.applyAnnotation(annotation.id, true);
    assert.equal(normalizeWeights(f.store.data.refinement_drafts.at(-1)?.targets).outline_hierarchy, 0);
  } finally { f.close(); }
});

test("weight buttons add one unbounded absolute unit without percentage scaling", () => {
  let value = 65;
  for (let i = 0; i < 3; i++) value = adjustWeight(value, 1);
  assert.equal(value, 68);
  assert.equal(describeWeightChange(65, value), "+3 weight units");
  for (let i = 0; i < 3; i++) value = adjustWeight(value, -1);
  assert.equal(value, 65);
  assert.equal(adjustWeight(20, -1), 19);
  assert.equal(adjustWeight(1000, 1), 1001);
  assert.equal(adjustWeight(-65, 1), -64);
  assert.equal(adjustWeight(-65, -1), -66);
  assert.equal(adjustWeight(0, 1), 1);
  assert.equal(adjustWeight(0, -1), -1);
  assert.equal(adjustWeight(0.01, -1), -0.99);
  assert.equal(adjustWeight(999, 1), 1000);
  assert.equal(adjustWeight(-1000, -1), -1001);
  assert.equal(adjustWeight(36.05, 1), 37.05);
  assert.equal(normalizeWeights({ structure: 68, texture: 19 }).structure, 68);
  assert.equal(describeWeightChange(0, 1), "+1 weight unit");
  assert.equal(describeWeightChange(65, 65), "unchanged");
});

test("new drawing controls survive old drafts, prompt assembly, and frozen requests", () => {
  const fixture = setup();
  try {
    const store = fixture.store, s = scene(store), parent = imported(store, s.id);
    delete parent.targets.svg_style;
    delete parent.targets.gradient_colors;
    const restored = normalizeWeights(parent.targets);
    assert.equal(restored.svg_style, DEFAULT_WEIGHTS.svg_style);
    assert.equal(restored.gradient_colors, DEFAULT_WEIGHTS.gradient_colors);
    const targets = { ...restored, svg_style: 38, gradient_colors: adjustWeight(restored.gradient_colors, -1) };
    store.saveDraft(s.id, parent.id, targets, "", []);
    assert.deepEqual(store.data.refinement_drafts.at(-1)?.targets, targets);
    const studio = new Studio(store, { async request() { throw Error("No provider call expected"); } }, () => {}, () => {});
    const job = studio.prepare({ sceneId: s.id, parentId: parent.id, targets, note: "", annotationIds: [] });
    assert.match(job.prompt, /SVG drawing style: make a slight increase relative to the Parent/);
    assert.match(job.prompt, /Gradient colors: make a slight decrease relative to the Parent/);
    assert.doesNotMatch(job.prompt, /SVG drawing style:.*\b38\b|Gradient colors:.*\b19\b/);
    assert.match(job.prompt, /drawing treatment, not a file-format control/);
    const frozen = JSON.parse(fs.readFileSync(path.join(fixture.root, "jobs", job.id, "request.json"), "utf8"));
    assert.equal(frozen.targets.svg_style, targets.svg_style);
    assert.equal(frozen.targets.gradient_colors, targets.gradient_colors);
  } finally { fixture.close(); }
});
test("library migrations preserve unknown fields and reject damaged links and future schemas", () => {
  const fixture = setup();
  try {
    const old = structuredClone(fixture.store.data);
    old.schema_version = 1;
    delete (old as Record<string, unknown>).frozen_payload_storage_version;
    delete (old as Record<string, unknown>).annotations;
    delete (old as Record<string, unknown>).refinement_drafts;
    delete (old as Record<string, unknown>).style_sessions;
    delete (old as Record<string, unknown>).learn_sessions;
    old.custom_field = { keep: true };
    const migrated = migrate(old);
    assert.equal(migrated.schema_version, 4);
    assert.deepEqual(migrated.custom_field, { keep: true });
    assert.throws(() => migrate({ ...old, schema_version: 99 }), /unsupported/);
    const s = scene(fixture.store);
    s.accepted_revision_id = "missing";
    assert.throws(() => migrate(fixture.store.data), /missing accepted/);
  } finally {
    fixture.close();
  }
});
test("immutable versions preserve branching, source bytes and export collisions", () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store),
      first = imported(fixture.store, s.id),
      second = imported(fixture.store, s.id, first.id),
      branch = imported(fixture.store, s.id, first.id);
    assert.equal(branch.parent_id, first.id);
    assert.notEqual(second.image_path, branch.image_path);
    fixture.store.decide(second.id, "accepted", 8);
    fixture.store.decide(branch.id, "rejected");
    assert.equal(fixture.store.scene(s.id).accepted_revision_id, second.id);
    assert.equal(hash(fs.readFileSync(first.image_path)), first.sha256);
    const out = path.join(fixture.root, "exports/abbey.png");
    fixture.store.exportRevision(second.id, out);
    assert.ok(fs.existsSync(out + ".json"));
    assert.ok(fs.existsSync(out.slice(0, -4) + ".prompt.txt"));
    assert.throws(
      () => fixture.store.exportRevision(second.id, out),
      /already exists/,
    );
    assert.equal(hash(fs.readFileSync(out)), second.sha256);
  } finally {
    fixture.close();
  }
});
test("library locks and optimistic writes prevent lost updates", () => {
  const fixture = setup();
  try {
    assert.throws(
      () => new LibraryStore(fixture.root, resources, codec),
      /already open/,
    );
    const manifest = path.join(fixture.root, "library.json"),
      disk = JSON.parse(fs.readFileSync(manifest, "utf8"));
    disk.external_change = true;
    fs.writeFileSync(manifest, JSON.stringify(disk));
    assert.throws(() => scene(fixture.store), /Another application/);
    assert.equal(fixture.store.data.scenes.length, 0);
    assert.equal(
      JSON.parse(fs.readFileSync(manifest, "utf8")).external_change,
      true,
    );
  } finally {
    fixture.close();
  }
});
test("corrupt manifest recovery preserves damaged data and future schema never rolls back", () => {
  const fixture = setup();
  try {
    scene(fixture.store);
    fixture.store.close();
    const manifest = path.join(fixture.root, "library.json");
    fs.writeFileSync(manifest, "broken");
    const reopened = new LibraryStore(fixture.root, resources, codec);
    assert.ok(
      fs.readdirSync(fixture.root).some((x) => x.includes(".damaged-")),
    );
    reopened.close();
    fs.writeFileSync(
      manifest,
      JSON.stringify({ ...reopened.data, schema_version: 100 }),
    );
    assert.throws(
      () => new LibraryStore(fixture.root, resources, codec),
      /unsupported/,
    );
    assert.equal(
      JSON.parse(fs.readFileSync(manifest, "utf8")).schema_version,
      100,
    );
  } finally {
    fixture.close();
  }
});
test("copy rebases library paths without changing prompts or the source object", () => {
  const original = {
    image_path: "C:/old/library/scenes/a/image.png",
    prompt: "Preserve C:/old/library/scenes/a/image.png",
    nested: [{ image_path: "C:\\old\\library\\references\\a.png" }],
  };
  const copy = rebaseLibrary(
    original,
    "C:/old/library",
    "C:/new/library",
  ) as typeof original;
  assert.equal(
    copy.image_path,
    path.join("C:/new/library", "scenes/a/image.png"),
  );
  assert.equal(copy.prompt, original.prompt);
  assert.equal(original.image_path, "C:/old/library/scenes/a/image.png");
});
test("mentions require one kept scene and never silently choose ambiguous tags", () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store),
      r = imported(fixture.store, s.id);
    assert.throws(
      () =>
        resolveMentions(
          "@old-abbey",
          fixture.store.data.scenes,
          fixture.store.data.revisions,
        ),
      /Keep a version/,
    );
    fixture.store.decide(r.id, "accepted");
    assert.equal(
      resolveMentions(
        "@old-abbey #abbey",
        fixture.store.data.scenes,
        fixture.store.data.revisions,
      ).length,
      2,
    );
    scene(fixture.store);
    assert.throws(
      () =>
        resolveMentions(
          "#abbey",
          fixture.store.data.scenes,
          fixture.store.data.revisions,
        ),
      /multiple scenes/,
    );
  } finally {
    fixture.close();
  }
});
test("generation freezes references and imports a provider image before showing success", async () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store);
    let prompt = "";
    const provider: Provider = {
      async request(input) {
        prompt = JSON.stringify(input);
        return result({ image: png });
      },
    };
    const studio = new Studio(
      fixture.store,
      provider,
      () => {},
      () => {},
    );
    const jobId = studio.generate({
      sceneId: s.id,
      parentId: "",
      targets: DEFAULT_WEIGHTS,
      note: "Preserve masonry",
      annotationIds: [],
    });
    assert.equal(studio.busy?.id, jobId);
    await studio.pending;
    const job = fixture.store.find("jobs", jobId);
    assert.equal(job.state, "imported");
    assert.ok(
      job.references.every((x) =>
        x.image_path.includes(path.join("jobs", jobId)),
      ),
    );
    assert.ok(prompt.includes("Preserve masonry"));
    assert.equal(fixture.store.data.revisions.length, 1);
    assert.equal(studio.busy, null);
  } finally {
    fixture.close();
  }
});
test("failed and interrupted generation remain retryable without losing the frozen request", async () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store);
    let fail = true;
    const provider: Provider = {
      async request() {
        if (fail) throw Error("Temporary failure");
        return result({ image: png });
      },
    };
    const studio = new Studio(
      fixture.store,
      provider,
      () => {},
      () => {},
    );
    const jobId = studio.generate({
      sceneId: s.id,
      parentId: "",
      targets: DEFAULT_WEIGHTS,
      note: "keep it",
      annotationIds: [],
    });
    await studio.pending;
    assert.equal(fixture.store.find("jobs", jobId).state, "generation_failed");
    fail = false;
    studio.runJob(jobId);
    await studio.pending;
    assert.equal(fixture.store.data.jobs.length, 1);
    assert.equal(fixture.store.find("jobs", jobId).state, "imported");
    fixture.store.commit(() => {
      fixture.store.find("jobs", jobId).state = "generating";
    });
    fixture.store.close();
    const reopened = new LibraryStore(fixture.root, resources, codec);
    assert.equal(reopened.find("jobs", jobId).state, "generation_failed");
    reopened.close();
  } finally {
    fixture.close();
  }
});
test("a transport deadline releases the studio, saves the failure and permits only an explicit retry", async (context) => {
  const fixture = setup();
  let calls = 0;
  let retry = false;
  context.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (!retry) return new Promise<Response>(() => {});
    return new Response(JSON.stringify({ id: "response-retry", status: "completed", output: [
      { type: "image_generation_call", result: png.toString("base64") },
    ] }));
  });
  try {
    const s = scene(fixture.store);
    const studio = new Studio(fixture.store, new OpenAIProvider(() => "test", { image: 50, text: 50 }), () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: "", targets: DEFAULT_WEIGHTS, note: "Keep this saved request", annotationIds: [] });
    const prompt = fixture.store.find("jobs", jobId).prompt;
    await studio.pending;
    const job = fixture.store.find("jobs", jobId);
    assert.equal(studio.busy, null);
    assert.equal(job.state, "generation_failed");
    assert.match(job.generation_error!, /did not finish/);
    assert.equal(calls, 1);
    assert.equal(fixture.store.data.revisions.length, 0);
    assert.equal(job.provider_response_runs?.at(-1)?.status, "failed");
    assert.ok(fs.existsSync(job.provider_response_file!));
    retry = true;
    studio.runJob(jobId);
    await studio.pending;
    assert.equal(calls, 2);
    assert.equal(job.state, "imported");
    assert.equal(job.prompt, prompt);
    assert.equal(fixture.store.data.jobs.length, 1);
    assert.equal(fixture.store.data.revisions.length, 1);
  } finally { fixture.close(); }
});

test("cancel records failure and never starts a second request while busy", async () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store);
    const provider: Provider = {
      async request(_input, { signal }) {
        return new Promise((_resolve, reject) =>
          signal.addEventListener("abort", () => reject(Error("aborted")), {
            once: true,
          }),
        );
      },
    };
    const studio = new Studio(
      fixture.store,
      provider,
      () => {},
      () => {},
    );
    const jobId = studio.generate({
      sceneId: s.id,
      parentId: "",
      targets: DEFAULT_WEIGHTS,
      note: "",
      annotationIds: [],
    });
    assert.throws(() => studio.runJob(jobId), /Wait for/);
    studio.cancel();
    await studio.pending;
    assert.equal(fixture.store.find("jobs", jobId).state, "generation_failed");
    assert.match(
      fixture.store.find("jobs", jobId).generation_error!,
      /cancelled/,
    );
  } finally {
    fixture.close();
  }
});
test("practice scoring preserves history, fixes the setting, finishes and learns once", async () => {
  const fixture = setup();
  try {
    const s = fixture.store.createScene({
      title: "",
      brief: "",
      tags: [],
      aspect: "1536x1024",
      practice: true,
    });
    const session = fixture.store.data.style_sessions[0];
    let reviews = 0;
    const provider: Provider = {
      async request(input, options) {
        if (options.image) return result({ image: png });
        if (JSON.stringify(input).includes("REVIEW REUSABLE GUIDE PREFERENCE"))
          return result({ text: JSON.stringify(preferenceReviewResponse(input, { decision: "add", reason: "Supported by actual style feedback." })) });
        reviews++;
        assert.match(JSON.stringify(input), /Final score: 9\/10/);
        const runs = session.guide_learning_runs as Record<string, unknown>[];
        const request = runs.at(-1)?.score_delta_request as Record<string, unknown>;
        return result({
          text: JSON.stringify({
            contract_version: request.contract_version,
            base_catalog_id: request.base_catalog_id,
            selected_revision_id: request.selected_revision_id,
            summary: "Better contours",
            operations: [{ kind: "add", text: "Keep selective dark contours.", applies_to: "Character contours",
              evidence: [{ revision_id: session.current_revision_id,
                visual_observation: "The final image has clearer selective contours after scoring." }] }],
          }),
        });
      },
    };
    const studio = new Studio(
      fixture.store,
      provider,
      () => {},
      () => {},
    );
    studio.generate({
      sceneId: s.id,
      parentId: "",
      targets: {},
      note: "",
      annotationIds: [],
      sessionId: session.id,
    });
    await studio.pending;
    assert.throws(
      () => studio.practiceFeedback(session.id, 0, "", false),
      /1 to 10/,
    );
    studio.practiceFeedback(session.id, 5, "less grain", false);
    await studio.pending;
    assert.equal(session.revision_ids.length, 2);
    assert.equal(session.feedback[0].score, 5);
    studio.practiceFeedback(session.id, 9, "", true);
    await studio.pending;
    assert.equal(session.status, "completed");
    assert.equal(
      fixture.store.scene(s.id).accepted_revision_id,
      session.current_revision_id,
    );
    assert.match(fixture.store.guide()!.text, /Keep selective dark contours/);
    studio.reviewGuide("practice", session.id);
    await studio.pending;
    assert.equal(reviews, 1);
  } finally {
    fixture.close();
  }
});
test("highlight review asks clarification, applies and undoes the draft without generation", async () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store),
      r = imported(fixture.store, s.id);
    const annotation = fixture.store.createAnnotation(
      s.id,
      r.id,
      [
        { x: 0.1, y: 0.1 },
        { x: 0.8, y: 0.1 },
        { x: 0.8, y: 0.8 },
      ],
      "Fix the outlines",
      png,
      DEFAULT_WEIGHTS,
    );
    let turn = 0,
      requests = 0;
    const provider: Provider = {
      async request(_input, options) {
        assert.equal(options.image, undefined);
        requests++;
        if (JSON.stringify(_input).includes("REVIEW REUSABLE GUIDE PREFERENCE"))
          return result({ text: JSON.stringify(preferenceReviewResponse(_input, { decision: "add", reason: "The feedback supports the preference." })) });
        return result({
          text: JSON.stringify(
            ++turn === 1
              ? {
                  status: "needs_clarification",
                  clarification_question: "All matching objects?",
                  instruction: "",
                  slider_targets: {},
                }
              : {
                  status: "ready",
                  instruction:
                    "Strengthen the same weak outlines across the image.",
                  global_rule: "Use clear outer contours.",
                  slider_targets: { outlines: 999999, unknown: 9 },
                },
          ),
        });
      },
    };
    const studio = new Studio(
      fixture.store,
      provider,
      () => {},
      () => {},
    );
    studio.analyzeAnnotation(annotation.id);
    await studio.pending;
    assert.equal(annotation.status, "needs_clarification");
    studio.analyzeAnnotation(annotation.id, "Yes, all matches.");
    await studio.pending;
    assert.equal(annotation.status, "ready");
    assert.equal(annotation.slider_targets.outlines, 999999);
    assert.equal(annotation.slider_targets.unknown, undefined);
    studio.applyAnnotation(annotation.id);
    assert.equal(
      fixture.store.data.refinement_drafts[0].annotation_ids[0],
      annotation.id,
    );
    assert.equal(fixture.store.data.refinement_drafts[0].targets.outlines, 999999);
    studio.applyAnnotation(annotation.id, true);
    assert.equal(fixture.store.data.refinement_drafts[0].note, "");
    assert.equal(fixture.store.data.refinement_drafts[0].targets.outlines, 60);
    assert.equal(requests, 3);
    assert.equal(fixture.store.data.revisions.length, 1);
  } finally {
    fixture.close();
  }
});
test("reference learning stays a draft until explicitly saved", async () => {
  const fixture = setup();
  try {
    const provider: Provider = {
      async request(input) {
        if (JSON.stringify(input).includes("REVIEW REUSABLE GUIDE PREFERENCE")) return result({ text: JSON.stringify(preferenceReviewResponse(input, { decision: "add", reason: "The saved preference is confirmed." })) });
        return result({
          text: JSON.stringify({
            message: "Would you prefer lighter internal lines?",
            highlights: [
              { x: 0.1, y: 0.1, width: 0.2, height: 0.2, label: "Lines" },
            ],
            quick_replies: ["Keep lighter internal lines."],
            instruction_proposals: "- Keep lighter internal lines.",
          }),
        });
      },
    };
    const studio = new Studio(
        fixture.store,
        provider,
        () => {},
        () => {},
      ),
      sessionId = studio.createLearning(png, "Reference.png"),
      before = fixture.store.data.guides.length;
    studio.discussReference(sessionId, "Study this");
    await studio.pending;
    assert.equal(fixture.store.data.guides.length, before);
    assert.equal(
      fixture.store.find("learn_sessions", sessionId).messages.length,
      2,
    );
    studio.applyLearning(sessionId);
    await studio.pending;
    assert.equal(fixture.store.data.guides.length, before + 1);
    assert.match(fixture.store.guide()!.text, /lighter internal lines/);
  } finally {
    fixture.close();
  }
});
test("provider response evidence survives failure, import error, restart and explicit retry", async () => {
  let failImport = false;
  const importCodec: ImageCodec = {
    inspect(bytes) {
      if (failImport) { failImport = false; throw Error("Temporary image import failure"); }
      return { ...pngHeader(bytes), thumbnail: bytes };
    },
  };
  const f = setup(importCodec);
  let store = f.store;
  let closed = false;
  let calls = 0;
  let reopened: LibraryStore | undefined;
  try {
    const s = scene(store);
    const job = store.prepare(s.id, "", DEFAULT_WEIGHTS, "", "frozen request", []);
    const capturedInputs: unknown[][] = [], capturedOptions: any[] = [];
    const provider: Provider = {
      async request(input, options) {
        capturedInputs.push(input); capturedOptions.push(options);
        calls++;
        if (calls === 1) {
          const incomplete = sanitizeProviderResponse({
            id: "response-incomplete-studio",
            status: "incomplete",
            usage: { input_tokens: 11, output_tokens: 2 },
            output: [{ type: "image_generation_call", id: "ig-incomplete", usage: { output_tokens: 5 } }],
          }, 200);
          options.onResponseEvidence?.(incomplete);
          throw Error("The provider did not complete this response.");
        }
        const response = parseResponse({
          id: "response-import-error",
          status: "completed",
          usage: { input_tokens: 19, output_tokens: 4 },
          output: [{ type: "image_generation_call", id: "ig-import", usage: { output_tokens: 8 }, result: png.toString("base64") }],
        }, 200);
        options.onResponseEvidence?.(response.evidence!);
        return response;
      },
    };
    const studio = new Studio(store, provider, () => {}, () => {});
    studio.runJob(job.id);
    await studio.pending;
    assert.equal(job.state, "generation_failed");
    assert.equal(job.prompt_structure, undefined);
    assert.equal((capturedInputs[0][0] as any).content[0].text, GENERATION_INSTRUCTIONS);
    assert.equal((capturedInputs[0][1] as any).content[0].text, "frozen request\nGenerate exactly one PNG now.");
    assert.equal(capturedOptions[0].promptCache, undefined);
    assert.equal(job.response_id, "response-incomplete-studio");
    assert.equal(job.usage?.input_tokens, 11);
    assert.equal(job.image_usage?.output_tokens, 5);
    const firstEvidence = job.provider_response_runs?.[0].provider_response_file!;
    assert.ok(fs.existsSync(firstEvidence));
    assert.equal(JSON.parse(fs.readFileSync(firstEvidence, "utf8")).status, "incomplete");

    // The retry is an explicit new attempt. Its response evidence is saved before
    // the local image import fails, and the generated PNG is reusable after restart.
    failImport = true;
    studio.runJob(job.id);
    await studio.pending;
    assert.equal(job.state, "generation_failed");
    assert.match(job.generation_error!, /Temporary image import failure/);
    assert.equal(job.provider_response_runs?.length, 2);
    assert.ok(fs.existsSync(path.join(f.root, "jobs", job.id, "generated.png")));
    const secondEvidence = job.provider_response_runs?.[1].provider_response_file!;
    const evidenceText = fs.readFileSync(secondEvidence, "utf8");
    assert.match(evidenceText, /ig-import/);
    assert.doesNotMatch(evidenceText, /iVBORw0KGgo/);

    store.close();
    closed = true;
    reopened = new LibraryStore(f.root, resources, codec);
    const restored = reopened.find("jobs", job.id);
    const restarted = new Studio(reopened, provider, () => {}, () => {});
    restarted.runJob(job.id);
    await restarted.pending;
    assert.equal(restored.state, "imported");
    assert.equal(calls, 2);
    const ledger = collectUsageLedger(reopened.data);
    const attempts = ledger.entries.filter((entry) => entry.category === "image_generation");
    assert.equal(attempts.length, 2);
    assert.equal(summarizeUsage(attempts).responseUsage.inputTokens, 30);
    assert.equal(summarizeUsage(attempts).toolUsage.outputTokens, 13);
    assert.ok(fs.existsSync(firstEvidence));
    assert.ok(fs.existsSync(secondEvidence));
  } finally {
    reopened?.close();
    if (!closed) store.close();
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("a completed response keeps its usage when later highlight validation fails", async () => {
  const f = setup();
  try {
    const s = scene(f.store);
    const parent = imported(f.store, s.id);
    const annotation = highlight(f.store, s.id, parent.id, "Clarify the roof edge");
    const evidence = sanitizeProviderResponse({
      id: "response-invalid-highlight-json",
      status: "completed",
      usage: { input_tokens: 27, output_tokens: 6 },
      output: [{ type: "message", content: [{ type: "output_text", text: "not json" }] }],
    }, 200);
    const provider: Provider = {
      async request(_input, options) {
        options.onResponseEvidence?.(evidence);
        return {
          responseId: evidence.responseId, text: "not json", usage: evidence.usage,
          imageUsage: evidence.imageUsage, revisedPrompt: "", evidence,
        };
      },
    };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    studio.analyzeAnnotation(annotation.id);
    await studio.pending;
    assert.equal(annotation.status, "analysis_failed");
    const run = (annotation.analysis_runs as Record<string, unknown>[])[0];
    assert.equal(run.response_id, evidence.responseId);
    assert.equal((run.usage as { input_tokens: number }).input_tokens, 27);
    assert.ok(fs.existsSync(String(run.provider_response_file)));
    const ledger = collectUsageLedger(f.store.data);
    const attempt = ledger.entries.find((entry) => entry.category === "highlight_analysis");
    assert.equal(attempt?.status, "failed");
    assert.equal(attempt?.responseUsage.inputTokens, 27);
  } finally {
    f.close();
  }
});

test("provider parsing requires valid JSON and extracts PNG and reported usage", () => {
  const parsed = parseResponse({
    id: "test",
    status: "completed",
    usage: { input_tokens: 2, output_tokens: 4 },
    output: [
      {
        type: "message",
        content: [{ type: "output_text", text: '{"ok":true}' }],
      },
      {
        type: "image_generation_call",
        result: png.toString("base64"),
        usage: { output_tokens: 3 },
      },
    ],
  });
  assert.equal(parsed.image?.equals(png), true);
  assert.equal(parsed.imageUsage.output_tokens, 3);
  assert.equal(jsonObject(parsed.text).ok, true);
  assert.throws(() => jsonObject("not json"), /unreadable/);
  assert.throws(
    () => parseResponse({ status: "incomplete" }),
    /did not complete/,
  );
  assert.equal(
    mergeLearning("Original", "- New rule").includes("Original"),
    true,
  );
});

function correctionAnswer(annotationId: string, pass: "overview" | "detail", status: "satisfied" | "unmet" = "satisfied") {
  return JSON.stringify({ corrections: [{
    annotation_id: annotationId,
    status,
    evidence: `${pass} confirms the requested doorway outcome in the result.`,
    repair_instruction: status === "unmet" ? "Rebuild the requested doorway." : "",
    visible_change: "changed",
    progress: { version: 1, outcome: status === "unmet" ? "improved" : "unchanged",
      evidence: `${pass} compares the requested doorway panels in the clean Parent and Generated result.` },
    remaining_regions: status === "unmet" ? [{ x: .2, y: .3, width: .1, height: .1 }] : [],
  }] });
}

function correctionEvidence(text: string, responseId: string) {
  return parseResponse({
    id: responseId,
    status: "completed",
    usage: { input_tokens: 30, output_tokens: 12 },
    output: [{ type: "message", content: [{ type: "output_text", text }] }],
  }).evidence!;
}

test("parallel checks are concurrent, retain fixed assessment order, and leave dual prompts unchanged", async () => {
  const run = async (policy: "dual" | "parallel", delays: { overview: number; detail: number }) => {
    const fixture = setup();
    try {
      const s = scene(fixture.store), parent = imported(fixture.store, s.id);
      const mark = highlight(fixture.store, s.id, parent.id, "Remove the extra doorway.");
      const completionOrder: string[] = [], activeLabels: string[] = [];
      let activeChecks = 0, maxActiveChecks = 0;
      let studio!: Studio;
      const provider: Provider = { async request(input, options) {
        if (options.image) return result({ image: png });
        const pass = JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
        activeChecks++;
        maxActiveChecks = Math.max(maxActiveChecks, activeChecks);
        activeLabels.push(studio.busy?.label || "");
        try {
          await new Promise<void>((resolve) => setTimeout(resolve, delays[pass]));
          completionOrder.push(pass);
        } finally { activeChecks--; }
        return result({ text: correctionAnswer(mark.id, pass) });
      } };
      studio = new Studio(fixture.store, provider, () => {}, () => {});
      const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
        note: "", annotationIds: [], correctionCheckPolicy: policy });
      await studio.pending;
      const job = fixture.store.find("jobs", jobId), review = job.correction_review!;
      const stableText = (value = "") => value.replaceAll(mark.id, "<correction>").replaceAll(parent.id, "<parent>");
      const semanticReview = {
        status: review.status,
        error: review.error || "",
        disagreements: review.disagreements || [],
        corrections: review.corrections.map((correction) => ({ ...correction, annotation_id: "<correction>" })),
        assessments: review.assessments!.map((assessment) => ({
          pass: assessment.pass, status: assessment.status, prompt: stableText(assessment.prompt),
          response_text: stableText(assessment.response_text), error: assessment.error || "",
          corrections: assessment.corrections.map((correction) => ({ ...correction, annotation_id: "<correction>" })),
        })),
      };
      return { maxActiveChecks, completionOrder, activeLabels, semanticReview, job };
    } finally { fixture.close(); }
  };

  const parallel = await run("parallel", { overview: 55, detail: 55 });
  const reversed = await run("parallel", { overview: 70, detail: 5 });
  const dual = await run("dual", { overview: 55, detail: 55 });
  assert.equal(parallel.maxActiveChecks, 2, "parallel policy must have both checks in flight together");
  assert.equal(reversed.maxActiveChecks, 2, "parallel policy must overlap checks regardless of completion order");
  assert.equal(dual.maxActiveChecks, 1, "dual policy must keep the checks sequential");
  assert.deepEqual(reversed.completionOrder, ["detail", "overview"]);
  assert.deepEqual(parallel.job.correction_review?.assessments?.map((assessment) => assessment.pass), ["overview", "detail"]);
  assert.deepEqual(reversed.job.correction_review?.assessments?.map((assessment) => assessment.pass), ["overview", "detail"]);
  assert.deepEqual(parallel.semanticReview, reversed.semanticReview);
  assert.deepEqual(parallel.semanticReview, dual.semanticReview);
  assert.ok(parallel.activeLabels.every((label) => label.includes("overview and detail in parallel")));
  assert.equal(parallel.job.correction_check_policy?.mode, "parallel");
  assert.match(parallel.job.prompt_structure?.checks?.developer_policy || "", /evidence: one sentence per item; repair direction only for unmet items\./);
  assert.equal(dual.job.correction_check_policy?.mode, "dual");
  assert.doesNotMatch(dual.job.prompt_structure?.checks?.developer_policy || "", /evidence: one sentence per item/);
});

test("a failed parallel sibling is visible, then retry requests only that pass and records check_failed", async () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store), parent = imported(fixture.store, s.id);
    const mark = highlight(fixture.store, s.id, parent.id, "Remove the extra doorway.");
    const requests: string[] = [];
    let failDetailOnce = true;
    const provider: Provider = { async request(input, options) {
      if (options.image) return result({ image: png });
      const pass = JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
      requests.push(pass);
      if (pass === "detail" && failDetailOnce) { failDetailOnce = false; throw Error("Mock detail check failed"); }
      return result({ text: correctionAnswer(mark.id, pass) });
    } };
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
      note: "", annotationIds: [], correctionCheckPolicy: "parallel" });
    await studio.pending;
    const job = fixture.store.find("jobs", jobId);
    assert.equal(job.state, "imported");
    assert.equal(job.correction_review?.status, "failed");
    assert.match(job.correction_review?.error || "", /Mock detail check failed/);
    assert.ok(job.correction_review?.assessments?.find((assessment) => assessment.pass === "overview")?.response_text);
    assert.match(job.correction_review?.assessments?.find((assessment) => assessment.pass === "detail")?.error || "", /Mock detail check failed/);
    assert.equal(job.automatic_correction?.stop_reason, "check_failed");

    studio.checkCorrections(jobId);
    await studio.pending;
    assert.deepEqual(requests, ["overview", "detail", "detail"]);
    assert.equal(fixture.store.find("jobs", jobId).correction_review?.status, "passed");
    assert.equal(fixture.store.find("jobs", jobId).automatic_correction?.stop_reason, "passed");
  } finally { fixture.close(); }
});

test("cancellation preserves a completed parallel response and restart requests only the missing pass", async () => {
  const fixture = setup();
  let reopened: LibraryStore | undefined;
  let originalClosed = false;
  try {
    const s = scene(fixture.store), parent = imported(fixture.store, s.id);
    const mark = highlight(fixture.store, s.id, parent.id, "Remove the extra doorway.");
    let bothStarted!: () => void;
    let overviewEvidenceSaved!: () => void;
    const started = new Promise<void>((resolve) => { bothStarted = resolve; });
    const evidenceSaved = new Promise<void>((resolve) => { overviewEvidenceSaved = resolve; });
    const initialRequests: string[] = [];
    const provider: Provider = { async request(input, options) {
      if (options.image) return result({ image: png });
      const pass = JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
      initialRequests.push(pass);
      if (initialRequests.length === 2) bothStarted();
      if (pass === "overview") {
        const text = correctionAnswer(mark.id, pass);
        options.onResponseEvidence?.(correctionEvidence(text, "saved-overview-response"));
        overviewEvidenceSaved();
      }
      return new Promise<ProviderResult>((_resolve, reject) => {
        options.signal.addEventListener("abort", () => reject(Error(`Mock ${pass} request cancelled`)), { once: true });
      });
    } };
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
      note: "", annotationIds: [], correctionCheckPolicy: "parallel" });
    await started;
    await evidenceSaved;
    const reviewFile = path.join(fixture.root, "jobs", jobId, "correction-review.json");
    const deadline = Date.now() + 3000;
    let savedOverview: Record<string, any> | undefined;
    while (Date.now() < deadline) {
      const review = JSON.parse(fs.readFileSync(reviewFile, "utf8"));
      savedOverview = review.assessments.find((assessment: Record<string, any>) => assessment.pass === "overview");
      if (savedOverview?.provider_response_file && fs.existsSync(savedOverview.provider_response_file)) break;
      await new Promise<void>((resolve) => setTimeout(resolve, 5));
    }
    assert.ok(savedOverview?.provider_response_file, "overview evidence should be saved while the sibling is pending");
    studio.cancel();
    await studio.pending;
    assert.deepEqual(initialRequests.sort(), ["detail", "overview"]);
    assert.equal(fixture.store.find("jobs", jobId).automatic_correction?.stop_reason, "cancelled");

    fixture.store.close();
    originalClosed = true;
    reopened = new LibraryStore(fixture.root, resources, codec);
    const retryRequests: string[] = [];
    const retryProvider: Provider = { async request(input, options) {
      if (options.image) throw Error("Restart must only retry the missing text check.");
      const pass = JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
      retryRequests.push(pass);
      return result({ text: correctionAnswer(mark.id, pass) });
    } };
    const restored = new Studio(reopened, retryProvider, () => {}, () => {});
    restored.checkCorrections(jobId);
    await restored.pending;
    assert.deepEqual(retryRequests, ["detail"]);
    assert.equal(reopened.find("jobs", jobId).correction_review?.status, "passed");
    assert.equal(reopened.find("jobs", jobId).correction_review_runs?.length, 1);
  } finally {
    reopened?.close();
    if (!originalClosed) fixture.close();
    else fs.rmSync(fixture.root, { recursive: true, force: true });
  }
});

test("automatic redraws inherit the parallel check policy", async () => {
  const fixture = setup();
  try {
    const s = scene(fixture.store), parent = imported(fixture.store, s.id);
    const mark = highlight(fixture.store, s.id, parent.id, "Remove the extra doorway.");
    let images = 0, startFollowup!: () => void;
    const followupStarted = new Promise<void>((resolve) => { startFollowup = resolve; });
    const provider: Provider = { async request(input, options) {
      if (options.image) {
        images++;
        if (images === 1) return result({ image: png });
        startFollowup();
        return new Promise<ProviderResult>((_resolve, reject) => {
          options.signal.addEventListener("abort", () => reject(Error("Cancel mock follow-up")), { once: true });
        });
      }
      const pass = JSON.stringify(input).includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
      return result({ text: correctionAnswer(mark.id, pass, "unmet") });
    } };
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const rootId = studio.generate({ sceneId: s.id, parentId: parent.id, targets: DEFAULT_WEIGHTS,
      note: "", annotationIds: [], correctionCheckPolicy: "parallel" });
    await followupStarted;
    const root = fixture.store.find("jobs", rootId);
    const child = fixture.store.find("jobs", root.automatic_correction!.next_job_id!);
    assert.deepEqual(root.correction_check_policy, { version: 1, mode: "parallel" });
    assert.deepEqual(child.correction_check_policy, { version: 1, mode: "parallel" });
    assert.match(child.prompt_structure?.checks?.developer_policy || "", /evidence: one sentence per item/);
    studio.cancel();
    await studio.pending;
  } finally { fixture.close(); }
});
