import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { LibraryStore, hash, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { reconcileCorrections } from "../src/main/corrections";
import type { Provider } from "../src/main/provider";
import { automaticRepairNeedsReview, correctionResultsForJob, reviewRequests } from "../src/shared/corrections";
import type { AnnotationSnapshot, CorrectionAssessment, Job } from "../src/shared/types";
import { hasOpposingWallControlChanges } from "../src/shared/wall-target";

const BASELINE = {
  noteCount: 3,
  selectedControlCount: 18,
  appliedControlCount: 2,
  deferredControlCount: 16,
  checklistItems: 5,
  appliedControlKeys: ["wall_height", "wall_faces"],
  referenceImages: 5, // New scene requests exclude the creature master sheet.
  archivedReferenceImages: 8,
  reviewAssessments: 2,
  reviewDisagreements: 9,
  width: 1536,
  height: 1024,
  wallRuleCount: 6,
  completedNoChange: "completed_no_change",
  wallRules: [
    "Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear.",
    "Show restrained left and right lateral faces on north–south wall runs.",
    "Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells.",
    "Keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground.",
    "For walls, retain a narrow cap and show two readable masonry faces, including at gameplay size.",
    "Keep wall tops thin and show clear side faces from top to ground on vertical wall runs.",
  ],
  outputCheck: "Before finishing the single requested PNG, check the camera, cardinal prop orientation, shared grid anchors including perimeter objects, wall faces, quiet natural terrain, crisp texture simplification and readability at reduced gameplay scale.",
} as const;

const FIXTURE_ROOT = path.resolve("tests/fixtures/cathedral-30");
const RESOURCES = path.resolve("resources");
const PLACEHOLDER_PATH = path.join(FIXTURE_ROOT, "placeholder-1536x1024.png");

type TargetsFixture = {
  v1: Record<string, number>;
  v2: Record<string, number>;
  annotation_ids: string[];
  note: string;
  stop_reason: string;
};
type AnnotationFixture = {
  id: string;
  label: string;
  region_label: string;
  comment: string;
  instruction: string;
  turns: { role: string; text: string }[];
  points: { x: number; y: number }[];
  status: string;
  global_guide_learning_status: string;
  global_rule_review_decision: string;
};
type LearningFixture = {
  guide: { wall_rules: string[]; output_check: string };
  annotation_outcomes: { id: string; global_guide_learning_status: string; global_rule_review_decision: string }[];
};
type ReviewFixture = {
  status: string;
  assessments: { pass: string; status: string; corrections: { annotation_id: string; status: string }[] }[];
  disagreements: string[];
  automatic_correction: { stop_reason: string };
};

function readFixture<T>(filename: string): T {
  return JSON.parse(fs.readFileSync(path.join(FIXTURE_ROOT, filename), "utf8")) as T;
}

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cathedral-30-library-"));
  const resources = fs.mkdtempSync(path.join(os.tmpdir(), "cathedral-30-resources-"));
  const references = path.join(resources, "references");
  fs.mkdirSync(references, { recursive: true });
  const guide = readFixture<LearningFixture>("learning.json");
  fs.writeFileSync(path.join(resources, "ART_DIRECTION.md"), [
    "# Materials",
    ...guide.guide.wall_rules.map((rule) => `- ${rule}`),
    "",
    "# Output check",
    `- ${guide.guide.output_check}`,
    "",
  ].join("\n"));
  const image = fs.readFileSync(PLACEHOLDER_PATH);
  for (const filename of ["character-style-sheet.png", "cardinal-wall-faces.png", "north-south-wall-faces.png"])
    fs.writeFileSync(path.join(references, filename), image);

  const codec: ImageCodec = {
    inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
    crop: (bytes, rect) => {
      const crop = Buffer.from(image);
      crop.writeUInt32BE(rect.width, 16); crop.writeUInt32BE(rect.height, 20);
      return Buffer.concat([crop, Buffer.from(hash(bytes) + JSON.stringify(rect))]);
    },
  };
  let store = new LibraryStore(root, resources, codec);
  return {
    root,
    get store() { return store; },
    reopen() {
      store.close();
      store = new LibraryStore(root, resources, codec);
      return store;
    },
    close() {
      store.close();
      fs.rmSync(root, { recursive: true, force: true });
      fs.rmSync(resources, { recursive: true, force: true });
    },
  };
}

