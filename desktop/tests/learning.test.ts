import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { LibraryStore, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { learningHistory, learningRevisionChain, parseGuideRuleReview, parseStyleLearning } from "../src/main/learning";
import { sameCorrection } from "../src/main/corrections";
import { compose, correctionRequests, generationGuide, learningPrompt } from "../src/main/prompts";
import { DEFAULT_WEIGHTS, learnedSection, mergeLearning } from "../src/shared/art";
import { annotationLearningOutcome } from "../src/shared/annotation-learning";
import { APPROVED_WALL_GUIDE_RULE } from "../src/shared/learned-rules";
import type { ProviderResult } from "../src/main/provider";
import { preferenceReviewResponse } from "./preference-review-fixture";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
const result = (text: unknown): ProviderResult => ({ text: JSON.stringify(text), responseId: "test",
  usage: { input_tokens: 30, output_tokens: 20 }, imageUsage: {}, revisedPrompt: "" });
function scoreDeltaReply(record: Record<string, unknown>, operations: unknown[] = [], summary = "No supported score changes.") {
  const runs = Array.isArray(record.guide_learning_runs) ? record.guide_learning_runs as Record<string, unknown>[] : [];
  const request = runs.at(-1)?.score_delta_request as Record<string, unknown> | undefined;
  assert.ok(request, "the frozen score delta request is saved before the provider call");
  return result({ contract_version: request.contract_version, base_catalog_id: request.base_catalog_id,
    selected_revision_id: request.selected_revision_id, summary, operations });
}
function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-learning-"));
  const store = new LibraryStore(root, path.resolve("resources"), {
    inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
  });
  const scene = store.createScene({ title: "Courtyard", brief: "A stone courtyard", tags: [], aspect: "1536x1024" });
  const add = (parent = "", note = "", targets = DEFAULT_WEIGHTS) => store.importResult(
    store.prepare(scene.id, parent, targets, note, "frozen", []).id, png);
  return { root, store, scene, add, close() { store.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

test("style learning follows only the selected parent chain with scores, frozen requests, checks and actual deltas", () => {
  const f = setup();
  try {
    const root = f.add(), first = f.add(root.id, "Simplify rock surfaces", { ...DEFAULT_WEIGHTS, texture: 12 });
    const sibling = f.add(root.id, "Unrelated sibling branch");
    const branch = f.add(first.id, "Make outlines stronger");
    f.store.createAnnotation(f.scene.id, branch.id, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }],
      "The rock surfaces are still too blurred", png, DEFAULT_WEIGHTS);
    f.store.decide(first.id, "accepted", 4);
    f.store.decide(first.id, "rejected");
    f.store.decide(branch.id, "accepted", 7);
    const job = f.store.find("jobs", first.job_id);
    f.store.commit(() => {
      job.annotation_snapshots = [{ id: "frozen", revision_id: root.id, comment: "Fewer marks, never blur",
        instruction: "Remove fine marks", turns: [{ role: "user", text: "Retain crisp facets" }], status: "ready" }];
      job.correction_review = { id: "check", created_at: "now", status: "needs_changes", corrections: [
        { annotation_id: "frozen", status: "unmet", evidence: "Mottling is still visible", repair_instruction: "Remove small marks" },
      ] };
      job.correction_review_runs = [structuredClone(job.correction_review)];
    });
    const chain = learningRevisionChain(f.store.data, branch.id);
    assert.deepEqual(chain.revisions.map((revision) => revision.id), [root.id, first.id, branch.id]);
    assert.doesNotMatch(JSON.stringify(chain.revisions), new RegExp(sibling.id));
    const history = learningHistory(f.store.data, chain.revisions, branch.id);
    assert.equal(history.length, 3);
    assert.equal(history[0].score, null);
    assert.deepEqual(history[1].decision_history.map((item) => item.score), [4, null]);
    assert.equal(history[2].score, 7);
    assert.equal(history[1].requested_corrections[0].original_user_comment, "Fewer marks, never blur");
    assert.equal(history[1].correction_review?.corrections[0].status, "unmet");
    assert.equal(history[1].frozen_request.version, "legacy");
    assert.match(history[1].frozen_request.prompt, /frozen/);
    assert.equal(history[1].correction_review_outcomes[0].status, "needs_changes");
    assert.deepEqual(history[1].target_changes.texture, { from: 20, to: 12 });
    assert.equal(history[2].parent_id, first.id);
    assert.equal(history[2].image_feedback[0].original_user_comment, "The rock surfaces are still too blurred");
    assert.equal(history[2].is_final_choice, true);
    assert.match(learningPrompt("guide", history, 4, false), /never a reason to ignore its low score/);
  } finally { f.close(); }
});

test("missing parents and cycles are reported and never fabricate revisions", () => {
  const f = setup();
  try {
    const parent = f.add(), child = f.add(parent.id);
    child.parent_id = "missing-parent";
    let chain = learningRevisionChain(f.store.data, child.id);
    assert.deepEqual(chain.revisions.map((revision) => revision.id), [child.id]);
    assert.match(chain.warnings[0], /missing/);
    parent.parent_id = child.id;
    child.parent_id = parent.id;
    chain = learningRevisionChain(f.store.data, child.id);
    assert.deepEqual(chain.revisions.map((revision) => revision.id), [parent.id, child.id]);
    assert.match(chain.warnings[0], /cycle/);
    assert.equal(new Set(chain.revisions.map((revision) => revision.id)).size, 2);
  } finally { f.close(); }
});

test("new inferred preferences require valid image evidence; existing preferences and no-change remain valid", () => {
  const f = setup();
  try {
    const revision = f.add(); f.store.decide(revision.id, "accepted", 7);
    const history = learningHistory(f.store.data, [revision], revision.id);
    const guide = mergeLearning("Explicit preferences", "- Preserve clear joints.");
    const value = { no_change: false, summary: "Quieter rocks", learned_preferences: "- Preserve clear joints.\n- Simplify rock mottling.",
      evidence: [{ preference: "- Simplify rock mottling.", revision_ids: [revision.id], observation: "Fewer marks retain crisp facets in the scored image." }] };
    assert.equal(parseStyleLearning(JSON.stringify(value), history, guide).evidence.length, 1);
    assert.throws(() => parseStyleLearning(JSON.stringify({ ...value, evidence: [] }), history, guide), /without supporting/);
    assert.throws(() => parseStyleLearning(JSON.stringify({ ...value, evidence: [{ ...value.evidence[0], revision_ids: ["invented"] }] }), history, guide), /invalid or missing/);
    assert.throws(() => parseStyleLearning(JSON.stringify({ ...value, learned_preferences: "# Replacement guide" }), history, guide), /concise preference bullets/);
    assert.throws(() => parseStyleLearning(JSON.stringify({ ...value, learned_preferences: "- Duplicate.\n- duplicate" }), history, guide), /repeated/);
    assert.equal(parseStyleLearning(JSON.stringify({ no_change: true, summary: "Ambiguous evidence" }), history, guide).no_change, true);
    assert.equal(parseStyleLearning(JSON.stringify({ ...value, learned_preferences: "- Preserve clear joints.", evidence: [] }), history, guide).evidence.length, 0);
  } finally { f.close(); }
});

test("Keep makes no request; explicit score learning uses the selected chain and retries failed evidence validation", async () => {
  const f = setup();
  try {
    const root = f.add(), parent = f.add(root.id), final = f.add(parent.id, "Reduce fine rock marks");
    const sibling = f.add(root.id, "Unrelated sibling");
    f.store.decide(parent.id, "accepted", 4);
    let attempts = 0, sent = "";
    const studio = new Studio(f.store, { async request(input, options) {
      assert.equal(options.image, undefined);
      if (JSON.stringify(input).includes("REVIEW REUSABLE GUIDE PREFERENCE"))
        return result(preferenceReviewResponse(input, { decision: "add", reason: "The scored evidence supports quieter rock facets.", applies_to: "Rock facets" }));
      attempts++; sent = JSON.stringify(input);
      const supported = { kind: "add", text: "Keep rock facets crisp and quiet.", applies_to: "Rock facets",
        evidence: [{ revision_id: final.id, visual_observation: "The final scored image retains crisp facets with fewer internal marks." }] };
      return scoreDeltaReply(f.store.data.feedback.at(-1)!, attempts === 1
        ? [supported, { kind: "add", text: "Reduce moonlight glare.", applies_to: "Moonlight", evidence: [] }]
        : [supported], "Quieter rock surfaces");
    } }, () => {}, () => {});
    const guideCount = f.store.data.guides.length;
    studio.decide(final.id, "accepted", 7); await studio.pending;
    const feedback = f.store.data.feedback.at(-1)!;
    assert.equal(attempts, 0);
    assert.equal(feedback.guide_learning_status, "not_started");
    studio.learnFromScores(feedback.id); await studio.pending;
    assert.equal(feedback.guide_learning_status, "failed");
    assert.equal(f.store.data.guides.length, guideCount);
    assert.equal(attempts, 1, feedback.guide_learning_error);
    const failedRuns = feedback.guide_learning_runs as Record<string, unknown>[];
    assert.match(String(failedRuns[0].error), /invalid_evidence/);
    assert.match(sent, /score\\":4/);
    assert.match(sent, /score\\":7/);
    assert.match(sent, /SCORE LEARNING DELTA REVIEW/);
    assert.match(sent, /ELIGIBLE SCORE CONTRIBUTIONS/);
    assert.match(sent, /EXPLICIT GUIDE CONTEXT/);
    studio.learnFromScores(feedback.id); await studio.pending;
    assert.equal(feedback.guide_learning_status, "completed");
    const runs = feedback.guide_learning_runs as Record<string, unknown>[];
    assert.deepEqual(runs.map((run) => run.status), ["failed", "completed"]);
    assert.deepEqual(runs[0].usage, { input_tokens: 30, output_tokens: 20 });
    assert.equal(f.store.guide()!.learning_run_id, runs[1].id);
    assert.equal(f.store.data.revisions.length, 4);
    assert.match(String(runs[1].prompt), /Reduce fine rock marks/);
    assert.deepEqual((runs[1].evidence_revision_ids as string[]), [root.id, parent.id, final.id]);
    assert.doesNotMatch(JSON.stringify(runs[1].history), new RegExp(sibling.id));
    const frozenDeltaInput = runs[1].score_delta_input as { revisions: { revision_id: string }[] };
    assert.deepEqual(frozenDeltaInput.revisions.map((revision) => revision.revision_id), [root.id, parent.id, final.id]);
    const request = JSON.parse(sent) as { content?: { type?: string; text?: string }[] }[];
    const contents = request.flatMap((message) => message.content || []);
    const imageCaptions = contents.filter((content) => content.text?.startsWith("Clean scene image"));
    assert.ok(imageCaptions.some((caption) => caption.text?.includes(`revision ${final.id}`)));
    assert.ok(imageCaptions.every((caption) => !caption.text?.includes("decision_history")));
    assert.equal(contents.filter((content) => content.text?.includes('"decision_history"')).length, 1);
    const savedGuideCount = f.store.data.guides.length, frozenFailedPrompt = runs[0].prompt;
    studio.learnFromScores(feedback.id); await studio.pending;
    assert.equal(attempts, 2);
    assert.equal(f.store.data.guides.length, savedGuideCount);
    assert.equal(runs[0].prompt, frozenFailedPrompt);
  } finally { f.close(); }
});

test("completed score evidence is not silently reviewed again; explicit re-review and new evidence are allowed", async () => {
  const f = setup();
  try {
    const root = f.add(), final = f.add(root.id);
    let requests = 0;
    const studio = new Studio(f.store, { async request() {
      requests++;
      return scoreDeltaReply(f.store.data.feedback.at(-1)!);
    } }, () => {}, () => {});
    studio.decide(final.id, "accepted", 7); await studio.pending;
    const feedback = f.store.data.feedback.at(-1)!;
    assert.equal(requests, 0);
    studio.learnFromScores(feedback.id); await studio.pending;
    assert.equal(requests, 1);
    assert.equal(feedback.guide_learning_status, "completed_no_change");
    studio.learnFromScores(feedback.id); await studio.pending;
    assert.equal(requests, 1);
    studio.learnFromScores(feedback.id, true); await studio.pending;
    assert.equal(requests, 2);
    f.store.commit(() => { feedback.note = "Keep the facets crisp."; });
    studio.learnFromScores(feedback.id); await studio.pending;
    assert.equal(requests, 3);
    const runs = feedback.guide_learning_runs as Record<string, unknown>[];
    assert.deepEqual(runs.map((run) => run.status), ["completed_no_change", "completed_no_change", "completed_no_change"]);
    assert.notEqual(runs[0].review_signature, runs[2].review_signature);
  } finally { f.close(); }
});

test("cancellation keeps the frozen evidence for an explicit retry", async () => {
  const f = setup();
  try {
    const parent = f.add(), final = f.add(parent.id);
    let interrupted = true;
    const studio = new Studio(f.store, { request(_input, options) {
      if (interrupted) return new Promise<ProviderResult>((_resolve, reject) => {
        options.signal?.addEventListener("abort", () => reject(Error("cancelled")), { once: true });
      });
      return Promise.resolve(scoreDeltaReply(f.store.data.feedback.at(-1)!));
    } }, () => {}, () => {});
    studio.decide(final.id, "accepted", 6);
    const feedback = f.store.data.feedback.at(-1)!;
    studio.learnFromScores(feedback.id);
    studio.cancel();
    await studio.pending;
    const runs = feedback.guide_learning_runs as Record<string, unknown>[];
    assert.equal(feedback.guide_learning_status, "failed");
    assert.equal(runs[0].status, "failed");
    assert.deepEqual(runs[0].evidence_revision_ids, [parent.id, final.id]);
    const frozenPrompt = runs[0].prompt;
    assert.equal(runs[0].contract_version, "score-learning-delta/v1");
    interrupted = false;
    studio.learnFromScores(feedback.id);
    await studio.pending;
    assert.equal(feedback.guide_learning_status, "completed_no_change");
    assert.equal((feedback.guide_learning_runs as Record<string, unknown>[]).length, 2);
    assert.equal(runs[0].prompt, frozenPrompt);
  } finally { f.close(); }
});

test("restart recovery preserves an interrupted learning attempt and its recorded usage", async () => {
  const f = setup();
  let activeStore = f.store;
  try {
    const parent = f.add(), final = f.add(parent.id);
    f.store.decide(final.id, "accepted", 8);
    const feedback = f.store.data.feedback.at(-1)!;
    const frozenEvidence = { selected_revision_id: final.id, revision_ids: [parent.id, final.id],
      chain_warnings: [], revisions: [{ revision_id: parent.id }, { revision_id: final.id }] };
    f.store.commit(() => {
      feedback.guide_learning_status = "updating";
      feedback.guide_learning_runs = [{ id: "interrupted-run", status: "reviewing",
        history: frozenEvidence, evidence_revision_ids: frozenEvidence.revision_ids,
        usage: { input_tokens: 31, output_tokens: 9 }, response_id: "saved-response" }];
    });
    f.store.close();
    activeStore = new LibraryStore(f.root, path.resolve("resources"), {
      inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
    });
    const recovered = activeStore.find("feedback", feedback.id);
    const recoveredRuns = recovered.guide_learning_runs as Record<string, unknown>[];
    assert.equal(recovered.guide_learning_status, "failed");
    assert.equal(recoveredRuns[0].status, "failed");
    assert.deepEqual(recoveredRuns[0].history, frozenEvidence);
    assert.deepEqual(recoveredRuns[0].usage, { input_tokens: 31, output_tokens: 9 });
    const studio = new Studio(activeStore, { async request() {
      return scoreDeltaReply(recovered);
    } }, () => {}, () => {});
    studio.learnFromScores(feedback.id);
    await studio.pending;
    assert.equal(recovered.guide_learning_status, "completed_no_change");
    assert.deepEqual(recoveredRuns[0].usage, { input_tokens: 31, output_tokens: 9 });
  } finally {
    activeStore.close();
    fs.rmSync(f.root, { recursive: true, force: true });
  }
});

test("highlight clarifications replace their own reusable rule and remove obsolete interpretations", async () => {
  const f = setup();
  try {
    const revision = f.add();
    const annotation = f.store.createAnnotation(f.scene.id, revision.id,
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], "Reduce texture", png, DEFAULT_WEIGHTS);
    const other = f.store.createAnnotation(f.scene.id, revision.id,
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], "Warm the wood frames", png, DEFAULT_WEIGHTS);
    let rule = "Keep natural rock surfaces quiet.";
    const otherRule = "Use warm wood frames on storage props.";
    const studio = new Studio(f.store, { async request(input) {
      const prompt = JSON.stringify(input);
      if (prompt.includes("REVIEW REUSABLE GUIDE PREFERENCE"))
        return result(preferenceReviewResponse(input, { decision: "add", reason: "The explicit feedback supports this new reusable preference." }));
      if (prompt.includes("Reduce texture")) {
        assert.doesNotMatch(prompt, /Keep natural rock surfaces quiet/);
        assert.doesNotMatch(prompt, /Simplify rock mottling while keeping facet edges crisp/);
        return result({ status: "ready", instruction: "Simplify the natural rocks", global_rule: rule, slider_targets: {} });
      }
      return result({ status: "ready", instruction: "Warm the wood frames", global_rule: otherRule, slider_targets: {} });
    } }, () => {}, () => {});
    studio.analyzeAnnotation(annotation.id); await studio.pending;
    assert.match(f.store.guide()!.text, /Keep natural rock surfaces quiet/);
    studio.analyzeAnnotation(other.id); await studio.pending;
    assert.match(f.store.guide()!.text, /Use warm wood frames on storage props/);
    rule = "Simplify rock mottling while keeping facet edges crisp.";
    studio.analyzeAnnotation(annotation.id, "Never blur"); await studio.pending;
    assert.doesNotMatch(f.store.guide()!.text, /Keep natural rock surfaces quiet/);
    assert.match(f.store.guide()!.text, /Simplify rock mottling/);
    assert.match(f.store.guide()!.text, /Use warm wood frames on storage props/);
    const count = f.store.data.guides.length;
    rule = "Use clean broad rock planes and crisp edges.";
    studio.analyzeAnnotation(annotation.id); await studio.pending;
    assert.equal(f.store.data.guides.length, count);
    assert.match(f.store.guide()!.text, /Simplify rock mottling/);
    assert.doesNotMatch(f.store.guide()!.text, /Use clean broad rock planes/);
    rule = "";
    studio.analyzeAnnotation(annotation.id, "This is only for this scene"); await studio.pending;
    assert.doesNotMatch(f.store.guide()!.text, /Simplify rock mottling/);
    assert.match(f.store.guide()!.text, /Use warm wood frames on storage props/);
    assert.equal(learnedSection(f.store.guide()!.text, `HIGHLIGHT LEARNING ${annotation.id}`), "");
    assert.equal(annotation.instruction, "Simplify the natural rocks");
  } finally { f.close(); }
});

test("Region 01 can explicitly remember its scene-only note using one text review", async () => {
  const f = setup();
  try {
    const fixture = JSON.parse(fs.readFileSync(path.resolve("tests/fixtures/cathedral-30/annotations.json"), "utf8"))
      .annotations.find((item: Record<string, unknown>) => item.label === "Region 01");
    const revision = f.add();
    const annotation = f.store.createAnnotation(f.scene.id, revision.id, fixture.points, fixture.comment, png, DEFAULT_WEIGHTS);
    const localReason = "A single scene example does not establish a preference for future drawings.";
    f.store.commit(() => Object.assign(annotation, {
      label: fixture.label,
      instruction: fixture.instruction,
      turns: structuredClone(fixture.turns),
      status: "ready",
      global_rule: "",
      global_rule_review_decision: "local",
      global_rule_review_reason: localReason,
      global_guide_learning_status: "completed_no_change",
      guide_rule_reviews: [{ decision: "local", reason: localReason, existing_rule: "", proposal: fixture.instruction }],
    }));
    assert.deepEqual(annotationLearningOutcome(annotation), { label: "Kept for this scene only", reason: localReason });

    let reviewCalls = 0;
    const studio = new Studio(f.store, { async request(input, options) {
      reviewCalls++;
      assert.equal(options.image, undefined);
      assert.doesNotMatch(JSON.stringify(input), /input_image|data:image\/png/);
      const prompt = (input as { content: { text: string }[] }[])[0].content[0].text;
      assert.match(prompt, /explicitly asked to remember this for all future scenes/);
      const request = JSON.parse(prompt.split("FROZEN REQUEST\n")[1]);
      assert.equal(request.proposal, fixture.instruction);
      assert.deepEqual(request.source_evidence, {
        comment: fixture.comment,
        clarifications: [],
        explicit_user_request: true,
      });
      return result(preferenceReviewResponse(input, {
        decision: "add",
        reason: "The user explicitly asked to carry this instruction into future scenes.",
      }));
    } }, () => {}, () => {});
    const previousGuideId = f.store.guide()!.id;
    studio.rememberAnnotation(annotation.id);
    await studio.pending;

    assert.equal(reviewCalls, 1);
    assert.notEqual(f.store.guide()!.id, previousGuideId);
    assert.equal(annotation.global_rule_review_decision, "add");
    assert.equal(annotation.global_rule, fixture.instruction);
    assert.equal(annotation.global_guide_learning_status, "completed");
    assert.equal(annotation.global_guide_revision_id, f.store.guide()!.id);
    assert.equal(annotationLearningOutcome(annotation)?.label, "Added to the guide");
  } finally { f.close(); }
});

test("Region 03 reports a covered preference with the cited guide rule", async () => {
  const f = setup();
  try {
    const fixture = JSON.parse(fs.readFileSync(path.resolve("tests/fixtures/cathedral-30/annotations.json"), "utf8"))
      .annotations.find((item: Record<string, unknown>) => item.label === "Region 03");
    const rule = APPROVED_WALL_GUIDE_RULE;
    f.store.saveGuide(`# Wall preferences\n\n- ${rule}`, "global");
    const revision = f.add();
    const annotation = f.store.createAnnotation(f.scene.id, revision.id, fixture.points, fixture.comment, png, DEFAULT_WEIGHTS);
    const localReason = "The initial review treated this as a scene-specific correction.";
    f.store.commit(() => Object.assign(annotation, {
      label: fixture.label,
      instruction: fixture.instruction,
      turns: structuredClone(fixture.turns),
      status: "ready",
      global_rule: "",
      global_rule_review_decision: "local",
      global_rule_review_reason: localReason,
      global_guide_learning_status: "completed_no_change",
      guide_rule_reviews: [{ decision: "local", reason: localReason, existing_rule: "", proposal: fixture.instruction }],
    }));
    let reviewCalls = 0;
    const studio = new Studio(f.store, { async request(input, options) {
      reviewCalls++;
      assert.equal(options.image, undefined);
      return result(preferenceReviewResponse(input, {
        decision: "covered",
        reason: "The active wall convention already covers both readable side faces.",
        citationText: rule,
        citationOrigin: "editable_guide",
      }));
    } }, () => {}, () => {});
    const guideId = f.store.guide()!.id;
    studio.rememberAnnotation(annotation.id);
    await studio.pending;

    assert.equal(reviewCalls, 1);
    assert.equal(f.store.guide()!.id, guideId);
    assert.equal(annotation.global_rule_review_decision, "covered");
    assert.equal(annotation.global_guide_learning_status, "completed_no_change");
    assert.deepEqual(annotationLearningOutcome(annotation), {
      label: `Already covered by: ${rule}`,
      reason: "The active wall convention already covers both readable side faces.",
    });
  } finally { f.close(); }
});

test("a semantic preference check blocks a paraphrase without changing the guide or losing the edit", async () => {
  const f = setup();
  try {
    const revision = f.add();
    const annotation = f.store.createAnnotation(f.scene.id, revision.id,
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], "remove any and all lighting effect", png, DEFAULT_WEIGHTS);
    const quote = "Flames can retain bright local color as physical props, but add no glow, halos, bloom, cast illumination or localized light pools to nearby surfaces.";
    const before = f.store.guide()!;
    let calls = 0;
    const studio = new Studio(f.store, { async request(input) {
      calls++;
      return JSON.stringify(input).includes("REVIEW REUSABLE GUIDE PREFERENCE")
        ? result(preferenceReviewResponse(input, { decision: "covered", reason: "The existing illumination rule already prohibits these effects.", citationText: quote, citationOrigin: "editable_guide" }))
        : result({ status: "ready", instruction: "Remove lantern glow across the image.", global_rule: "Light sources must not cast illumination.", slider_targets: {} });
    } }, () => {}, () => {});
    studio.analyzeAnnotation(annotation.id); await studio.pending;
    assert.equal(calls, 2);
    assert.equal(annotation.status, "ready");
    assert.equal(annotation.instruction, "Remove lantern glow across the image.");
    assert.equal(annotation.global_rule, "");
    assert.equal(f.store.guide()!.id, before.id);
    assert.equal(f.store.guide()!.text, before.text);
    assert.equal((annotation.guide_rule_reviews as Record<string, unknown>[])[0].decision, "covered");
    assert.throws(() => parseGuideRuleReview(JSON.stringify({ decision: "covered", reason: "Already covered", existing_rule: "invented quote" }), before.text), /did not cite/);
    assert.equal(parseGuideRuleReview(JSON.stringify({ decision: "add", reason: "A new qualified preference", existing_rule: "" }), before.text).decision, "add");
  } finally { f.close(); }
});

