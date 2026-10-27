import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, pngHeader, type ImageCodec } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { parseCreatureRepairPlan } from "../src/main/repaint";
import { createCreatureRepairContract } from "../src/shared/creature-repair";
import type { Provider, ProviderResult } from "../src/main/provider";
import type { AnnotationSnapshot, CreatureView } from "../src/shared/types";
import { CREATURE_WEIGHTS } from "../src/shared/creatures";
import { DEFAULT_WEIGHTS } from "../src/shared/art";

const resources = path.resolve("resources");
const onePixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
function png(width: number, height: number, suffix = "") {
  const bytes = Buffer.from(onePixel);
  bytes.writeUInt32BE(width, 16); bytes.writeUInt32BE(height, 20);
  return suffix ? Buffer.concat([bytes, Buffer.from(suffix)]) : bytes;
}
const blacksmithCase = JSON.parse(fs.readFileSync(path.resolve("tests/fixtures/blacksmith-torso-boundary/repair-case.json"), "utf8"));
function annotation(id = "torso-arm") : AnnotationSnapshot {
  return { id, revision_id: "source-v1", image_hash: "source-hash", label: "Torso/arm boundary", region_label: "Front torso/arm boundary",
    points: [{ x: .89, y: .5 }, { x: .91, y: .65 }], comment: blacksmithCase.original_comment,
    instruction: blacksmithCase.interpreted_instruction, status: "ready", turns: [{ role: "assistant", text: blacksmithCase.interpreted_instruction }] };
}

test("the blacksmith repair contract keeps the original comment, allows the named boundary to change, and covers N/E/S", () => {
  const contract = createCreatureRepairContract(annotation(), "", { id: "parent-v5", sha256: "parent-hash" });
  assert.equal(contract.original_comment, blacksmithCase.original_comment);
  assert.equal(contract.interpreted_instruction, blacksmithCase.interpreted_instruction);
  assert.deepEqual(contract.requested_views, ["north", "east", "south"]);
  assert.match(contract.intended_visible_change, /front-view side/);
  assert.match(contract.preservation_exception, /allowed to change/);
  assert.ok(contract.preserved_features.some((feature) => /outer silhouette/.test(feature)));
  assert.equal(createCreatureRepairContract({ ...annotation(), comment: "Soften only the front view" }, "",
    { id: "parent-v5", sha256: "parent-hash" }).requested_views.join(","), "south");
  assert.equal(createCreatureRepairContract({ ...annotation(), comment: "Only the front and profile views" }, "",
    { id: "parent-v5", sha256: "parent-hash" }).requested_views.join(","), "east,south");
  assert.deepEqual(createCreatureRepairContract({ ...annotation(), comment: "Only soften this" }, "",
    { id: "parent-v5", sha256: "parent-hash" }).requested_views, ["north", "east", "south"]);
  assert.throws(() => createCreatureRepairContract({ ...annotation(), comment: "Only the marked view" }, "",
    { id: "parent-v5", sha256: "parent-hash" }), /name north\/back, east\/profile, or south\/front/i);
  assert.throws(() => createCreatureRepairContract({ ...annotation(), comment: "Soften this side only" }, "",
    { id: "parent-v5", sha256: "parent-hash" }), /does not identify profile\/east/i);
});

test("creature location plans require every requested view and stay inside their aligned cells", () => {
  const views: CreatureView[] = ["north", "east", "south"];
  const regions = views.map((view, index) => ({ annotation_id: "torso-arm", view,
    rect: { x: index * 256 + 40, y: 190, width: 24, height: 14 } }));
  const parse = (value: unknown) => parseCreatureRepairPlan(JSON.stringify(value), "torso-arm", views, 768, 512);
  assert.deepEqual(parse({ status: "located", regions }).map((item) => item.view), views);
  assert.throws(() => parse({ status: "located", regions: regions.slice(0, 2) }), /did not find a safe target in south/);
  assert.throws(() => parse({ status: "located", regions: [regions[0], { ...regions[1], rect: { ...regions[1].rect, x: 240 } }, regions[2]] }), /crosses a creature view boundary/);
  assert.throws(() => parse({ status: "uncertain", reason: "The profile boundary is hidden." }), /profile boundary is hidden/);
  assert.throws(() => parse({ status: "located", regions: regions.map((item, index) => ({ ...item, rect: { ...item.rect, x: index * 256 + 40, width: 200, height: 300 } })) }), /too broad|too much/);
});