function seedV2(fixture: ReturnType<typeof setup>) {
  const { store } = fixture;
  const sceneData = readFixture<Record<string, any>>("scene.json");
  const parentData = readFixture<Record<string, any>>("parent-revision.json");
  const targets = readFixture<TargetsFixture>("targets.json");
  const annotationsData = readFixture<{ annotations: AnnotationFixture[] }>("annotations.json");
  const image = fs.readFileSync(PLACEHOLDER_PATH);

  const scene = store.createScene({
    title: sceneData.title,
    brief: sceneData.brief,
    tags: sceneData.tags,
    aspect: sceneData.aspect,
  });
  store.commit(() => Object.assign(scene, sceneData));

  const parentJob = store.prepare(scene.id, "", targets.v1, "", "Offline V1 parent fixture", []);
  store.commit(() => { parentJob.id = parentData.job_id; });
  const parent = store.importResult(parentJob.id, image);
  store.commit(() => {
    Object.assign(parent, {
      id: parentData.id,
      created_at: parentData.created_at,
      scene_id: scene.id,
      parent_id: parentData.parent_id,
      job_id: parentJob.id,
      status: parentData.status,
      sha256: parentData.sha256,
      width: parentData.width,
      height: parentData.height,
      targets: targets.v1,
    });
    parentJob.result_revision_id = parent.id;
  });

  for (const annotationData of annotationsData.annotations) {
    const annotation = store.createAnnotation(scene.id, parent.id, annotationData.points,
      annotationData.comment, image, targets.v2);
    store.commit(() => Object.assign(annotation, {
      id: annotationData.id,
      label: annotationData.label,
      region_label: annotationData.label,
      status: annotationData.status,
      instruction: annotationData.instruction,
      turns: structuredClone(annotationData.turns),
      global_guide_learning_status: annotationData.global_guide_learning_status,
      global_rule_review_decision: annotationData.global_rule_review_decision,
    }));
  }
  return { scene, parent, targets, annotations: annotationsData.annotations };
}

test("Cathedral 30 V2 refinement freezes five corrections and sends five scene reference images", async () => {
  const fixture = setup();
  try {
    const { scene, parent, targets } = seedV2(fixture);
    let submittedImages = 0;
    const provider: Provider = { async request(input, options) {
      assert.equal(options.image, true);
      submittedImages = (input as { content: { type: string }[] }[]).flatMap((message) => message.content)
        .filter((item) => item.type === "input_image").length;
      throw new Error("Offline stop after inspecting the request.");
    } };
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const job = studio.prepare({
      sceneId: scene.id,
      parentId: parent.id,
      targets: targets.v2,
      note: targets.note,
      annotationIds: targets.annotation_ids,
      imageTreatmentExperiment: "clean-crop-bounds/v2",
    });
    const controls = readFixture<{ control_key: string; from_value: number; to_value: number }[]>("control-requests.json");
    const notes = job.annotation_snapshots || [];
    const applied = job.control_requests || [];
    const deferred = job.deferred_controls || [];
    assert.equal(notes.length, BASELINE.noteCount);
    assert.equal(controls.length, BASELINE.selectedControlCount);
    assert.equal(applied.length, BASELINE.appliedControlCount);
    assert.equal(deferred.length, BASELINE.deferredControlCount);
    assert.equal(notes.length + applied.length, BASELINE.checklistItems);
    assert.equal(job.references.filter((reference) => reference.generation_use !== false).length, BASELINE.referenceImages);
    assert.equal(job.references.length, BASELINE.archivedReferenceImages);
    assert.deepEqual(applied.map(({ control_key }) => control_key), BASELINE.appliedControlKeys);
    assert.deepEqual(applied.map(({ control_key, from_value, to_value }) => ({ control_key, from_value, to_value })),
      controls.filter((control) => BASELINE.appliedControlKeys.includes(control.control_key as typeof BASELINE.appliedControlKeys[number])));
    assert.deepEqual(deferred.map(({ control_key, from_value, to_value }) => ({ control_key, from_value, to_value })),
      controls.filter((control) => !BASELINE.appliedControlKeys.includes(control.control_key as typeof BASELINE.appliedControlKeys[number])));
    assert.equal(reviewRequests(job).length, BASELINE.checklistItems);
    assert.ok(deferred.every(({ control_key }) => !reviewRequests(job).some((item) => item.id === `control-${control_key}`)));
    const deferredLabels = new Map([
      ["saturation", "Palette saturation"], ["texture", "Surface texture"], ["warmth", "Palette warmth"],
      ["water_detail", "Water detail"], ["lighting_directionality", "Lighting directionality"],
    ]);
    for (const { control_key } of deferred) {
      assert.doesNotMatch(job.prompt, new RegExp(`\\n- ${deferredLabels.get(control_key) || control_key}:`));
      assert.doesNotMatch(job.prompt_structure!.checks!.overview_content, new RegExp(`control-${control_key}`));
    }
    assert.match(job.prompt, /Wall apparent height/);
    assert.match(job.prompt, /Wall side-face exposure/);
    for (const { control_key } of deferred) assert.equal(job.targets[control_key], targets.v1[control_key]);
    assert.equal(job.targets.wall_height, targets.v2.wall_height);
    assert.equal(job.targets.wall_faces, targets.v2.wall_faces);
    assert.equal(hasOpposingWallControlChanges(applied), true);
    assert.equal(hasOpposingWallControlChanges(applied.map((control) => control.control_key === "wall_height"
      ? { ...control, to_value: control.from_value } : control)), false);
    const frozen = JSON.parse(fs.readFileSync(path.join(fixture.root, "jobs", job.id, "request.json"), "utf8"));
    assert.deepEqual(frozen.deferred_controls, deferred);
    assert.deepEqual(frozen.targets, job.targets);
    assert.equal(frozen.include_style_changes, undefined);
    assert.deepEqual(job.annotation_ids, targets.annotation_ids);
    for (const reference of job.references) {
      const bytes = fixture.store.image(reference.image_path);
      const dimensions = pngHeader(bytes);
      assert.equal(hash(bytes), reference.sha256);
      const rect = reference.crop_rect as { width: number; height: number } | undefined;
      assert.equal(dimensions.width, rect?.width ?? BASELINE.width);
      assert.equal(dimensions.height, rect?.height ?? BASELINE.height);
    }
    studio.runJob(job.id); await studio.pending;
    assert.equal(submittedImages, BASELINE.referenceImages);
  } finally {
    fixture.close();
  }
});