test("guide rule merge makes one text-only suggestion and saves only after explicit approval", async () => {
  const f = setup();
  try {
    const guide = f.store.saveGuide("# Wall style\n\n## Materials\n- Keep masonry blocks clearly separated.\n- Keep wall caps narrow and continuous.\n\n## Wood\n- Keep wood frames dark.", "global");
    const selected = guide.rules!.filter((rule) => rule.status === "active" &&
      ["Keep masonry blocks clearly separated.", "Keep wall caps narrow and continuous."].includes(rule.text));
    assert.equal(selected.length, 2);
    let calls = 0;
    const mergedRule = "Keep masonry blocks clearly separated beneath narrow, continuous wall caps.";
    const studio = new Studio(f.store, { async request(input, options) {
      calls++;
      assert.equal(options.image, undefined);
      assert.doesNotMatch(JSON.stringify(input), /input_image/);
      const prompt = JSON.stringify(input);
      assert.match(prompt, /MERGE ACTIVE GUIDE RULES — TEXT ONLY/);
      assert.match(prompt, /Keep masonry blocks clearly separated\./);
      assert.match(prompt, /Keep wall caps narrow and continuous\./);
      return result({ merged_rule: mergedRule });
    } }, () => {}, () => {});
    const before = structuredClone(f.store.data);
    const woodRule = guide.rules!.find((rule) => rule.text === "Keep wood frames dark.")!;
    await assert.rejects(() => studio.requestGuideRuleMerge({ guideId: guide.id, ruleIds: [selected[0].id, woodRule.id], scope: "global", sceneId: "" }), /same topic/);
    assert.throws(() => studio.saveGuideRuleMerge({ guideId: guide.id, ruleIds: [selected[0].id, woodRule.id],
      mergedRule: "Combine masonry walls and wood frames.", scope: "global", sceneId: "" }), /same topic/);
    assert.equal(calls, 0, "mixed topics are rejected before a provider request");
    const suggestion = await studio.requestGuideRuleMerge({ guideId: guide.id, ruleIds: selected.map((rule) => rule.id), scope: "global", sceneId: "" });
    assert.equal(suggestion, mergedRule);
    assert.equal(calls, 1);
    assert.equal(f.store.guide("global")?.id, guide.id, "discarding the suggestion creates no guide version");
    assert.equal(f.store.data.guides.length, before.guides.length);

    const newGuideId = studio.saveGuideRuleMerge({ guideId: guide.id, ruleIds: selected.map((rule) => rule.id),
      mergedRule: suggestion!, scope: "global", sceneId: "" });
    const saved = f.store.find("guides", newGuideId);
    assert.notEqual(saved.id, guide.id);
    assert.equal(saved.parent_id, guide.id);
    assert.equal(saved.text.includes(mergedRule), true);
    assert.equal(calls, 1, "approval makes no second provider request");
    for (const old of selected) {
      const status = saved.rules?.find((rule) => rule.id === old.id);
      assert.equal(status?.status, "superseded");
      assert.equal(status?.superseded_by, mergedRule);
    }
    assert.equal(saved.rules?.find((rule) => rule.text === "Keep wood frames dark.")?.status, "active");
  } finally { f.close(); }
});