function fixture(options: { alternateCreature?: boolean; comment?: string; instruction?: string } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "creature-repair-"));
  const codec: ImageCodec = {
    inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
    crop: (_bytes, rect) => png(rect.width, rect.height, `crop-${rect.x}-${rect.y}`),
    resize: (_bytes, width, height) => png(width, height, "normalized-result"),
    mask: (width, height, regions) => png(width, height, `mask-${JSON.stringify(regions)}`),
    clearRegions: (bytes, regions) => png(pngHeader(bytes).width, pngHeader(bytes).height, `cleared-${JSON.stringify(regions)}`),
    measureMaskDrift: (_parent, _result, _mask, width, height) => ({ target_pixels: 900, exterior_pixels: width * height - 900,
      exterior_changed_pixels: 75, exterior_changed_percent: 75 / (width * height - 900) * 100,
      boundary_pixels: 150, boundary_changed_pixels: 12, boundary_changed_percent: 8 }),
  };
  let store = new LibraryStore(root, resources, codec);
  const scene = store.createCreature(options.alternateCreature
    ? { kind: "monster", species: "lich", gender: "female", aspect: "768x512" }
    : { kind: "pawn", species: "human", gender: "female", profession: "blacksmith", aspect: "768x512" });
  const parentBytes = png(768, 512, "clean-parent-v5");
  const parentJob = store.prepare(scene.id, "", CREATURE_WEIGHTS, "", "synthetic parent", []);
  const parent = store.importResult(parentJob.id, parentBytes);
  const mark = store.createAnnotation(scene.id, parent.id,
    [{ x: .895, y: .5 }, { x: .916, y: .5 }, { x: .916, y: .65 }], options.comment ?? blacksmithCase.original_comment,
    png(768, 512, "highlight-locator"), DEFAULT_WEIGHTS);
  store.commit(() => Object.assign(mark, { status: "ready", instruction: blacksmithCase.interpreted_instruction,
    turns: [{ role: "assistant", text: blacksmithCase.interpreted_instruction }] }));
  if (options.instruction) store.commit(() => {
    mark.instruction = options.instruction!;
    mark.turns = [{ role: "assistant", text: options.instruction! }];
  });
  return { root, get store() { return store; }, scene, parent, parentBytes, mark,
    reopen: () => { store.close(); store = new LibraryStore(root, resources, codec); },
    close: () => { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

function providerResult(text: string, image?: Buffer): ProviderResult {
  return { responseId: `offline-${Math.random().toString(16).slice(2)}`, text, ...(image ? { image } : {}),
    usage: { input_tokens: 2, output_tokens: 1 }, imageUsage: { input_tokens: 1, output_tokens: 1 }, revisedPrompt: "" };
}

test("targeted repair is frozen, uses current Parent crops, reuses localization after image retry, and stops for review", async () => {
  const f = fixture();
  try {
    const regions = (["north", "east", "south"] as CreatureView[]).map((view, index) => ({ annotation_id: f.mark.id, view,
      rect: { x: index * 256 + 40, y: 190, width: 24, height: 14 } }));
    const contract = createCreatureRepairContract(annotation(), "", { id: f.parent.id, sha256: f.parent.sha256 });
    let locations = 0, imageCalls = 0, reviews = 0;
    let failImport = true;
    const imagePayloads: unknown[][] = [];
    const provider: Provider = { async request(input, options) {
      if (options.image) {
        imageCalls++; imagePayloads.push(structuredClone(input));
        assert.equal(options.edit, true);
        assert.deepEqual(pngHeader(options.mask!), { width: 768, height: 512 });
        const firstImage = ((input[1] as any).content as any[]).find((item) => item.type === "input_image");
        assert.ok(Buffer.from(firstImage.image_url.split(",")[1], "base64").toString().includes("cleared"));
        const attachedImages = input.flatMap((message: any) => message.content || []).filter((item: any) => item.type === "input_image")
          .map((item: any) => Buffer.from(item.image_url.split(",")[1], "base64").toString());
        assert.ok(attachedImages.length >= 4, "the request carries the working Parent and clean crops");
        assert.equal(attachedImages.filter((bytes) => bytes.includes("crop-")).length, 3, "one clean current Parent crop is attached per requested view");
        assert.ok(attachedImages.every((bytes) => !bytes.includes("highlight-locator")), "the tinted old locator is not passed as an edit image");
        if (imageCalls === 1) throw Error("Temporary image failure");
        return providerResult("", png(1536, 1024, "provider-result"));
      }
      const body = JSON.stringify(input);
      if (body.includes("LOCATE A TARGETED CREATURE REPAIR")) {
        locations++;
        return providerResult(JSON.stringify({ status: "located", regions }));
      }
      reviews++;
      const evidenceBasis = reviews === 1 ? "whole_sheet" : "paired_closeup";
      return providerResult(JSON.stringify({ corrections: [{ annotation_id: f.mark.id, status: "unmet",
        evidence: "The boundary is a little less prominent but remains visible.", repair_instruction: "Soften the internal boundary further.",
        visible_change: "changed", progress: { version: 1, outcome: "improved", evidence: "The torso-arm boundary is less distinct." },
        remaining_regions: [{ x: .4, y: .3, width: .05, height: .2 }], features: [] }],
        creature_visual_checks: { version: 1, views: contract.requested_views.map((view) => ({
          view, boundary: { status: "unmet", progress: { version: 1, outcome: "improved",
            evidence: "The torso-arm boundary is less distinct in this view." },
            evidence: "The boundary is still visible in this view.", evidence_basis: evidenceBasis },
          preservation: contract.preserved_features.map((feature) => ({ feature, status: "preserved",
            evidence: "The listed feature remains visible in this view." })),
          active_targets: [],
        })) },
      }));
    } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const id = studio.generate({ sceneId: f.scene.id, parentId: f.parent.id, targets: CREATURE_WEIGHTS,
      note: "", annotationIds: [], targetedCreatureRepair: true });
    await studio.pending;
    const job = f.store.find("jobs", id);
    assert.equal(job.generation_strategy, "creature_masked_edit");
    assert.equal(job.creature_repair_contract?.original_comment, blacksmithCase.original_comment);
    assert.deepEqual(job.creature_repair_contract?.requested_views, ["north", "east", "south"]);
    assert.match(job.prompt_structure?.checks?.overview_content || "", /CREATURE VISUAL REVIEW CONTRACT — VERSION 1/);
    assert.ok(contract.preserved_features.every((feature) => job.prompt_structure?.checks?.overview_content.includes(feature)));
    assert.equal(job.creature_repair_plan?.status, "completed");
    assert.deepEqual(job.creature_repair_plan?.crops?.map((crop) => crop.view), ["north", "east", "south"]);
    assert.equal(imageCalls, 1);
    assert.equal(locations, 1);
    assert.equal(job.state, "generation_failed");

    f.reopen();
    const reopenedImportResult = f.store.importResult.bind(f.store);
    f.store.importResult = (...args: Parameters<typeof f.store.importResult>) => {
      if (failImport) { failImport = false; throw Error("Temporary import failure"); }
      return reopenedImportResult(...args);
    };
    const restartedStudio = new Studio(f.store, provider, () => {}, () => {});
    restartedStudio.runJob(id);
    await restartedStudio.pending;
    const failedImportJob = f.store.find("jobs", id);
    assert.equal(locations, 1, "saved locations and masks are reused after retry");
    assert.equal(imageCalls, 2);
    assert.deepEqual(imagePayloads[0], imagePayloads[1], "the frozen image request is identical after retry");
    assert.equal(failedImportJob.state, "generation_failed");
    assert.match(failedImportJob.generation_error || "", /Temporary import failure/);
    assert.equal(reviews, 2, "only the overview and detail checks run after the saved image");
    assert.ok(failedImportJob.correction_review?.creature_visual_checks?.views.length);
    assert.ok(failedImportJob.correction_review?.assessments?.every((item) =>
      typeof item.duration_ms === "number" && item.usage?.input_tokens === 2));

    f.reopen();
    const importRecoveryStudio = new Studio(f.store, provider, () => {}, () => {});
    importRecoveryStudio.runJob(id);
    await importRecoveryStudio.pending;
    const recoveredJob = f.store.find("jobs", id);
    assert.equal(imageCalls, 2, "the saved generated PNG is imported without another image request");
    assert.equal(reviews, 2, "both saved assessments survive import failure without duplicate calls");
    assert.equal(recoveredJob.state, "imported", recoveredJob.generation_error);
    assert.equal(recoveredJob.automatic_correction?.stop_reason, "targeted_repair_review", "a broad automatic redraw must not follow the targeted candidate");
    assert.equal(recoveredJob.creature_repair_plan?.preservation_measurement?.status, "measured");
    assert.ok(recoveredJob.creature_repair_plan?.preservation_measurement?.exterior_changed_pixels);
    assert.ok(recoveredJob.creature_repair_plan?.crops?.every((crop) => crop.result_image_path && crop.result_sha256));
    assert.equal(recoveredJob.correction_review?.status, "needs_changes");
  } finally { f.close(); }
});

test("a non-blacksmith creature can receive a localized single-view repair offline", async () => {
  const instruction = "Soften the cheek-to-mane boundary only on the south/front view. Preserve the eye, mane silhouette, and all other views.";
  const f = fixture({ alternateCreature: true, comment: "The cheek and mane merge too sharply in the front view.", instruction });
  try {
    let locations = 0, images = 0, reviews = 0;
    const provider: Provider = { async request(input, options) {
      if (options.image) {
        images++;
        assert.equal(options.edit, true);
        assert.deepEqual(pngHeader(options.mask!), { width: 768, height: 512 });
        return providerResult("", png(768, 512, "localized-lich-result"));
      }
      if (JSON.stringify(input).includes("LOCATE A TARGETED CREATURE REPAIR")) {
        locations++;
        return providerResult(JSON.stringify({ status: "located", regions: [{ annotation_id: f.mark.id, view: "south",
          rect: { x: 560, y: 190, width: 24, height: 14 } }] }));
      }
      reviews++;
      const contract = f.store.find("jobs", f.store.data.jobs.at(-1)!.id).creature_repair_contract!;
      return providerResult(JSON.stringify({ corrections: [{ annotation_id: f.mark.id, status: "unmet",
        evidence: "The cheek-to-mane transition is softer but still visible.", repair_instruction: "Soften the front-view transition further.",
        visible_change: "changed", progress: { version: 1, outcome: "improved", evidence: "The front-view transition is less distinct." },
        remaining_regions: [{ x: .72, y: .35, width: .06, height: .08 }], features: [] }],
        creature_visual_checks: { version: 1, views: [{ view: "south", boundary: { status: "unmet",
          progress: { version: 1, outcome: "improved", evidence: "The cheek-to-mane transition is softer." },
          evidence: "A visible boundary remains in the front view.", evidence_basis: reviews === 1 ? "whole_sheet" : "paired_closeup" },
          preservation: contract.preserved_features.map((feature) => ({ feature, status: "preserved",
            evidence: "The listed feature remains unchanged." })), active_targets: [] }] } }));
    } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const id = studio.generate({ sceneId: f.scene.id, parentId: f.parent.id, targets: CREATURE_WEIGHTS,
      note: "", annotationIds: [f.mark.id], targetedCreatureRepair: true });
    await studio.pending;
    const job = f.store.find("jobs", id);
    assert.equal(job.state, "imported", job.generation_error);
    assert.equal(job.creature_repair_contract?.original_comment, "The cheek and mane merge too sharply in the front view.");
    assert.equal(job.creature_repair_contract?.interpreted_instruction, instruction);
    assert.deepEqual(job.creature_repair_contract?.requested_views, ["south"]);
    assert.deepEqual(job.creature_repair_plan?.crops?.map((crop) => crop.view), ["south"]);
    assert.equal(locations, 1);
    assert.equal(images, 1);
    assert.equal(reviews, 2);
    assert.equal(job.automatic_correction?.stop_reason, "targeted_repair_review");
  } finally { f.close(); }
});

test("uncertain multi-view localization saves the blocker and sends no image request", async () => {
  const f = fixture();
  try {
    let images = 0, locations = 0;
    const provider: Provider = { async request(_input, options) {
      if (options.image) { images++; return providerResult("", png(768, 512)); }
      locations++;
      return providerResult(JSON.stringify({ status: "uncertain", reason: "The east/profile boundary is covered by the strap." }));
    } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: f.scene.id, parentId: f.parent.id, targets: CREATURE_WEIGHTS,
      note: "", annotationIds: [], targetedCreatureRepair: true });
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.equal(locations, 1);
    assert.equal(images, 0);
    assert.equal(job.state, "generation_failed");
    assert.match(job.creature_repair_plan?.error || "", /strap/);
    assert.match(job.generation_error || "", /will not fall back to a whole-sheet redraw/);
  } finally { f.close(); }
});

test("cancelling creature localization keeps the frozen contract and does not generate an image", async () => {
  const f = fixture();
  try {
    let started!: () => void;
    const localizationStarted = new Promise<void>((resolve) => { started = resolve; });
    let images = 0;
    const provider: Provider = { async request(_input, options) {
      if (options.image) { images++; return providerResult("", png(768, 512)); }
      return new Promise<ProviderResult>((_resolve, reject) => {
        started();
        options.signal!.addEventListener("abort", () => reject(Error("Location request cancelled")), { once: true });
      });
    } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const jobId = studio.generate({ sceneId: f.scene.id, parentId: f.parent.id, targets: CREATURE_WEIGHTS,
      note: "", annotationIds: [], targetedCreatureRepair: true });
    await localizationStarted;
    studio.cancel();
    await studio.pending;
    const job = f.store.find("jobs", jobId);
    assert.equal(images, 0);
    assert.equal(job.state, "generation_failed");
    assert.equal(job.generation_strategy, "creature_masked_edit");
    assert.ok(job.creature_repair_contract);
    assert.equal(job.creature_repair_plan?.status, "failed");
    assert.equal(job.automatic_correction?.stop_reason, "cancelled");
  } finally { f.close(); }
});