test("Cathedral 30 V2 replay checks five submitted items in parallel and retries its frozen checks byte-identically", async () => {
  const fixture = setup();
  try {
    const { scene, parent, targets } = seedV2(fixture);
    const image = fs.readFileSync(PLACEHOLDER_PATH);
    let submittedImages = 0;
    const firstChecks: unknown[][] = [];
    const provider: Provider = { async request(input, options) {
      if (options.image) {
        submittedImages = (input as { content: { type: string }[] }[]).flatMap((message) => message.content)
          .filter((item) => item.type === "input_image").length;
        return { responseId: "fixture-image", image, text: "", usage: {}, imageUsage: {}, revisedPrompt: "" };
      }
      const messages = input as { content?: { type?: string; text?: string }[] }[];
      const requestText = messages.flatMap((message) => message.content || [])
        .filter((item) => item.type === "input_text" && typeof item.text === "string")
        .map((item) => item.text!).join("\n");
      firstChecks.push(JSON.parse(JSON.stringify(input)) as unknown[]);
      const pass = requestText.includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
      const correctionsStart = requestText.indexOf("FROZEN USER CORRECTIONS\n");
      assert.notEqual(correctionsStart, -1);
      const requests = requestText.slice(correctionsStart + "FROZEN USER CORRECTIONS\n".length)
        .split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line) as { annotation_id: string });
      assert.equal(requests.length, BASELINE.checklistItems);
      for (const { control_key } of job.deferred_controls || [])
        assert.equal(requestText.includes(`control-${control_key}`), false, `deferred control ${control_key} reached a check`);
      const featureLine = requestText.split("REQUIRED VISUAL FEATURES\n")[1]?.split("\n")[0] || "[]";
      const featureTargets = JSON.parse(featureLine) as { annotation_id: string; required_features: string[] }[];
      const text = JSON.stringify({ corrections: requests.map(({ annotation_id }) => {
        const target = featureTargets.find((item) => item.annotation_id === annotation_id);
        return {
          annotation_id, status: "satisfied", evidence: `${pass} confirms the requested outcome in the clean result.`,
          repair_instruction: "", remaining_regions: [],
          visible_change: "unchanged", progress: { version: 1, outcome: "unchanged", evidence: "The requested feature is unchanged between the identical fixture images." },
          ...(target ? { features: target.required_features.map((name) => ({ name, status: "satisfied", evidence: "This requested plane is visible." })) } : {}),
        };
      }) });
      return { responseId: `fixture-${pass}`, text, usage: {}, imageUsage: {}, revisedPrompt: "" };
    } };
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const job = studio.prepare({
      sceneId: scene.id,
      parentId: parent.id,
      targets: targets.v2,
      note: targets.note,
      annotationIds: targets.annotation_ids,
      correctionCheckPolicy: "parallel",
      imageTreatmentExperiment: "clean-crop-bounds/v2",
    });
    const deferredIds = (job.deferred_controls || []).map(({ control_key }) => `control-${control_key}`);
    for (const deferredId of deferredIds) assert.equal(job.prompt.includes(deferredId), false);
    assert.equal(reviewRequests(job).length, BASELINE.checklistItems);
    assert.equal(job.references.filter((reference) => reference.generation_use !== false).length, BASELINE.referenceImages);
    assert.deepEqual(job.correction_check_policy, { version: 1, mode: "parallel" });
    assert.match(job.prompt_structure!.checks!.developer_policy, /evidence: one sentence per item; repair direction only for unmet items\./);
    studio.runJob(job.id);
    await studio.pending;
    assert.equal(submittedImages, BASELINE.referenceImages);
    assert.equal(firstChecks.length, 2);
    assert.deepEqual(fixture.store.find("jobs", job.id).correction_review?.assessments?.map((assessment) => assessment.pass), ["overview", "detail"]);
    assert.equal(fixture.store.find("jobs", job.id).correction_review?.status, "passed",
      fixture.store.find("jobs", job.id).correction_review?.error);

    const store = fixture.reopen();
    const retriedInputs: unknown[][] = [];
    const retryProvider: Provider = { async request(input, options) {
      assert.equal(options.image, undefined);
      retriedInputs.push(JSON.parse(JSON.stringify(input)) as unknown[]);
      const messages = input as { content?: { type?: string; text?: string }[] }[];
      const requestText = messages.flatMap((message) => message.content || [])
        .filter((item) => item.type === "input_text" && typeof item.text === "string")
        .map((item) => item.text!).join("\n");
      const pass = requestText.includes("INDEPENDENT DETAIL CHECK") ? "detail" : "overview";
      const correctionsStart = requestText.indexOf("FROZEN USER CORRECTIONS\n");
      const requests = requestText.slice(correctionsStart + "FROZEN USER CORRECTIONS\n".length)
        .split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line) as { annotation_id: string });
      const featureLine = requestText.split("REQUIRED VISUAL FEATURES\n")[1]?.split("\n")[0] || "[]";
      const featureTargets = JSON.parse(featureLine) as { annotation_id: string; required_features: string[] }[];
      const text = JSON.stringify({ corrections: requests.map(({ annotation_id }) => {
        const target = featureTargets.find((item) => item.annotation_id === annotation_id);
        return {
          annotation_id, status: "satisfied", evidence: `${pass} confirms the requested outcome in the clean result.`,
          repair_instruction: "", remaining_regions: [],
          visible_change: "unchanged", progress: { version: 1, outcome: "unchanged", evidence: "The requested feature is unchanged between the identical fixture images." },
          ...(target ? { features: target.required_features.map((name) => ({ name, status: "satisfied", evidence: "This requested plane is visible." })) } : {}),
        };
      }) });
      return { responseId: `retry-${pass}`, text, usage: {}, imageUsage: {}, revisedPrompt: "" };
    } };
    const restored = new Studio(store, retryProvider, () => {}, () => {});
    restored.checkCorrections(job.id);
    await restored.pending;
    assert.deepEqual(retriedInputs, firstChecks);
    assert.equal(store.find("jobs", job.id).correction_review_runs?.length, 2);
    assert.equal(submittedImages, BASELINE.referenceImages);
  } finally {
    fixture.close();
  }
});