test("generation drops application policy while retaining appended explicit preferences and material seams", () => {
  const text = "# Art\n## Learning rules for the application\nKeep later preferences traceable.\n\nThe locked environment camera remains.\n\nUse strong prop contours.\n\n<!-- BEGIN REFERENCE LEARNING abc -->\n## Confirmed\nUse plain textiles.\n<!-- END REFERENCE LEARNING abc -->";
  const cleaned = generationGuide(text);
  assert.doesNotMatch(cleaned, /Learning rules|traceable|<!--/);
  assert.match(cleaned, /Use strong prop contours/);
  assert.match(cleaned, /Use plain textiles/);
  const f = setup();
  try {
    const prompt = compose(f.scene, undefined, DEFAULT_WEIGHTS, "", f.store.guides(f.scene.id), []);
    assert.match(prompt, /Visible masonry seams belong only to constructed walls and paving/);
    assert.doesNotMatch(prompt, /GLOBAL ART-DIRECTION WEIGHTS|Explicit preferences and corrections take precedence/);
    assert.doesNotMatch(prompt, /more visible square tile patterns|subscription-only/);
    const parent = f.add("", "", { ...DEFAULT_WEIGHTS, texture: -50 });
    const signed = compose(f.scene, parent, { ...DEFAULT_WEIGHTS, texture: -70 }, "", f.store.guides(f.scene.id), []);
    assert.match(signed, /Surface texture: make a pronounced decrease relative to the Parent/);
    assert.doesNotMatch(signed, /parent weight -50|relative request: -20/);
  } finally { f.close(); }
});

