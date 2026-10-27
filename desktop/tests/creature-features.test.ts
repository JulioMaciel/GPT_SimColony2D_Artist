import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CREATURE_FEATURES, creatureFeatureInstruction, creatureFeatureValues, mentionsCreatureFeature, persistentCreatureWeights } from "../src/shared/creature-features";
import { CREATURE_WEIGHTS, normalizeCreatureWeights } from "../src/shared/creatures";
import { controlSuggestionGuidance } from "../src/main/direction-parameters";
import { LibraryStore, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import type { Provider } from "../src/main/provider";
import { preferenceReviewResponse } from "./preference-review-fixture";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-features-"));
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  return { root, codec, store, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}
const result = (text = "", image?: Buffer) => ({ responseId: "feature-test", text, image, usage: {}, imageUsage: {}, revisedPrompt: "" });

test("feature presence starts at none, rejects negative / invalid values, and stays separate from signed style weights", () => {
  assert.equal(CREATURE_FEATURES.length, 10);
  for (const { key } of CREATURE_FEATURES.filter(({ key }) => key !== "waist_position" && key !== "bottom_roundness")) {
    assert.equal(normalizeCreatureWeights({})[key], 0);
    assert.equal(normalizeCreatureWeights({ [key]: -8 })[key], 0);
    assert.equal(normalizeCreatureWeights({ [key]: Infinity })[key], 0);
    assert.equal(normalizeCreatureWeights({ [key]: 1.4 })[key], 1);
    assert.equal(normalizeCreatureWeights({ [key]: 1001 })[key], 1001);
    assert.match(creatureFeatureInstruction(key, 0), /none/);
    assert.match(creatureFeatureInstruction(key, 1, { mouth: 1 }), /very subtle, minimal but visible/);
    assert.match(creatureFeatureInstruction(key, 7, { mouth: 1 }), /strongly prominent and well defined/);
    assert.match(controlSuggestionGuidance("creatures"), new RegExp(`${key} .*nonnegative integer presence target`));
  }
  assert.equal(normalizeCreatureWeights({ face: -20, interior_lines: -3 }).face, -20);
  assert.equal(normalizeCreatureWeights({ interior_lines: -3 }).interior_lines, -3);
  const global = { ...CREATURE_WEIGHTS, nose: 1 };
  const trial = { ...CREATURE_WEIGHTS, face: 42, nose: 7, hands: 3 };
  const saved = persistentCreatureWeights(global, trial);
  assert.equal(saved.face, 42); assert.equal(saved.nose, 1); assert.equal(saved.hands, 0);
  assert.equal(trial.nose, 7);
  assert.equal(mentionsCreatureFeature("Use clear hand-inked contours."), false);
  assert.equal(mentionsCreatureFeature("Use visible detached hands."), true);
});

test("per-art features survive versions, drafts, export and restart, and reset to zero removes parent features", async () => {
  const f = fixture();
  const calls: string[] = [];
  const provider: Provider = { async request(input) { calls.push(JSON.stringify(input)); return result("", png); } };
  try {
    const scene = f.store.createCreature({ kind: "pawn", species: "gnome", gender: "female" });
    const guide = f.store.guide("creature")!;
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const targets = { ...CREATURE_WEIGHTS, nose: 1, hands: 3, waist_position: 70, tattoo: 2 };
    const id = studio.generate({ sceneId: scene.id, parentId: "", targets, note: "", annotationIds: [] });
    await studio.pending;
    const job = f.store.find("jobs", id), revision = f.store.revision(job.result_revision_id);
    assert.equal(job.state, "imported");
    assert.deepEqual(creatureFeatureValues(revision.targets), creatureFeatureValues(targets));
    assert.match(job.prompt_structure!.developer_policy, /sole exception.*detached hands/);
    assert.match(job.prompt, /Nose = 1: draw.*very subtle/);
    assert.match(job.prompt, /Waist position = 70:.*low-to-high position 70/);
    assert.match(job.prompt, /do not add a belt, garment, exposed skin, legs, feet or crotch detail/);
    assert.match(job.prompt, /Mouth = 0 \(none\): omit/);
    assert.equal(f.store.guide("creature")!.id, guide.id);
    const same = studio.prepare({ sceneId: scene.id, parentId: revision.id, targets, note: "", annotationIds: [] });
    assert.match(same.prompt, /Hands = 3: draw/);
    assert.match(same.prompt, /do not accumulate emphasis across refinements/);
    const reset = studio.prepare({ sceneId: scene.id, parentId: revision.id, targets: CREATURE_WEIGHTS, note: "", annotationIds: [] });
    assert.match(reset.prompt, /Hands = 0 \(none\): omit.*including any visible in the Parent/);
    assert.match(reset.prompt, /Waist position = 0 \(none\): draw no waistline/);
    f.store.saveDraft(scene.id, revision.id, targets, "Local trial", []);
    const equipment = f.store.deriveCreature(revision.id, "equipment");
    const equipmentJob = studio.prepare({ sceneId: equipment.id, parentId: "", targets, note: "", annotationIds: [] });
    assert.match(equipmentJob.prompt, /equipment only: do not draw any face, skin, scar, tattoo, ears or hands/);
    const file = f.store.exportRevision(revision.id, path.join(f.root, "features.png"));
    assert.deepEqual(JSON.parse(fs.readFileSync(file + ".json", "utf8")).revision_snapshot.targets, revision.targets);
    f.store.close();
    const reopened = new LibraryStore(f.root, path.resolve("resources"), f.codec);
    try {
      assert.equal(reopened.data.refinement_drafts[0].targets.hands, 3);
      assert.equal(reopened.revision(revision.id).targets.waist_position, 70);
      assert.equal(reopened.guide("creature")!.id, guide.id);
    } finally { reopened.close(); }
  } finally { f.close(); }
});

test("only explicit promotion versions the creature guide; repeated exports replace its feature defaults", async () => {
  const f = fixture();
  try {
    const scene = f.store.createCreature({ kind: "pawn", species: "human" });
    const original = f.store.guide("creature")!, environment = f.store.guide()!;
    const targets = { ...CREATURE_WEIGHTS, nose: 1, waist_position: 60, hands: 2 };
    const promoted = f.store.promoteCreatureFeatures(scene.id, targets);
    assert.equal(promoted.parent_id, original.id);
    assert.equal(promoted.scope, "creature");
    assert.match(promoted.text, /explicitly exported/);
    assert.match(promoted.text, /Hands = 2:/);
    assert.match(promoted.text, /Mouth = 0 \(none\)/);
    assert.equal(f.store.guide()!.id, environment.id);
    assert.equal(f.store.promoteCreatureFeatures(scene.id, targets).id, promoted.id);
    const updated = f.store.promoteCreatureFeatures(scene.id, { ...targets, hands: 0 });
    assert.equal(updated.text.match(/creature-feature-defaults:start/g)?.length, 1);
    assert.match(updated.text, /Hands = 0 \(none\)/);
    assert.doesNotMatch(updated.text, /Hands = 2:/);
    assert.match(promoted.text, /Hands = 2:/);
    const ordinary = f.store.createScene({ title: "Scene", brief: "A village", tags: [], aspect: "1536x1024" });
    assert.throws(() => f.store.promoteCreatureFeatures(ordinary.id, targets));
    const provider: Provider = { async request() { return result("", png); } };
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const fresh = studio.redrawLatest(scene.id, targets);
    await studio.pending;
    assert.equal(f.store.find("jobs", fresh).targets.waist_position, 60);
  } finally { f.close(); }
});

test("feature proposals from learning stay local while unrelated creature preferences can still be saved", async () => {
  const f = fixture();
  const provider: Provider = { async request(input) {
    const text = JSON.stringify(input);
    return result(JSON.stringify(text.includes("REVIEW REUSABLE GUIDE PREFERENCE")
      ? preferenceReviewResponse(input, { decision: "add", reason: "Supported explicit style preference." })
      : { message: "Feature trial with quiet fur.", instruction_proposals: "- Always show prominent noses and hands.\n- Use broad fur masses on furry creatures.", quick_replies: [] }));
  } };
  try {
    const studio = new Studio(f.store, provider, () => {}, () => {});
    const learning = studio.createLearning(png, "Feature trial", "creatures");
    studio.discussReference(learning, "Try prominent noses, hands and broad fur masses."); await studio.pending;
    studio.applyLearning(learning); await studio.pending;
    assert.doesNotMatch(f.store.guide("creature")!.text, /Always show prominent noses and hands/);
    assert.match(f.store.guide("creature")!.text, /broad fur masses/);
    assert.ok((f.store.find("learn_sessions", learning).guide_rule_reviews as any[]).some((review) => review.decision === "local"));
  } finally { f.close(); }
});