test("style changes can be explicitly combined with notes, while note-only requests keep their frozen prompt", () => {
  const fixture = setup();
  try {
    const { scene, parent, targets } = seedV2(fixture);
    const provider: Provider = { async request() { throw new Error("Preparation must not call a provider."); } };
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const notesOnly = studio.prepare({ sceneId: scene.id, parentId: parent.id, targets: targets.v1,
      note: targets.note, annotationIds: targets.annotation_ids });
    const notesWithStyleChanges = studio.prepare({ sceneId: scene.id, parentId: parent.id, targets: targets.v1,
      note: targets.note, annotationIds: targets.annotation_ids, includeStyleChanges: true });
    assert.equal(notesOnly.deferred_controls, undefined);
    assert.deepEqual(notesOnly.prompt_structure, notesWithStyleChanges.prompt_structure);

    const combined = studio.prepare({ sceneId: scene.id, parentId: parent.id, targets: targets.v2,
      note: targets.note, annotationIds: targets.annotation_ids, includeStyleChanges: true });
    assert.equal(combined.control_requests?.length, BASELINE.selectedControlCount);
    assert.equal(combined.deferred_controls, undefined);
    assert.equal(reviewRequests(combined).length, BASELINE.noteCount + BASELINE.selectedControlCount);
    assert.deepEqual(combined.targets, targets.v2);
    assert.equal(combined.include_style_changes, true);
  } finally {
    fixture.close();
  }
});