test("a failed preference check preserves the correction and guide, and can be explicitly retried", async () => {
  const f = setup();
  try {
    const revision = f.add();
    const annotation = f.store.createAnnotation(f.scene.id, revision.id,
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], "Simplify the rock marks", png, DEFAULT_WEIGHTS);
    const before = f.store.guide()!;
    let gate = 0;
    const studio = new Studio(f.store, { async request(input) {
      if (!JSON.stringify(input).includes("REVIEW REUSABLE GUIDE PREFERENCE"))
        return result({ status: "ready", instruction: "Remove fine rock mottling.", global_rule: "Use quiet natural rock facets.", slider_targets: {} });
      return ++gate === 1 ? result(preferenceReviewResponse(input, { decision: "covered", reason: "Existing rule", citationId: "unknown-citation" }))
        : result(preferenceReviewResponse(input, { decision: "add", reason: "The user's material-specific feedback supports this preference." }));
    } }, () => {}, () => {});
    studio.analyzeAnnotation(annotation.id); await studio.pending;
    assert.equal(annotation.status, "ready");
    assert.equal(annotation.instruction, "Remove fine rock mottling.");
    assert.equal(annotation.global_guide_learning_status, "failed");
    assert.equal(f.store.guide()!.id, before.id);
    studio.analyzeAnnotation(annotation.id); await studio.pending;
    assert.equal(annotation.global_guide_learning_status, "completed");
    assert.match(f.store.guide()!.text, /Use quiet natural rock facets/);
    assert.deepEqual((annotation.guide_rule_reviews as Record<string, unknown>[]).map((review) => review.status), ["failed", "completed"]);
    const reviews = annotation.guide_rule_reviews as Record<string, unknown>[];
    assert.deepEqual(reviews[0].frozen_payload, reviews[1].frozen_payload);
    assert.equal(reviews[1].retry_of, reviews[0].id);
  } finally { f.close(); }
});

