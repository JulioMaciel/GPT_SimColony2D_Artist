import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, pngHeader, hash } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { parseCorrectionReview } from "../src/main/corrections";
import { CONTROL_BASELINE_ROLE, CONTROL_BASELINE_CONTRACT } from "../src/main/control-outcomes";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import { correctionScope, inheritedWallMode, restoredControlSelection } from "../src/shared/refinement";
import { wallTargetSpec } from "../src/shared/wall-target";
import type { Annotation, AnnotationSnapshot, ControlRequest, CorrectionReview, Job, Revision } from "../src/shared/types";
import type { Provider, ProviderResult } from "../src/main/provider";

function image(label = "parent") {
  const bytes = Buffer.alloc(24);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.writeUInt32BE(1536, 16); bytes.writeUInt32BE(1024, 20);
  return Buffer.concat([bytes, Buffer.from(label)]);
}
const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "haunted-workflow-test-"));
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  const scene = store.createScene({ title: "Haunted Moor", brief: "A roofless moorland shelter.", tags: [], aspect: "1536x1024" });
  const parent = store.importResult(store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", "first image", []).id, image());
  return { root, store, scene, parent, close() {
    store.close(); assert.equal(path.dirname(root), os.tmpdir()); assert.ok(path.basename(root).startsWith("haunted-workflow-test-"));
    fs.rmSync(root, { recursive: true, force: true });
  } };
}
const offline: Provider = { async request() { throw Error("Unexpected provider call"); } };
const reply = (text = "", png?: Buffer): ProviderResult => ({ text, image: png, responseId: "mock", usage: {}, imageUsage: {}, revisedPrompt: "" });
const entry = (id: string, status: "satisfied" | "unmet" = "unmet") => ({ annotation_id: id, status,
  evidence: "The requested feature is compared in the result.", repair_instruction: status === "unmet" ? "Finish the requested change." : "",
  remaining_regions: status === "unmet" ? [{ x: .2, y: .1, width: .2, height: .3 }] : [],
  progress: { version: 1, outcome: "unchanged", evidence: "The requested feature is unchanged between Parent and Generated." } });
function wall(f: ReturnType<typeof setup>, parent = f.parent) {
  const annotation = f.store.createAnnotation(f.scene.id, parent.id,
    [{ x: .2, y: .1 }, { x: .4, y: .1 }, { x: .4, y: .4 }, { x: .2, y: .4 }],
    "Make the top of the vertical oriented walls thinner, resulting in making their left and right faces visible", image(), DEFAULT_WEIGHTS);
  f.store.commit(() => { annotation.status = "ready"; annotation.instruction = annotation.comment; });
  return annotation;
}

test("Haunted Moor tuple rectangles recover without accepting malformed coordinates", () => {
  const mark = { id: "wall", revision_id: "v1", comment: "Fix wall", instruction: "", turns: [], status: "ready" } as AnnotationSnapshot;
  const response = { corrections: [{ ...entry(mark.id), remaining_regions: [[.18, .08, .24, .34]] }] };
  const parsed = parseCorrectionReview(JSON.stringify(response), [mark], [], { requireProgress: true });
  assert.equal(parsed.status, "needs_changes");
  assert.deepEqual(parsed.corrections[0].remaining_regions, [{ x: .18, y: .08, width: .24, height: .34 }]);
  for (const rect of [[.9, .1, .2, .3], [.2, .1, -.1, .3], [.2, .1, .2], [.2, .1, .2, .3, .4], [".2", .1, .2, .3]])
    assert.throws(() => parseCorrectionReview(JSON.stringify({ corrections: [{ ...entry(mark.id), remaining_regions: [rect] }] }), [mark]), /invalid remaining/);
});