test("deferred sliders survive a library restart and become requests on the next no-notes branch", () => {
  const fixture = setup();
  try {
    const { scene, parent, targets } = seedV2(fixture);
    const provider: Provider = { async request() { throw new Error("Preparation must not call a provider."); } };
    const studio = new Studio(fixture.store, provider, () => {}, () => {});
    const split = studio.prepare({ sceneId: scene.id, parentId: parent.id, targets: targets.v2,
      note: targets.note, annotationIds: targets.annotation_ids });
    const image = fs.readFileSync(PLACEHOLDER_PATH);
    const result = fixture.store.importResult(split.id, image);
    fixture.store.commit(() => {
      split.correction_review = {
        status: "passed",
        corrections: (split.control_requests || []).map((control) => ({ annotation_id: control.id,
          status: "satisfied", evidence: "The applied wall setting is visible.", repair_instruction: "" })),
        disagreements: [],
      } as any;
      for (const annotation of fixture.store.data.annotations) annotation.excluded_from_refinement = true;
    });

    const store = fixture.reopen();
    const savedJob = store.find("jobs", split.id);
    const savedRevision = store.revision(result.id);
    assert.equal(savedJob.deferred_controls?.length, BASELINE.deferredControlCount);
    assert.deepEqual(savedRevision.targets, savedJob.targets);
    const nextTargets = { ...savedRevision.targets,
      ...Object.fromEntries((savedJob.deferred_controls || []).map((control) => [control.control_key, control.to_value])) };
    const next = new Studio(store, provider, () => {}, () => {}).prepare({ sceneId: scene.id,
      parentId: savedRevision.id, targets: nextTargets, note: "", annotationIds: [] });

    const expected = readFixture<{ control_key: string; from_value: number; to_value: number }[]>("control-requests.json")
      .filter((control) => !BASELINE.appliedControlKeys.includes(control.control_key as typeof BASELINE.appliedControlKeys[number]));
    assert.equal(next.annotation_snapshots?.length || 0, 0);
    assert.equal(next.control_requests?.length, BASELINE.deferredControlCount);
    assert.equal(next.deferred_controls, undefined);
    assert.deepEqual(next.control_requests?.map(({ control_key, from_value, to_value, revision_id }) =>
      ({ control_key, from_value, to_value, revision_id })), expected.map((control) => ({ ...control, revision_id: parent.id })));
    assert.deepEqual(next.targets, nextTargets);
  } finally {
    fixture.close();
  }
});

test("the reduced Cathedral 30 review preserves its disagreements and stop reason", () => {
  const review = readFixture<ReviewFixture>("correction-review.json");
  const targets = readFixture<TargetsFixture>("targets.json");
  assert.equal(review.status, "needs_changes");
  assert.equal(review.assessments.length, BASELINE.reviewAssessments);
  assert.equal(review.disagreements.length, BASELINE.reviewDisagreements);
  assert.equal(review.automatic_correction.stop_reason, targets.stop_reason);
  const region02 = "6e1d16fd42fc4cf4ba22f08aa262d8bf";
  const overview = review.assessments.find((assessment) => assessment.pass === "overview");
  const detail = review.assessments.find((assessment) => assessment.pass === "detail");
  assert.equal(overview?.corrections.find((correction) => correction.annotation_id === region02)?.status, "unmet");
  assert.equal(detail?.corrections.find((correction) => correction.annotation_id === region02)?.status, "satisfied");
});