test("a frozen preference result cannot commit over a changed guide and leaves quote-based history intact", async () => {
  const f = setup();
  try {
    const revision = f.add();
    const annotation = f.store.createAnnotation(f.scene.id, revision.id,
      [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], "Quiet the rock facets", png, DEFAULT_WEIGHTS);
    const base = f.store.guide()!;
    const legacy = { id: "legacy-review", status: "completed", existing_rule: "Old quote-based citation.", existing_rule_origin: "protected_policy" };
    f.store.commit(() => { annotation.guide_rule_reviews = [structuredClone(legacy)]; });
    const studio = new Studio(f.store, { async request(input) {
      if (!JSON.stringify(input).includes("REVIEW REUSABLE GUIDE PREFERENCE"))
        return result({ status: "ready", instruction: "Reduce the noisy rock marks.", global_rule: "Keep rock facets quiet.", slider_targets: {} });
      f.store.saveGuide(`${base.text}\nExternal guide edit while review is in flight.`, "global");
      return result(preferenceReviewResponse(input, { decision: "add", reason: "The preference is supported." }));
    } }, () => {}, () => {});
    studio.analyzeAnnotation(annotation.id); await studio.pending;
    assert.equal(f.store.guide()!.id === base.id, false);
    assert.match(f.store.guide()!.text, /External guide edit while review is in flight/);
    assert.doesNotMatch(f.store.guide()!.text, /Keep rock facets quiet/);
    assert.deepEqual((annotation.guide_rule_reviews as Record<string, unknown>[])[0], legacy);
    assert.equal((annotation.guide_rule_reviews as Record<string, unknown>[])[1].status, "failed");
    assert.match(String((annotation.guide_rule_reviews as Record<string, unknown>[])[1].error), /guide changed during its preference review/);
  } finally { f.close(); }
});