test("material preservation prose cannot register a control as a wall geometry target", () => {
  const request = { id: "control-rock_facets", control_key: "rock_facets", revision_id: "v1", from_value: -5, to_value: -10, turns: [], status: "ready",
    comment: "Use fewer, larger rock planes. Preserve masonry joints and wall faces.", instruction: "" } as ControlRequest;
  assert.equal(wallTargetSpec(request), undefined);
  assert.equal(wallTargetSpec({ ...request, id: "control-shape_abstraction", control_key: "shape_abstraction" }), undefined);
  assert.deepEqual(wallTargetSpec({ ...request, id: "human", control_key: undefined,
    comment: "Show both side faces on the natural rock walls in all orientations." })?.axes, ["ns", "ew"]);
});

test("wall mode drafts survive reopening, follow only their branch, and support an explicit reset", () => {
  const f = setup(); let reopened: LibraryStore | undefined;
  try {
    const mark = wall(f);
    f.store.saveDraft(f.scene.id, f.parent.id, DEFAULT_WEIGHTS, "", [], mark.id, {}, false, "broad-faces", correctionScope([mark], mark.id));
    f.store.close(); reopened = new LibraryStore(f.root, path.resolve("resources"), codec);
    assert.equal(reopened.data.refinement_drafts[0].wall_mode, "broad-faces");
    const studio = new Studio(reopened, offline, () => {}, () => {});
    const first = studio.prepare({ sceneId: f.scene.id, parentId: f.parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [], wallMode: "broad-faces" });
    const v2 = reopened.importResult(first.id, image("v2"));
    const legacy = reopened.prepare(f.scene.id, v2.id, DEFAULT_WEIGHTS, "", "legacy omitted mode", []);
    const v3 = reopened.importResult(legacy.id, image("v3"));
    const next = studio.prepare({ sceneId: f.scene.id, parentId: v3.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.equal(next.wall_convention?.mode, "broad-faces");
    assert.match(next.prompt, /two-face convention/);
    const reset = studio.prepare({ sceneId: f.scene.id, parentId: v3.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [], wallMode: "" });
    assert.equal(reset.wall_convention, undefined);
    assert.equal(inheritedWallMode(reset, reopened.data.jobs), "");
    const branch = studio.prepare({ sceneId: f.scene.id, parentId: f.parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    assert.equal(branch.wall_convention, undefined);
  } finally { reopened?.close(); f.close(); }
});

test("include-all restoration belongs to the saved correction scope", () => {
  const mark = { id: "wall", comment: "Fix vertical walls", instruction: "", turns: [], status: "ready" } as unknown as Annotation;
  const scope = correctionScope([mark]);
  const draft = { include_style_changes: true, control_choices: { texture: "submit" }, control_scope: scope } as any;
  const job = { include_style_changes: true, control_intent: { include_all: true } } as Job;
  assert.equal(restoredControlSelection(draft, job, scope).includeAll, true);
  assert.equal(restoredControlSelection(draft, job, correctionScope([mark], mark.id)).includeAll, false,
    "focusing even the only highlight clears the previous include-all choice");
  assert.equal(restoredControlSelection({ ...draft, control_scope: undefined }, job, scope).includeAll, false);
  assert.deepEqual(restoredControlSelection(draft, job, correctionScope([{ ...mark, comment: "Keep horizontal walls unchanged" }])).choices, {});
  assert.deepEqual(restoredControlSelection(undefined, { deferred_controls: [{ control_key: "texture" }] } as Job, "[]").choices, { texture: "defer" });
});

test("a wall-only repair defers all style requests, retains broad faces and uses a targeted mask", () => {
  const f = setup();
  try {
    const studio = new Studio(f.store, offline, () => {}, () => {});
    const first = studio.prepare({ sceneId: f.scene.id, parentId: f.parent.id,
      targets: { ...DEFAULT_WEIGHTS, texture: 0, wall_faces: 25, wall_height: 15, rock_facets: -10 },
      note: "", annotationIds: [], wallMode: "broad-faces" });
    const v2 = f.store.importResult(first.id, image("v2"));
    const mark = wall(f, v2);
    const preceding = studio.prepare({ sceneId: f.scene.id, parentId: v2.id, targets: first.targets,
      note: "", annotationIds: [], includeStyleChanges: true });
    const v3 = f.store.importResult(preceding.id, image("v3"));
    f.store.commit(() => { preceding.correction_review = { id: "review", created_at: "now", status: "needs_changes",
      corrections: [entry(mark.id)] as CorrectionReview["corrections"] };
      preceding.automatic_correction = { root_job_id: preceding.id, attempt: 0, limit: 3, stop_reason: "review_required" }; });
    const repair = studio.prepare({ sceneId: f.scene.id, parentId: v3.id, targets: first.targets,
      note: "", annotationIds: [], focusAnnotationId: mark.id, correctionOnly: true, includeStyleChanges: true });
    assert.equal(repair.generation_strategy, "masked_edit");
    assert.equal(repair.control_requests, undefined);
    assert.equal(repair.deferred_controls?.length, 4);
    assert.equal(repair.control_intent?.include_all, false);
    assert.equal(repair.wall_convention?.mode, "broad-faces");
    assert.deepEqual(repair.references.filter((ref) => ref.role === "Wall construction target").flatMap((ref) => ref.target_annotation_ids), [mark.id]);
    assert.doesNotMatch(repair.prompt_structure!.checks!.overview_content, /"annotation_id":"control-/);
    assert.equal((studio as any).nextAutomaticCorrection({ ...repair, result_revision_id: v3.id,
      correction_review: preceding.correction_review }, new AbortController().signal), undefined);
    assert.equal(repair.correction_only, true);
    assert.equal(preceding.generation_strategy, "edit");
  } finally { f.close(); }
});

test("carried controls supply the original image to generation and both reviews", async () => {
  const f = setup(); let reviewCalls = 0;
  try {
    const firstStudio = new Studio(f.store, offline, () => {}, () => {});
    const targets = { ...DEFAULT_WEIGHTS, texture: 0 };
    const first = firstStudio.prepare({ sceneId: f.scene.id, parentId: f.parent.id, targets, note: "", annotationIds: [] });
    const v2 = f.store.importResult(first.id, image("already simplified"));
    const provider: Provider = { async request(input, options) {
      const serialized = JSON.stringify(input);
      assert.ok(serialized.includes(image().toString("base64")), "V1 is included as original evidence");
      assert.ok(serialized.includes(image("already simplified").toString("base64")), "V2 stays the current Parent");
      assert.ok(serialized.includes(CONTROL_BASELINE_CONTRACT));
      if (options.image) return reply("", image("v3"));
      reviewCalls++;
      return reply(JSON.stringify({ corrections: [entry("control-texture", "satisfied")] }));
    } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const id = studio.generate({ sceneId: f.scene.id, parentId: v2.id, targets, note: "", annotationIds: [], correctionCheckPolicy: "parallel" });
    await studio.pending;
    const job = f.store.find("jobs", id);
    assert.equal(job.correction_review?.status, "passed");
    assert.equal(reviewCalls, 2);
    const baseline = job.references.find((ref) => ref.role === CONTROL_BASELINE_ROLE)!;
    assert.equal(baseline.source_revision_id, f.parent.id);
    assert.equal(hash(fs.readFileSync(baseline.image_path)), f.parent.sha256);
    assert.notEqual(baseline.image_path, f.parent.image_path, "the original comparison image is frozen with the request");
  } finally { f.close(); }
});

test("missing original evidence cannot certify a carried control or trigger another automatic image", async () => {
  const f = setup(); let images = 0;
  try {
    const targets = { ...DEFAULT_WEIGHTS, texture: 0 };
    const prior = f.store.prepare(f.scene.id, f.parent.id, targets, "", "old request", []);
    prior.control_requests = [{ id: "control-texture", control_key: "texture", revision_id: "missing-original",
      from_value: DEFAULT_WEIGHTS.texture, to_value: 0, comment: "Use fewer marks.", instruction: "Use fewer marks.", turns: [], status: "ready" }];
    const v2 = f.store.importResult(prior.id, image("v2"));
    const studio = new Studio(f.store, { async request(_input, options) {
      if (options.image) { images++; return reply("", image("v3")); }
      return reply(JSON.stringify({ corrections: [entry("control-texture", "satisfied")] }));
    } }, () => {}, () => {});
    const id = studio.generate({ sceneId: f.scene.id, parentId: v2.id, targets, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", id);
    assert.equal(job.correction_review?.status, "uncertain");
    assert.match(job.correction_review!.corrections[0].evidence, /original control baseline is unavailable/);
    assert.equal(images, 1);
    assert.equal(job.automatic_correction?.stop_reason, "review_required");
  } finally { f.close(); }
});

test("saved malformed review recovery makes no provider call and preserves the failed run", () => {
  const f = setup();
  try {
    const studio = new Studio(f.store, offline, () => {}, () => {});
    const mark = wall(f);
    const job = studio.prepare({ sceneId: f.scene.id, parentId: f.parent.id, targets: DEFAULT_WEIGHTS, note: "", annotationIds: [] });
    f.store.importResult(job.id, image("v2"));
    const correction = { ...entry(mark.id), remaining_regions: [[.2, .1, .2, .3]],
      features: ["left_lateral_face", "right_lateral_face", "narrow_top_cap"].map((name) => ({ name, status: "unmet", evidence: "The face is still missing." })) };
    const previous = { id: "failed-review", created_at: "now", status: "uncertain", corrections: [],
      error: "The correction check returned invalid remaining-defect locations.",
      assessments: ["overview", "detail"].map((pass) => ({ pass, status: "failed", prompt: "historical review", corrections: [],
        response_text: JSON.stringify({ corrections: [correction] }), error: "The correction check returned invalid remaining-defect locations." })) } as CorrectionReview;
    f.store.commit(() => { job.correction_review = previous; job.correction_review_runs = [previous]; });
    const frozen = structuredClone(previous);
    studio.recoverCorrectionReview(job.id);
    assert.equal(job.correction_review?.status, "needs_changes");
    assert.notEqual(job.correction_review?.id, previous.id);
    assert.deepEqual(previous, frozen);
    assert.equal(job.correction_review_runs?.length, 2);
    for (const region of job.correction_review!.corrections[0].remaining_regions!)
      assert.deepEqual(region, { x: .2, y: .1, width: .2, height: .3 });
  } finally { f.close(); }
});

test("rechecking a historical rock control drops its erroneous masonry checklist without changing its frozen request", async () => {
  const f = setup(); let checks = 0;
  try {
    const prepare = new Studio(f.store, offline, () => {}, () => {});
    const job = prepare.prepare({ sceneId: f.scene.id, parentId: f.parent.id,
      targets: { ...DEFAULT_WEIGHTS, rock_facets: -10 }, note: "", annotationIds: [] });
    f.store.importResult(job.id, image("v2"));
    const frozen = fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8");
    f.store.commit(() => { job.references.push({ id: "old-misclassified-rock", created_at: "now", scene_id: f.scene.id,
      role: "Wall construction target", title: "Incorrect historical rock target", image_path: f.parent.image_path,
      target_annotation_ids: ["control-rock_facets"], wall_targets: [{ annotation_id: "control-rock_facets", axes: ["ns", "ew"],
        required_features: ["left_lateral_face", "right_lateral_face", "narrow_top_cap"] }] }); });
    const studio = new Studio(f.store, { async request(input, options) {
      assert.equal(options.image, undefined);
      checks++;
      const content = JSON.stringify(input);
      assert.doesNotMatch(content, /VISUAL TARGET CHECKLIST|Incorrect historical rock target/);
      return reply(JSON.stringify({ corrections: [entry("control-rock_facets", "satisfied")] }));
    } }, () => {}, () => {});
    studio.checkCorrections(job.id); await studio.pending;
    assert.equal(checks, 2);
    assert.equal(job.correction_review?.status, "passed");
    assert.ok(job.correction_review?.assessments?.every(assessment => assessment.review_rules_version === 2));
    assert.equal(fs.readFileSync(path.join(f.root, "jobs", job.id, "request.json"), "utf8"), frozen);
  } finally { f.close(); }
});
