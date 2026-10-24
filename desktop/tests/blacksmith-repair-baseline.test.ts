import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { DEFAULT_WEIGHTS } from "../src/shared/art";
import type { Provider, ProviderResult } from "../src/main/provider";

const fixture = JSON.parse(fs.readFileSync(path.resolve("tests/fixtures/blacksmith-torso-boundary/repair-case.json"), "utf8"));
const resources = path.resolve("resources");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");

function syntheticPng(width: number, height: number) {
  const bytes = Buffer.from(png);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

const imageCodec: ImageCodec = {
  inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
  crop: (_bytes, rect) => syntheticPng(rect.width, rect.height),
  resize: (_bytes, width, height) => syntheticPng(width, height),
};

test("blacksmith boundary case freezes the original request and linked V1-to-V5 evidence", () => {
  assert.equal(fixture.schema_version, 1);
  assert.equal(fixture.source.artwork_copied, false);
  assert.equal(fixture.creature, "Human blacksmith, female");
  assert.equal(fixture.original_comment, "make it less evident the separation between the torso and arm region");
  assert.match(fixture.interpreted_instruction, /back and profile views/);
  assert.match(fixture.interpreted_instruction, /without changing the garment construction, silhouette, or outer contours/);

  assert.deepEqual(fixture.versions.map((version: { label: string }) => version.label), ["V1", "V2", "V3", "V4", "V5"]);
  assert.equal(fixture.versions[0].revision_id, fixture.versions[1].parent_revision_id);
  for (let index = 2; index < fixture.versions.length; index++) {
    assert.equal(fixture.versions[index].parent_revision_id, fixture.versions[index - 1].revision_id);
  }
  for (const version of fixture.versions) {
    assert.match(version.revision_id, /^[a-f0-9]{32}$/);
    assert.match(version.saved_revision.sha256, /^[a-f0-9]{64}$/);
    assert.match(version.provider_png.sha256, /^[a-f0-9]{64}$/);
    assert.deepEqual([version.provider_png.width, version.provider_png.height], [1536, 1024]);
    assert.deepEqual([version.saved_revision.width, version.saved_revision.height], [768, 512]);
  }
});

test("historical reviews record four ineffective refinements, eight checks, and no comparison crops", () => {
  const refinements = fixture.versions.slice(1);
  assert.equal(refinements.length, fixture.recorded_totals.refinement_jobs);
  assert.equal(refinements.reduce((count: number, version: any) => count + version.review.assessments.length, 0), 8);
  assert.ok(refinements.every((version: any) => version.review.status === "needs_changes"));
  assert.ok(refinements.every((version: any) => version.review.correction_status === "unmet"));
  assert.ok(refinements.every((version: any) => version.review.crops === 0));
  assert.ok(refinements.every((version: any) =>
    version.review.assessments.map((assessment: any) => assessment.pass).join(",") === "overview,detail"));

  assert.deepEqual(refinements.map((version: any) => version.review.visible_change), ["changed", "changed", "changed", "unchanged"]);
  assert.deepEqual(refinements.map((version: any) => version.generation_strategy), ["edit", "redraw", "redraw", "redraw"]);
  assert.deepEqual(refinements.map((version: any) => version.automatic_attempt), [0, 1, 2, 3]);
  assert.deepEqual(refinements.map((version: any) => version.automatic_limit), [3, 3, 3, 3]);
  assert.equal(refinements.at(-1).automatic_stop_reason, "stalled");
  assert.equal(Date.parse(refinements.at(-1).imported_at) - Date.parse(refinements[0].created_at), 344_000);
});

test("selected style changes stayed pending while every refinement kept the parent targets", () => {
  const refinements = fixture.versions.slice(1);
  const selected = fixture.selected_control_changes.map((control: any) => ({
    control_key: control.control_key,
    from_value: control.from_value,
    to_value: control.selected_value,
  }));
  assert.equal(selected.length, 4);
  for (const version of refinements) {
    assert.deepEqual(version.deferred_controls, selected);
    assert.deepEqual(version.effective_controls, {
      texture: 15,
      ornament: 25,
      interior_lines: -5,
      accent_colors: 5,
    });
  }
  assert.equal(fixture.recorded_totals.mainline_generation_tokens,
    refinements.reduce((sum: number, version: any) => sum + version.generation_usage.mainline_total_tokens, 0));
  assert.equal(fixture.recorded_totals.image_model_tokens,
    refinements.reduce((sum: number, version: any) => sum + version.generation_usage.image_model_total_tokens, 0));
  assert.equal(fixture.recorded_totals.assessment_tokens,
    refinements.reduce((sum: number, version: any) => sum + version.review.assessments.reduce(
      (subtotal: number, assessment: any) => subtotal + assessment.total_tokens, 0), 0));
});

test("synthetic 2x creature output supplies normalized comparison crops offline", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "blacksmith-repair-baseline-"));
  const store = new LibraryStore(root, resources, imageCodec);
  try {
    const scene = store.createCreature({ kind: "pawn", species: "human", gender: "female", profession: "blacksmith" });
    const parentJob = store.prepare(scene.id, "", DEFAULT_WEIGHTS, "", "synthetic parent", []);
    const parent = store.importResult(parentJob.id, syntheticPng(768, 512));
    const annotation = store.createAnnotation(scene.id, parent.id,
      [{ x: .7, y: .4 }, { x: .8, y: .4 }, { x: .8, y: .7 }], fixture.original_comment,
      syntheticPng(768, 512), DEFAULT_WEIGHTS);
    store.commit(() => Object.assign(annotation, { status: "ready", instruction: fixture.interpreted_instruction }));

    const reviewRequests: unknown[][] = [];
    const provider: Provider = {
      async request(input, options): Promise<ProviderResult> {
        if (options.image) return { responseId: "synthetic-image", text: "", image: syntheticPng(1536, 1024),
          usage: { input_tokens: 1, output_tokens: 1 }, imageUsage: { input_tokens: 1, output_tokens: 1 }, revisedPrompt: "" };
        reviewRequests.push(input);
        return { responseId: `synthetic-review-${reviewRequests.length}`, text: JSON.stringify({ corrections: [{
          annotation_id: annotation.id,
          status: "satisfied",
          evidence: "Synthetic baseline only; no artwork was evaluated.",
          repair_instruction: "",
          visible_change: "changed",
          progress: { version: 1, outcome: "unchanged", evidence: "The synthetic correction has no evaluated visual improvement." },
        }] }), usage: { input_tokens: 1, output_tokens: 1 }, imageUsage: { input_tokens: 0, output_tokens: 0 }, revisedPrompt: "" };
      },
    };
    const studio = new Studio(store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: scene.id, parentId: parent.id, targets: DEFAULT_WEIGHTS, note: "",
      annotationIds: [], includeStyleChanges: true });
    await studio.pending;

    const job = store.find("jobs", jobId);
    assert.equal(job.correction_review?.status, "passed");
    assert.equal(job.correction_review?.crop_evidence?.status, "available");
    assert.deepEqual(job.correction_review?.crops?.map((crop) => crop.view), ["north", "east", "south"]);
    assert.equal(job.correction_review?.crop_evidence?.result.transform?.method, "resize");
    assert.equal(job.correction_review?.crop_evidence?.result.transform?.scale_x, .5);
    const detail = reviewRequests.find((request) => JSON.stringify(request).includes("INDEPENDENT DETAIL CHECK"));
    assert.ok(detail, "the offline detail assessment ran");
    assert.match(JSON.stringify(detail), /Parent comparison close-up/);
    assert.match(JSON.stringify(detail), /Result comparison close-up/);
    assert.match(JSON.stringify(detail), /not native provider pixels/);
    assert.equal(store.revision(parent.id)?.width, 768);
    assert.equal(store.revision(job.result_revision_id)?.width, 768, "the saved result is normalized at import");
  } finally {
    store.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