test("learning merges are idempotent and repair repeated managed sections without touching other sources", () => {
  const untouched = "# Explicit guide\n\nKeep crisp outlines.\n\n";
  assert.equal(mergeLearning(untouched, ""), untouched);
  assert.equal(mergeLearning(untouched, "  "), untouched);
  const original = mergeLearning("# Explicit guide", "- Quiet rock surfaces.");
  const withReference = mergeLearning(original, "- Plain cloth.", "REFERENCE LEARNING test", "Confirmed reference");
  assert.equal(mergeLearning(withReference, "- Quiet rock surfaces."), withReference);
  const repaired = mergeLearning(`${original}\n${original}`, "- Crisp rock facets.");
  assert.equal(repaired.split("<!-- BEGIN LEARNED DRAWING PREFERENCES -->").length, 2);
  assert.doesNotMatch(repaired, /Quiet rock surfaces/);
  assert.match(mergeLearning(withReference, "- Crisp rock facets."), /Plain cloth/);
});

test("legacy frozen highlights without conversation fields retain original evidence", () => {
  const legacy = { id: "legacy", revision_id: "old", comment: "Fix this wall angle", instruction: "Old interpretation" };
  const requests = correctionRequests([legacy as Parameters<typeof correctionRequests>[0][number]]);
  assert.equal(requests[0].original_user_comment, legacy.comment);
  assert.deepEqual(requests[0].user_clarifications, []);
  assert.equal(requests[0].reviewed_instruction, "");
  assert.equal(sameCorrection(legacy as Parameters<typeof sameCorrection>[0],
    { ...legacy, turns: [] } as unknown as Parameters<typeof sameCorrection>[0]), true);
});