test("the scoped Cathedral 30 job shows Region 02 disputed and Region 03 unmet", () => {
  const fixtureReview = readFixture<ReviewFixture>("correction-review.json");
  const annotationFixture = readFixture<{ annotations: AnnotationFixture[] }>("annotations.json");
  const controls = readFixture<{ control_key: string; from_value: number; to_value: number }[]>("control-requests.json");
  const snapshots = annotationFixture.annotations.map((annotation) => ({
    id: annotation.id, label: annotation.label, region_label: annotation.region_label,
    revision_id: "cathedral-v2-parent", comment: annotation.comment, instruction: annotation.instruction,
    turns: annotation.turns as AnnotationSnapshot["turns"], status: annotation.status as AnnotationSnapshot["status"],
  } satisfies AnnotationSnapshot));
  const assessments: CorrectionAssessment[] = fixtureReview.assessments.map((assessment) => ({
    pass: assessment.pass as CorrectionAssessment["pass"],
    status: assessment.status as CorrectionAssessment["status"], prompt: "saved Cathedral 30 check",
    corrections: assessment.corrections.map((correction) => ({
      annotation_id: correction.annotation_id, status: correction.status as CorrectionAssessment["corrections"][number]["status"],
      evidence: `${assessment.pass} fixture evidence for ${correction.annotation_id}`, repair_instruction: "",
    })),
  }));
  const applied = controls.filter((control) => BASELINE.appliedControlKeys.includes(control.control_key as typeof BASELINE.appliedControlKeys[number]));
  const deferred = controls.filter((control) => !BASELINE.appliedControlKeys.includes(control.control_key as typeof BASELINE.appliedControlKeys[number]));
  const merged = reconcileCorrections(assessments, snapshots);
  const job = {
    annotation_snapshots: snapshots,
    control_requests: applied.map((control) => ({
      id: `control-${control.control_key}`, label: control.control_key, region_label: control.control_key,
      revision_id: "cathedral-v2-parent", comment: control.control_key, instruction: "", turns: [], status: "ready",
      ...control,
    })),
    deferred_controls: deferred.map((control) => ({ ...control, revision_id: "cathedral-v2-parent" })),
    correction_review: { id: "saved-v2-review", created_at: "2026-10-22T20:29:22Z", ...merged,
      assessments, disagreements: fixtureReview.disagreements },
  } as unknown as Job;
  const visible = correctionResultsForJob(job);
  const region02 = "6e1d16fd42fc4cf4ba22f08aa262d8bf";
  const region03 = "e3e51dea410249a981272efe8500f0e0";
  assert.deepEqual(visible.disagreements, [region02]);
  assert.deepEqual(visible.corrections.map(({ annotation_id, status }) => [annotation_id, status]), [
    ["30af0c3da8444be18547094a9dc8c654", "satisfied"],
    [region02, "uncertain"],
    [region03, "unmet"],
  ]);
  assert.deepEqual(visible.corrections.filter((item) => item.status === "unmet").map((item) => item.annotation_id), [region03]);
  assert.equal(visible.disagreements.some((id) => id.startsWith("control-")), false);
  assert.equal(automaticRepairNeedsReview(job.correction_review!, new Set(reviewRequests(job).map((item) => item.id))), true);
});

test("the learning fixture captures the six wall rules and completed no-change annotations", () => {
  const learning = readFixture<LearningFixture>("learning.json");
  const annotations = readFixture<{ annotations: AnnotationFixture[] }>("annotations.json");
  assert.equal(learning.guide.wall_rules.length, BASELINE.wallRuleCount);
  assert.deepEqual(learning.guide.wall_rules, BASELINE.wallRules);
  assert.equal(learning.guide.output_check, BASELINE.outputCheck);
  assert.equal(learning.annotation_outcomes.length, BASELINE.noteCount);
  assert.deepEqual(
    learning.annotation_outcomes,
    annotations.annotations.map(({ id, global_guide_learning_status, global_rule_review_decision }) =>
      ({ id, global_guide_learning_status, global_rule_review_decision })),
  );
  assert.ok(learning.annotation_outcomes.every((outcome) => outcome.global_guide_learning_status === BASELINE.completedNoChange));
});
