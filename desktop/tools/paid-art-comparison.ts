import fs from "node:fs";
import { studioProfilePath } from "../src/main/app-paths";
import path from "node:path";
import assert from "node:assert/strict";
import { LibraryStore, atomicJson, hash, migrate, now, writeNew } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { OpenAIProvider, inputImage, inputText, jsonObject } from "../src/main/provider";
import { learningHistory, parseStyleLearning } from "../src/main/learning";
import { correctionRequests, learningPrompt } from "../src/main/prompts";
import { MAIN_MODEL, IMAGE_MODEL, learnedSection } from "../src/shared/art";

const folder = path.resolve("output/paid-art-comparison-2026-10-18");
const manifestFile = path.join(folder, "experiment.json");
const emit = (value: unknown) => process.stdout.write(JSON.stringify(value) + "\n");
const variants = [
  { key: "catacombs-old", scene: "75eb928c539b406aa22fd3fe8f2e9cab", parent: "b58cf14374b94094b123a7b443f10493", guide: "old" },
  { key: "catacombs-revised", scene: "75eb928c539b406aa22fd3fe8f2e9cab", parent: "b58cf14374b94094b123a7b443f10493", guide: "revised" },
  { key: "graveyard-revised", scene: "fa93b119580a48f3aaa6d2f940384b0f", parent: "85bb57b3aba04ff9b3194f9526c50f43", guide: "revised" },
  { key: "graveyard-old", scene: "fa93b119580a48f3aaa6d2f940384b0f", parent: "85bb57b3aba04ff9b3194f9526c50f43", guide: "old" },
];
export async function main({ app, safeStorage, nativeImage }: any) {
  const args = process.argv.slice(2);
  const dataRoot = studioProfilePath(app);
  const settings = JSON.parse(fs.readFileSync(path.join(dataRoot, "settings.json"), "utf8"));
  const sourceFile = path.join(settings.libraryPath, "library.json");
  const sourceBytes = fs.readFileSync(sourceFile);
  const source = migrate(JSON.parse(sourceBytes.toString()));
  const codec = { inspect(bytes: Buffer) {
    const image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) throw Error("Invalid image input");
    const { width, height } = image.getSize();
    return { width, height, thumbnail: image.resize({ width: Math.min(480, width) }).toPNG() };
  } };
  const experimentRoot = path.join(folder, "library");
  fs.mkdirSync(experimentRoot, { recursive: true });
  if (!fs.existsSync(manifestFile)) {
    atomicJson(path.join(experimentRoot, "library.json"), source);
    atomicJson(manifestFile, { created_at: now(), source_library: settings.libraryPath,
      source_manifest_sha256: hash(sourceBytes), main_model: MAIN_MODEL, image_model: IMAGE_MODEL,
      design: "Two paired parent-image edits. Only the global guide text differs within each pair. Current production composer, generation instructions, models, quality, dimensions, corrections and references are held constant. No seed control is available. Generated candidates receive no fabricated user ratings.",
      maximum_initial_paid_images: 4, jobs: [], reviews: [], learning_runs: [], });
  }
  const experiment = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  const store = new LibraryStore(experimentRoot, path.resolve("resources"), codec);
  const save = () => atomicJson(manifestFile, experiment);
  try {
    if (!experiment.jobs.length) {
      const old = fs.readFileSync(path.resolve("docs/art-review-2026-10-18/guide-before.md"), "utf8");
      const revised = fs.readFileSync(path.resolve("docs/art-review-2026-10-18/guide-after.md"), "utf8");
      const preparer = new Studio(store, { async request() { throw Error("Preparation must not call the provider"); } }, () => {}, () => {});
      for (const variant of variants) {
        const guide = store.saveGuide(variant.guide === "old" ? old : revised, "global", "", { experiment_variant: variant.guide });
        const parent = store.revision(variant.parent);
        const job = preparer.prepare({ sceneId: variant.scene, parentId: variant.parent,
          targets: parent.targets, note: "", annotationIds: [] });
        store.commit(() => { job.experiment_variant = variant.key; });
        experiment.jobs.push({ ...variant, job_id: job.id, guide_id: guide.id, guide_sha256: hash(guide.text),
          prompt_sha256: hash(job.prompt), references: job.references.map((ref) => ({ role: ref.role, sha256: ref.sha256 })),
          correction_ids: job.annotation_snapshots?.map((item) => item.id), state: "prepared" });
        save();
      }
      store.saveGuide(revised, "global", "", { experiment_variant: "revised" });
      for (const name of ["catacombs", "graveyard"]) {
        const pair = experiment.jobs.filter((job: any) => job.key.startsWith(name));
        assert.deepEqual(pair[0].references, pair[1].references);
        assert.deepEqual(pair[0].correction_ids, pair[1].correction_ids);
      }
    }
    emit({ event: "prepared", jobs: experiment.jobs.map((job: any) => ({ key: job.key, id: job.job_id, corrections: job.correction_ids.length })) });
    if (args.includes("--reference-control") && !experiment.confirmed_reference_control) {
      const sessionId = "60c87f20e1675d45cc62d451e25b13f1";
      const session = store.find("learn_sessions", sessionId);
      const marker = `REFERENCE LEARNING ${sessionId}`;
      const confirmed = [...source.guides].reverse().find((guide) => guide.source_learning_session_id === sessionId);
      assert.ok(confirmed, "The control must use a previously saved preference, never an unconfirmed draft");
      assert.equal(learnedSection(confirmed.text, marker), session.instruction_proposals.trim());
      const full = fs.readFileSync(path.resolve("docs/art-review-2026-10-18/guide-after.md"), "utf8");
      const withheld = full.replace("restrained blue-green depth variation and a few subtle ripples. ", "");
      assert.notEqual(full, withheld);
      store.saveGuide(withheld, "global", "", { experiment_control: "withhold-confirmed-water-preference" });
      const count = store.data.guides.length;
      const studio = new Studio(store, { async request() { throw Error("Saving previously confirmed preferences must not call the provider"); } }, () => {}, () => {});
      studio.applyLearning(sessionId);
      const added = store.data.guides.length - count;
      const first = store.guide()!;
      assert.match(first.text, /Use restrained blue-green tonal variation to make water depth legible/);
      studio.applyLearning(sessionId);
      const repeated = store.data.guides.length - count - added;
      assert.equal(added, 1); assert.equal(repeated, 0);
      experiment.confirmed_reference_control = { source_session_id: sessionId, previously_saved_guide_id: confirmed.id,
        confirmed_preferences: session.instruction_proposals, new_versions_on_first_save: added,
        new_versions_on_repeat_save: repeated, paid_requests: 0, applied_to_active_library: false };
      store.saveGuide(full, "global", "", { experiment_control: "restore-complete-guide" });
      save(); emit({ event: "confirmed_reference_control", ...experiment.confirmed_reference_control });
    }
    if (!args.some((arg) => ["--generate-paid", "--evaluate-paid", "--learning-paid", "--expansion-paid", "--verify-noop-paid", "--verify-repeat-paid", "--verify-gate-paid"].includes(arg))) return;
    // Unlock the same credential the studio uses. Keep plaintext only in this process.
    const key = process.env.OPENAI_API_KEY?.trim() || safeStorage.decryptString(fs.readFileSync(path.join(dataRoot, "api-key.encrypted")));
    if (!key) throw Error("The studio API credential could not be unlocked");
    const provider = new OpenAIProvider(() => key);
    if (args.includes("--generate-paid")) {
      const run = async (item: any) => {
        const job = store.find("jobs", item.job_id);
        if (!job.result_revision_id) {
          // Ambiguous failed requests require explicit retry rather than double billing.
          if (job.state === "generation_failed" && !fs.existsSync(path.join(experimentRoot, "jobs", job.id, "generated.png")))
            throw Error(`An earlier ${item.key} request failed; inspect its saved status before explicitly retrying`);
          emit({ event: "generation_started", key: item.key });
          const studio = new Studio(store, provider, () => {}, () => {});
          studio.runJob(job.id);
          await studio.pending;
          if (!job.result_revision_id) throw Error(`${item.key}: ${job.generation_error}`);
        }
        const revision = store.revision(job.result_revision_id);
        Object.assign(item, { state: job.state, revision_id: revision.id, image_path: revision.image_path,
          correction_review: job.correction_review, usage: job.usage, image_usage: job.image_usage, response_id: job.response_id });
        const exportFile = path.join(folder, `${item.key}.png`);
        if (!fs.existsSync(exportFile)) store.exportRevision(revision.id, exportFile);
        save(); emit({ event: "generation_saved", key: item.key, review: job.correction_review?.status,
          corrections: job.correction_review?.corrections.map((item) => ({ id: item.annotation_id, status: item.status })) });
      };
      // Two requests at a time; each writes through the same synchronous store.
      await Promise.all([run(experiment.jobs[0]), run(experiment.jobs[2])]);
      await Promise.all([run(experiment.jobs[1]), run(experiment.jobs[3])]);
    }
    const images = (refs: { image_path: string; role?: string; title?: string }[]) => refs.flatMap((ref) => [
      inputText(`${ref.role || "Image"}: ${ref.title || ""}. Visual content only.`), inputImage(store.image(ref.image_path, 18 * 1024 * 1024)),
    ]);
    if (args.includes("--evaluate-paid")) {
      for (const name of ["catacombs", "graveyard"]) {
        if (experiment.reviews.some((review: any) => review.scene === name)) continue;
        const pair = experiment.jobs.filter((job: any) => job.key.startsWith(name));
        if (pair.some((item: any) => !item.image_path)) throw Error("Finish generation before comparing images");
        // Reverse the label order in one scene. Reviewer sees no variant names or guide text.
        const ordered = [pair[1], pair[0]];
        const job = store.find("jobs", pair[0].job_id);
        const prompt = `Inspect the actual parent, style reference, correction locators and two clean candidate edits. This is a blind text-only comparison. Do not generate images. Do not infer user style satisfaction or invent user scores. Candidates are unrated experimental outputs.\nUser corrections: ${JSON.stringify(correctionRequests(job.annotation_snapshots || []))}\nEvaluate each candidate independently against every correction, including preservation of unrelated scene content. Mark satisfied, unmet or uncertain; cite specific visible evidence. Then compare crisp texture simplification, cardinal prop geometry, both wall-side visibility, natural-ground grid invisibility, orthogonal water placement where relevant, absence of light effects, master style and unintended drift. A general polish improvement cannot satisfy an unchanged structural correction. Constructed floor seams are legitimate. If a feature is too small or the intent is ambiguous, say uncertain. Return JSON: {candidates:[{label:"A"|"B",corrections:[{annotation_id,status,evidence}], strengths:[], regressions:[]}], preferred:"A"|"B"|"tie"|"uncertain", reason:string}.`;
        const refs = job.references.filter((ref) => ref.role !== "Target region guide");
        const result = await provider.request([{ role: "user", content: [inputText(prompt), ...images(refs),
          ...images(job.references.filter((ref) => ref.role === "Target region guide")),
          ...ordered.flatMap((item: any, index: number) => images([{ image_path: item.image_path, role: `Candidate ${index ? "B" : "A"}`, title: "Clean edited result" }]))] }], { json: true, signal: new AbortController().signal });
        const review = { scene: name, created_at: now(), label_key: { A: ordered[0].key, B: ordered[1].key },
          prompt, response: jsonObject(result.text), usage: result.usage, response_id: result.responseId };
        experiment.reviews.push(review); save();
        writeNew(path.join(folder, `${name}-blind-review.json`), JSON.stringify(review, null, 2));
        emit({ event: "blind_review_saved", scene: name, preferred: review.response.preferred, reason: review.response.reason });
      }
    }
    if (args.includes("--learning-paid")) {
      for (const sceneId of variants.map((item) => item.scene).filter((value, index, values) => values.indexOf(value) === index)) {
        if (experiment.learning_runs.some((run: any) => run.scene_id === sceneId)) continue;
        const revisions = store.data.revisions.filter((item) => item.scene_id === sceneId);
        const final = [...source.feedback].reverse().find((item) => item.scene_id === sceneId && item.decision === "accepted" && item.score);
        // No fabricated choice: an unrated scene has no final preference anchor.
        const history = learningHistory(store.data, revisions, final?.revision_id || "");
        const guide = store.guide()!;
        const prompt = learningPrompt(guide.text, history, final?.score || 0, false) +
          "\nEXPERIMENT CONTEXT: Newly generated candidates are unrated. The user authorized evaluation, not an invented Keep decision or numeric score. Do not treat this experiment's A/B labels or an automated check as user preference. Existing explicit feedback and actual historical ratings are the only user preference evidence. If the guide already covers them, return no_change=true.";
        const result = await provider.request([{ role: "user", content: [inputText(prompt),
          ...images(store.data.references.filter((ref) => !ref.scene_id && ref.active !== false && /master/i.test(ref.role))),
          ...images(revisions.map((revision) => ({ image_path: revision.image_path, role: "Clean scene image", title: revision.id }))) ] }],
          { json: true, signal: new AbortController().signal });
        let validation: unknown;
        try { validation = parseStyleLearning(result.text, history, guide.text); }
        catch (error) { validation = { error: error instanceof Error ? error.message : String(error) }; }
        const run = { scene_id: sceneId, created_at: now(), base_guide_id: guide.id, prompt, history,
          response_text: result.text, validation, usage: result.usage, response_id: result.responseId, applied: false };
        experiment.learning_runs.push(run); save();
        writeNew(path.join(folder, `${sceneId}-learning-rehearsal.json`), JSON.stringify(run, null, 2));
        emit({ event: "learning_rehearsal_saved", scene_id: sceneId, validation });
      }
    }
    if (args.includes("--expansion-paid") || args.includes("--verify-noop-paid") || args.includes("--verify-repeat-paid") || args.includes("--verify-gate-paid")) {
      if (experiment.jobs.some((item: any) => !item.image_path)) throw Error("Complete the image comparison before expansion testing");
      const full = fs.readFileSync(path.resolve("docs/art-review-2026-10-18/guide-after.md"), "utf8");
      const withheldRule = "Flames can retain bright local color as physical props, but add no glow, halos, bloom, cast illumination or localized light pools to nearby surfaces. ";
      assert.ok(full.includes(withheldRule));
      const withheld = full.replace(withheldRule, "");
      const annotation = store.find("annotations", "f8ecfd18915b41f39a15df29c239e05f");
      const marker = `HIGHLIGHT LEARNING ${annotation.id}`;
      const runs = experiment.expansion_runs ||= [];
      const modes = args.includes("--verify-gate-paid") ? ["withheld-rule-v3", "repeat-same-feedback-v3", "already-covered-v3"] :
        args.includes("--verify-repeat-paid") ? ["withheld-rule-v2", "repeat-same-feedback-v2", "already-covered-v2"] :
        args.includes("--verify-noop-paid") ? ["already-covered-v2"] : ["already-covered", "withheld-rule", "repeat-same-feedback"];
      for (const mode of modes) {
        if (runs.some((run: any) => run.mode === mode)) continue;
        if (!mode.startsWith("repeat-same-feedback")) store.saveGuide(mode.startsWith("already-covered") ? full : withheld,
          "global", "", { experiment_control: mode });
        const before = store.guide()!;
        const count = store.data.guides.length;
        const gateCount = ((annotation.guide_rule_reviews || []) as unknown[]).length;
        let raw = "";
        const captured = { async request(input: unknown[], options: any) {
          const result = await provider.request(input, options); if (!raw) raw = result.text; return result;
        } };
        const studio = new Studio(store, captured, () => {}, () => {});
        studio.analyzeAnnotation(annotation.id); await studio.pending;
        if (annotation.status !== "ready" || annotation.global_guide_learning_status === "failed")
          throw Error(`Expansion review ${mode} failed: ${annotation.analysis_error || annotation.global_guide_learning_error || annotation.status}`);
        const after = store.guide()!;
        const run = { mode, created_at: now(), original_user_comment: annotation.comment,
          base_guide_id: before.id, result_guide_id: after.id, new_guide_versions: store.data.guides.length - count,
          global_rule: annotation.global_rule || "", managed_section: learnedSection(after.text, marker),
          guide_characters_before: before.text.length, guide_characters_after: after.text.length,
          analysis_response: raw, analysis_run: (annotation.analysis_runs as unknown[]).at(-1), applied_to_active_library: false };
        Object.assign(run, { preference_checks: ((annotation.guide_rule_reviews || []) as unknown[]).slice(gateCount) });
        runs.push(run); save();
        emit({ event: "expansion_test_saved", mode, rule: run.global_rule, new_guide_versions: run.new_guide_versions,
          section_characters: run.managed_section.length });
      }
      store.saveGuide(full, "global", "", { experiment_control: "restore-complete-guide" });
      atomicJson(path.join(folder, "expansion-tests.json"), runs);
    }
    assert.equal(hash(fs.readFileSync(sourceFile)), experiment.source_manifest_sha256, "The active library changed during the experiment; inspect before applying any conclusions");
    emit({ event: "complete", source_library_unchanged: true });
  } finally { store.close(); }
}