test("reference saves share the semantic gate, track replacements, and repeat without a new request", async () => {
  const f = setup();
  try {
    f.store.saveGuide("## Materials\nUse dark internal outlines.", "global");
    const original = f.store.guide()!;
    let requests = 0;
    const studio = new Studio(f.store, { async request(input) {
      requests++;
      assert.match(JSON.stringify(input), /REVIEW REUSABLE GUIDE PREFERENCE/);
      return result(preferenceReviewResponse(input, { decision: "replace", reason: "The user explicitly replaced the earlier preference.", citationText: "Use dark internal outlines.",
        citationOrigin: "editable_guide", replacement_quote: "Replace dark internal outlines with lighter ones.", applies_to: "Internal outlines" }));
    } }, () => {}, () => {});
    const id = studio.createLearning(png, "Outlines.png"), session = f.store.find("learn_sessions", id);
    f.store.commit(() => { session.instruction_proposals = "- Use light internal outlines.";
      session.messages.push({ role: "user", text: "Replace dark internal outlines with lighter ones." }); session.status = "ready"; });
    studio.applyLearning(id); await studio.pending;
    assert.equal(session.status, "complete"); assert.doesNotMatch(f.store.guide()!.text, /Use dark internal outlines/);
    assert.match(f.store.guide()!.text, /Use light internal outlines/);
    assert.equal(f.store.guide()!.rules?.find((r) => r.text === "Use dark internal outlines.")?.status, "superseded");
    assert.equal(f.store.guide()!.rules?.find((r) => r.text === "Use light internal outlines.")?.source.id, id);
    assert.match(original.text, /Use dark internal outlines/);
    const count = f.store.data.guides.length;
    studio.applyLearning(id); await studio.pending;
    assert.equal(f.store.data.guides.length, count); assert.equal(requests, 1);
    assert.equal((session.guide_rule_reviews as unknown[]).length, 1);
  } finally { f.close(); }
});

test("score-inferred additions retain the semantic conflict gate before atomic commit", async () => {
  const f = setup();
  try {
    const root = f.add(), final = f.add(root.id, "Quieter rock facets");
    const before = f.store.guide()!;
    const studio = new Studio(f.store, { async request(input) {
      if (JSON.stringify(input).includes("REVIEW REUSABLE GUIDE PREFERENCE"))
        return result(preferenceReviewResponse(input, { decision: "conflict", reason: "This contradicts the established drawing language.",
          citationText: "Draw crisp, deliberately constructed game assets: clear dark brown or near-black outer contours, finer interior seams, broad flat color shapes and selective stepped shading.", citationOrigin: "editable_guide" }));
      return scoreDeltaReply(f.store.data.feedback.at(-1)!, [{ kind: "add", text: "Remove every outline.",
        applies_to: "Outlines", evidence: [{ revision_id: final.id,
          visual_observation: "The final scored image has quiet facets." }] }], "New outline preference");
    } }, () => {}, () => {});
    studio.decide(final.id, "accepted", 7); await studio.pending;
    const feedback = f.store.data.feedback.at(-1)!;
    studio.learnFromScores(feedback.id); await studio.pending;
    assert.equal(f.store.guide()!.id, before.id);
    assert.equal(feedback.guide_learning_status, "completed_no_change");
    const runs = feedback.guide_learning_runs as Record<string, unknown>[];
    assert.equal(runs[0].score_delta_review_blocked, true);
    assert.equal((runs[0].rule_review_outcomes as Record<string, unknown>[])[0].decision, "conflict");
  } finally { f.close(); }
});

test("legacy full-section score responses cannot be accepted as score deltas", async () => {
  const f = setup();
  try {
    const root = f.add(), final = f.add(root.id, "Quieter rock facets");
    const before = f.store.guide()!;
    const copiedRules = Array.from({ length: 9 }, (_, index) => `- Copied guide rule ${index + 1} without score evidence.`).join("\n");
    const studio = new Studio(f.store, { async request() {
      return result({ no_change: false, summary: "Legacy response with one valid change and nine unsupported copied rules",
        learned_preferences: `- Keep rock facets crisp.\n${copiedRules}`,
        evidence: [{ preference: "- Keep rock facets crisp.", revision_ids: [final.id], observation: "The final rated image has quiet facets." }] });
    } }, () => {}, () => {});
    studio.decide(final.id, "accepted", 7); await studio.pending;
    studio.learnFromScores(f.store.data.feedback.at(-1)!.id); await studio.pending;
    assert.equal(f.store.guide()!.id, before.id);
    assert.equal(f.store.data.feedback.at(-1)!.guide_learning_status, "failed");
    const runs = f.store.data.feedback.at(-1)!.guide_learning_runs as Record<string, unknown>[];
    assert.match(String(runs[0].error), /frozen guide and selected revision/);
    assert.equal(runs[0].contract_version, "score-learning-delta/v1");
  } finally { f.close(); }
});
