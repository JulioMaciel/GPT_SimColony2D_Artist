import fs from "node:fs";
import { studioProfilePath } from "../src/main/app-paths";
import path from "node:path";
import assert from "node:assert/strict";
import { LibraryStore, atomicJson, hash, migrate, now } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { OpenAIProvider, inputText, inputImage, jsonObject } from "../src/main/provider";
import { correctionRequests } from "../src/main/prompts";
import { DEFAULT_WEIGHTS, MAIN_MODEL, IMAGE_MODEL } from "../src/shared/art";
import { renderBenchmark, validateRatings, summarizeBenchmark } from "./benchmark-report";
import { EvaluationProvider, EVALUATION_RUNTIME, summarizeEvaluationCalls, assertEvaluationOutput, snapshotEvaluationLibrary } from "./evaluation-provider";
import { validateArtConfiguration, conditionTargets, conditionPromptOptions, auditPreparedPrompt, measureWallPromptShare } from "./benchmark-preparation";
import { loadHistoricalComposer } from "./historical-composer";

const emit = (data: unknown) => process.stdout.write(JSON.stringify(data) + "\n");
export async function main({ app, safeStorage, nativeImage }: any) {
  const args = process.argv.slice(2);
  const configIndex = args.indexOf("--config"), outputIndex = args.indexOf("--output");
  const configFile = path.resolve(configIndex >= 0 ? args[configIndex + 1] : "tools/art-benchmark.config.json");
  const folder = path.resolve(outputIndex >= 0 ? args[outputIndex + 1] : "output/art-benchmark-2026-10-20");
  const configBytes = fs.readFileSync(configFile), config = JSON.parse(configBytes.toString());
  validateArtConfiguration(config);
  const profile = studioProfilePath(app);
  const settings = JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8"));
  const sourceFile = path.join(settings.libraryPath, "library.json"), sourceBytes = fs.readFileSync(sourceFile);
  const sourceData = migrate(JSON.parse(sourceBytes.toString()));
  const sourceGuide = [...sourceData.guides].reverse().find((g: any) => g.status === "applied" && g.scope === "global" && !g.scene_id);
  const wallAnchor = sourceData.references.find((reference: any) => reference.role === "Style anchor" &&
    reference.anchor_topic === "wall" && reference.active !== false);
  assertEvaluationOutput(settings.libraryPath, folder);
  const sourceHash = hash(sourceBytes), manifest = path.join(folder, "benchmark.json");
  const existingRun = fs.existsSync(manifest) ? JSON.parse(fs.readFileSync(manifest, "utf8")) : undefined;
  if (!existingRun && (config.comparison_type === "wall_learning" || config.comparison_type === "wall_learning_refinement") && !wallAnchor)
    throw Error("Save your selected clean wall crop as the active wall style anchor before preparing Step 10 Part B.");
  const historicalGuideIds = [...new Set<string>(config.conditions
    .map((condition: any) => condition.guide_id)
    .filter((id: unknown): id is string => typeof id === "string" && id.length > 0))];
  const historicalGuides = existingRun?.historical_guides || Object.fromEntries(historicalGuideIds.map((id: string) => {
    const guide = sourceData.guides.find((item: any) => item.id === id && item.status === "applied" && item.scope === "global" && !item.scene_id);
    assert.ok(guide, `The configured historical guide ${id} is not an applied global guide in the source library.`);
    return [id, { id, text: guide.text, sha256: hash(guide.text) }];
  }));
  const root = path.join(folder, "library"); fs.mkdirSync(root, { recursive: true });
  if (!fs.existsSync(manifest)) {
    snapshotEvaluationLibrary(sourceBytes, settings.libraryPath, root);
    atomicJson(manifest, { id: hash(configBytes + now()).slice(0, 20), created_at: now(), config,
      config_sha256: hash(configBytes), source_manifest_sha256: sourceHash, main_model: MAIN_MODEL, image_model: IMAGE_MODEL,
      evaluation_version: 1, runtime: EVALUATION_RUNTIME,
      limits: { images: config.maximum_paid_image_calls ?? config.maximum_paid_images, text: config.maximum_paid_text_calls ?? 0 },
      source_guide: sourceGuide, historical_guides: historicalGuides,
      jobs: [], blind_reviews: [], human_ratings: [],
      design: "Prepare paired conditions using only the inputs declared by the configuration. Alternating execution and blind-label order. No seed control. Same production composer/provider/medium image settings. Model assessments and actual human ratings are separate. No scores or Keep choices are written to the source library." });
  }
  const run = JSON.parse(fs.readFileSync(manifest, "utf8"));
  const paid = args.some((arg) => ["--run-paid", "--review-paid", "--growth-paid"].includes(arg));
  if (run.evaluation_version === 1) assert.equal(run.config_sha256, hash(configBytes), "Configuration changed; use a new output folder");
  else assert.ok(run.prepared && !paid, "Legacy runs support rating import and reporting only; prepare a new folder for paid execution");
  if (paid) {
    assert.equal(run.evaluation_version, 1, "Legacy runs are read-only for paid execution; prepare a new output folder");
    assert.deepEqual(run.runtime, EVALUATION_RUNTIME, "Runtime changed; prepare a new run");
  }
  const codec = {
    inspect(bytes: Buffer) { const image = nativeImage.createFromBuffer(bytes); if (image.isEmpty()) throw Error("Invalid PNG");
      return { ...image.getSize(), thumbnail: image.resize({ width: 480 }).toPNG() }; },
    crop(bytes: Buffer, rect: any) { return nativeImage.createFromBuffer(bytes).crop(rect).toPNG(); },
  };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  const save = () => {
    const calls = path.join(folder, "calls", "paid-calls.json");
    if (fs.existsSync(calls)) {
      const journal = JSON.parse(fs.readFileSync(calls, "utf8"));
      run.request_accounting = summarizeEvaluationCalls(journal);
      run.condition_measurements = config.conditions.map((condition: any) => {
        const scopes = new Set(run.jobs.filter((j: any) => j.condition === condition.id).map((j: any) => `generation:${j.id}`));
        const attempts = journal.attempts.filter((a: any) => scopes.has(a.scope));
        const complete = attempts.filter((a: any) => a.status === "completed");
        const ordered = [...complete].sort((a: any, b: any) => Date.parse(a.created_at) - Date.parse(b.created_at));
        const lastCompleted = complete.reduce((latest: number, attempt: any) => Math.max(latest, Date.parse(attempt.completed_at || attempt.created_at)), 0);
        return { condition: condition.id, accounting: summarizeEvaluationCalls({ ...journal, attempts }),
          mean_request_seconds: complete.length ? complete.reduce((sum: number, a: any) => sum + (Date.parse(a.completed_at) - Date.parse(a.created_at)) / 1000, 0) / complete.length : null,
          total_elapsed_seconds: ordered.length ? Math.max(0, lastCompleted - Date.parse(ordered[0].created_at)) / 1000 : null };
      });
    }
    if (config.comparison_type === "wall_learning") run.revised_prompt_wall_share = config.conditions.map((condition: any) => {
      const items = run.jobs.filter((item: any) => item.condition === condition.id && item.revised_prompt_wall_share);
      const values = items.map((item: any) => item.revised_prompt_wall_share.share).filter((value: any) => Number.isFinite(value));
      return { condition: condition.id, count: values.length,
        mean_share: values.length ? values.reduce((sum: number, value: number) => sum + value, 0) / values.length : null,
        items: items.map((item: any) => ({ case_id: item.case_id, measurement: item.revised_prompt_wall_share })) };
    });
    for (const item of run.jobs) item.prompt_audit = auditPreparedPrompt(store.find("jobs", item.job_id));
    atomicJson(manifest, run); renderBenchmark(folder, run); summarizeBenchmark(folder, run);
  };
  const needsKey = args.includes("--run-paid") || args.includes("--review-paid") || args.includes("--growth-paid");
  const key = needsKey ? process.env.OPENAI_API_KEY?.trim() || safeStorage.decryptString(fs.readFileSync(path.join(profile, "api-key.encrypted"))) : "";
  const evaluation = run.evaluation_version === 1 ? new EvaluationProvider(new OpenAIProvider(() => key || ""), path.join(folder, "calls"), run.limits) : undefined;
  const provider = (scope: string) => {
    if (!evaluation) throw Error("Prepare a new bounded evaluation before paid execution");
    return evaluation.scoped(scope);
  };
  const generate = async (item: any, setup = false) => {
    const job = store.find("jobs", item.job_id), generated = path.join(root, "jobs", job.id, "generated.png");
    if (!job.result_revision_id) {
      if (item.attempted_at && !fs.existsSync(generated)) throw Error(`Ambiguous previous paid attempt for ${item.id}; inspect before explicitly retrying in a new run`);
      item.attempted_at ||= now(); save(); emit({ event: "image_started", case: item.case_id, repetition: item.repetition, condition: item.condition });
      // Automatic children, when explicitly enabled, keep their arm's guide.
      for (const guide of (job.guide_snapshots || []) as any[]) store.saveGuide(guide.text, guide.scope, guide.scene_id || "", { benchmark_frozen_guide: guide.id });
      const studio = new Studio(store, provider(`${setup ? "setup-parent" : "generation"}:${item.id}`), () => {}, () => {}); studio.runJob(job.id); await studio.pending;
      if (!job.result_revision_id) throw Error(job.generation_error || "No saved image");
    }
    const revision = store.revision(job.result_revision_id), file = setup ? `${item.case_id}-parent.png` : `${item.id}.png`;
    if (!fs.existsSync(path.join(folder, file))) store.exportRevision(revision.id, path.join(folder, file));
    Object.assign(item, { state: "complete", image_file: file, image_sha256: revision.sha256, revision_id: revision.id,
      usage: job.usage, image_usage: job.image_usage, response_id: job.response_id,
      revised_prompt: job.revised_prompt,
      ...(config.comparison_type === "wall_learning" ? { revised_prompt_wall_share: measureWallPromptShare(job.revised_prompt || "") } : {}),
      checklist_size: (job.annotation_snapshots?.length || 0) + (job.control_requests?.length || 0),
      correction_review: job.correction_review,
      parent_file: job.parent_id ? `${item.case_id}-parent.png` : undefined });
    if (item.parent_file && !fs.existsSync(path.join(folder, item.parent_file))) fs.copyFileSync(job.references.find((r) => r.role === "Parent image")!.image_path, path.join(folder, item.parent_file));
    save(); emit({ event: "image_saved", case: item.case_id, repetition: item.repetition, condition: item.condition, correction_status: job.correction_review?.status });
  };

  try {
    const unavailable: any = { async request() { throw Error("Preparation cannot call the provider"); } };
    const currentPreparer = new Studio(store, unavailable, () => {}, () => {});
    const historical = new Map<string, ReturnType<typeof loadHistoricalComposer>>();
    for (const condition of config.conditions) if (condition.composer_ref)
      historical.set(condition.id, loadHistoricalComposer(condition.composer_ref, path.join(folder, "composers")));
    if (historical.size) {
      assert.equal(historical.size, 2, "Compare two explicit composer versions");
      assert.equal(new Set([...historical.values()].map((h) => h.provenance.control_contract_sha256)).size, 1,
        "A prompt-structure comparison must keep the numeric control compiler identical");
      run.composer_provenance = Object.fromEntries([...historical].map(([key, value]) => [key, value.provenance]));
    }
    const setupCases = config.cases.filter((c: any) => c.setup_parent);
    if (setupCases.length && !run.parents_prepared) {
      assert.ok(!run.setup_parents?.length, "Interrupted parent preparation requires inspection");
      run.setup_parents = [];
      store.saveGuide(run.source_guide.text, "global", "", { benchmark_setup: true });
      for (const c of setupCases) {
        const scene = store.createScene({ title: c.title, brief: c.brief, tags: ["benchmark", c.id], aspect: c.aspect });
        const job = currentPreparer.prepare({ sceneId: scene.id, parentId: "", targets: { ...DEFAULT_WEIGHTS, ...c.setup_parent.targets }, note: "", annotationIds: [] });
        run.setup_parents.push({ id: hash(`${run.id}:parent:${c.id}`).slice(0, 14), case_id: c.id, title: c.title,
          condition: "recorded_parent_setup", repetition: 0, job_id: job.id, scene_id: scene.id,
          targets: job.targets, prompt_sha256: hash(job.prompt), state: "prepared" });
      }
      run.parents_prepared = true; save();
    }
    if (args.includes("--run-paid")) for (const parent of run.setup_parents || []) await generate(parent, true);
    if ((run.setup_parents || []).some((parent: any) => !parent.image_file)) {
      emit({ event: "parents_prepared", setup_images: run.setup_parents.length, child_images: config.maximum_paid_images });
      save(); return;
    }
    if (!run.prepared) {
      assert.equal(run.jobs.length, 0, "Interrupted preparation requires inspection before rerunning");
      for (const [caseIndex, c] of config.cases.entries()) {
        const setup = run.setup_parents?.find((parent: any) => parent.case_id === c.id);
        const scene = setup ? store.scene(setup.scene_id) : c.scene_id ? store.scene(c.scene_id) : store.createScene({ title: c.title, brief: c.brief, tags: ["benchmark", c.id], aspect: c.aspect });
        for (let repetition = 1; repetition <= config.repetitions; repetition++) {
          const order = config.conditions.length === 1 ? [...config.conditions]
            : (caseIndex + repetition) % 2 ? [...config.conditions] : [...config.conditions].reverse();
          for (const condition of order) {
            const guideText = condition.guide_source === "active" ? run.source_guide?.text
              : condition.guide_id ? run.historical_guides?.[condition.guide_id]?.text
              : fs.readFileSync(path.resolve(condition.guide_file), "utf8");
            assert.equal(typeof guideText, "string", "An applied source guide is required");
            store.saveGuide(guideText, "global", "", { benchmark_condition: condition.id });
            if (condition.style_anchor_mode) {
              const originalAnchorActivity = new Map(sourceData.references.filter((reference: any) => reference.role === "Style anchor")
                .map((reference: any) => [reference.id, reference.active !== false]));
              store.commit((data: any) => {
                for (const reference of data.references) if (reference.role === "Style anchor")
                  reference.active = condition.style_anchor_mode === "active" && originalAnchorActivity.get(reference.id) === true;
              });
            }
            const parent = setup ? store.revision(setup.revision_id) : c.parent_id ? store.revision(c.parent_id) : undefined;
            const targets = conditionTargets(c, condition, parent);
            const captured = historical.get(condition.id);
            const preparer: Studio = captured ? new captured.Studio(store, unavailable, () => {}, () => {}) : currentPreparer;
            const job = preparer.prepare({ sceneId: scene.id, parentId: parent?.id || "", targets,
              note: c.note || "", annotationIds: c.annotation_ids || [], focusAnnotationId: c.focus_annotation_id,
              includeStyleChanges: c.include_style_changes === true,
              ...conditionPromptOptions(condition),
              ...(condition.image_treatment_experiment ? { imageTreatmentExperiment: condition.image_treatment_experiment } : {}) });
            if (captured && !job.prompt_structure && !job.generation_instructions)
              store.commit(() => { job.generation_instructions = captured.generationInstructions; });
            assert.ok(config.automatic_corrections === undefined || [0, 3].includes(config.automatic_corrections), "Choose zero or the production correction limit");
            if (config.automatic_corrections === 0 && job.automatic_correction)
              store.commit(() => { job.automatic_correction!.limit = 0; });
            const opaque = hash(`${run.id}:${c.id}:${repetition}:${condition.id}`).slice(0, 14);
            run.jobs.push({ id: opaque, case_id: c.id, title: c.title, repetition, condition: condition.id, job_id: job.id,
              guide_sha256: hash(guideText), prompt_sha256: hash(job.prompt),
              generation_strategy: job.generation_strategy || "edit",
              image_treatment_experiment: job.image_treatment_experiment || null,
              correction_check_policy: job.correction_check_policy?.mode || "dual",
              checklist_size: (job.annotation_snapshots?.length || 0) + (job.control_requests?.length || 0),
              composer_commit: captured?.provenance.commit || null,
              parent_targets: parent?.targets || null, effective_targets: job.targets,
              reference_hashes: job.references.map((r) => ({ role: r.role, sha256: r.sha256 })),
              correction_ids: job.annotation_snapshots?.map((a) => a.id), state: "prepared", human_rating: null });
          }
          const pair = run.jobs.filter((j: any) => j.case_id === c.id && j.repetition === repetition);
          if (config.comparison_type === "wall_learning") {
            const before = pair.find((item: any) => config.conditions.find((condition: any) => condition.id === item.condition)?.style_anchor_mode === "none");
            const after = pair.find((item: any) => config.conditions.find((condition: any) => condition.id === item.condition)?.style_anchor_mode === "active");
            assert.ok(before && after, "Both frozen wall benchmark conditions must be prepared");
            assert.deepEqual(before.reference_hashes.filter((reference: any) => reference.role !== "Style anchor"),
              after.reference_hashes.filter((reference: any) => reference.role !== "Style anchor"), "Only the guide and wall anchor may change between arms");
            assert.equal(before.reference_hashes.filter((reference: any) => reference.role === "Style anchor").length, 0,
              "The pre-Step-5 condition must not use a style anchor");
            assert.equal(after.reference_hashes.filter((reference: any) => reference.role === "Style anchor").length, 1,
              "The post-Step-5 condition must use the selected wall anchor");
            assert.deepEqual(before.correction_ids, after.correction_ids);
          } else if (pair.length === 2) {
            assert.deepEqual(pair[0].reference_hashes, pair[1].reference_hashes);
            assert.deepEqual(pair[0].correction_ids, pair[1].correction_ids);
          }
          if (historical.size && pair.length === 2 && config.comparison_type !== "wall_learning") {
            assert.equal(pair[0].guide_sha256, pair[1].guide_sha256);
            assert.deepEqual(pair[0].effective_targets, pair[1].effective_targets, "Composer conditions must use identical targets");
          }
          if (config.control_metric) {
            assert.equal(pair[0].guide_sha256, pair[1].guide_sha256, "Control conditions must share the same guide");
            const left = store.find("jobs", pair[0].job_id), right = store.find("jobs", pair[1].job_id);
            const changed = Object.keys(DEFAULT_WEIGHTS).filter((key) => left.targets[key] !== right.targets[key]);
            assert.deepEqual(changed, [config.control_metric.key], "A direction pair may vary only its named control");
          }
        }
      }
      run.prepared = true; save();
    }
    emit({ event: "prepared", images: run.jobs.length, completed: run.jobs.filter((j: any) => j.image_file).length });
    if (args.includes("--run-paid")) {
      for (const item of run.jobs) await generate(item);
    }
    if (args.includes("--review-paid")) {
      for (const c of config.cases) for (let repetition = 1; repetition <= config.repetitions; repetition++) {
        const pairId = `${c.id}-${repetition}`;
        if (run.blind_reviews.some((r: any) => r.pair_id === pairId)) continue;
        const pair = run.jobs.filter((j: any) => j.case_id === c.id && j.repetition === repetition);
        if (pair.some((j: any) => !j.image_file)) throw Error("Complete generation before blind review");
        const ordered = repetition % 2 ? pair : [...pair].reverse();
        const job = store.find("jobs", pair[0].job_id);
        const prompt = config.comparison_type === "correction_fidelity"
          ? `Blind correction-fidelity comparison. No image generation and no invented human ratings. Candidate A and Candidate B are the two edits for this case; do not infer which used a treatment from its label. Compare each candidate to the same clean Parent, explicit user correction, target-region guide and clean close-up.\nCase: ${c.id} — ${c.title}\nBrief: ${job.scene_snapshot.brief}\nCorrections: ${JSON.stringify(correctionRequests(job.annotation_snapshots || []))}\nReport these dimensions separately for each candidate: (1) marker reproduction — whether any colored locator/annotation mark appears in the edited result, with visible evidence; (2) required change — whether the requested wall geometry or rock-surface treatment is satisfied, unmet or uncertain; (3) matching-instance coverage — whether every instance included by the correction's wording is covered in the full scene, using partial/covered/missed/uncertain and evidence; (4) unrelated redraws — identify unrelated scene changes, or say none observed/uncertain with evidence. Inspect actual full-scene pixels as well as the highlighted detail. Do not treat a local crop improvement as proof of whole-scene coverage. Preserve ambiguity and distinguish what cannot be established. Then compare the candidates for correction fidelity only. Return JSON {candidates:[{label:"A"|"B",marker_reproduction:{status:"present"|"not_observed"|"uncertain",evidence:string},required_change:{status:"satisfied"|"partially_satisfied"|"unmet"|"uncertain",evidence:string},matching_instances:{status:"covered"|"partial"|"missed"|"uncertain",evidence:string},unrelated_redraws:{status:"none_observed"|"present"|"uncertain",evidence:string}}],preferred:"A"|"B"|"tie"|"uncertain",reason:string}. This is a model assessment, not a human rating.`
          : `Blind independent visual comparison. No image generation and no invented human ratings. Review clean candidates A and B against the same scene brief, explicit corrections and master drawing style.\nBrief: ${job.scene_snapshot.brief}\nCorrections: ${JSON.stringify(correctionRequests(job.annotation_snapshots || []))}\nCheck crisp simplified materials, cardinal prop and wall geometry with visible side faces, consistent orthographic camera/grid, natural ground without visible world-cell seams, restrained palette without lighting effects, preservation of unrelated content for refinement, and master drawing language. Constructed paving seams are allowed. Judge actual pixels, not intent. For each applicable criterion use satisfied, unmet or uncertain, with visible evidence. Small or ambiguous details are uncertain. A style preference is an evaluator judgment only. Return JSON {candidates:[{label:"A"|"B",criteria:[{criterion,status,evidence}],regressions:[]}],preferred:"A"|"B"|"tie"|"uncertain",reason:string}.`;
        const refs = job.references.filter((r) => /Master|Parent|Target region|Clean correction/i.test(r.role));
        const rawFile = path.join(folder, `${pairId}-blind-response.json`);
        const attempt = (run.review_attempts ||= {})[pairId];
        if (attempt && !fs.existsSync(rawFile)) throw Error(`An earlier blind review attempt for ${pairId} has no saved response. Inspect it before another paid call.`);
        run.review_attempts[pairId] ||= now(); save();
        const result = fs.existsSync(rawFile) ? JSON.parse(fs.readFileSync(rawFile, "utf8")) : await provider(`blind:${pairId}`).request([{ role: "user", content: [inputText(prompt), ...refs.flatMap((r) => [inputText(`${r.role}: ${r.title}`), inputImage(store.image(r.image_path))]),
          ...ordered.flatMap((item: any, i: number) => [inputText(`Candidate ${i ? "B" : "A"}`), inputImage(fs.readFileSync(path.join(folder, item.image_file)))]) ] }], { json: true, signal: new AbortController().signal });
        // Persist raw paid output before validating its structure.
        atomicJson(rawFile, { text: result.text, responseId: result.responseId, usage: result.usage });
        const review = { pair_id: pairId, created_at: now(), label_key: { A: ordered[0].id, B: ordered[1].id }, prompt,
          response_text: result.text, response_id: result.responseId, usage: result.usage, response: jsonObject(result.text) };
        run.blind_reviews.push(review); save(); emit({ event: "blind_review_saved", pair: pairId, preferred: review.response.preferred });
      }
    }
    if (args.includes("--growth-paid") && !run.growth_checks) {
      const original = migrate(JSON.parse(sourceBytes.toString()));
      const sessionId = "60c87f20e1675d45cc62d451e25b13f1";
      const historical = [...original.guides].reverse().find((g) => g.source_learning_session_id === sessionId);
      const session = store.find("learn_sessions", sessionId);
      assert.ok(historical, "Use a preference previously saved by the human user");
      // Legacy reference blocks can contain prose instead of the current catalog's preference bullets.
      const savedBlock = historical.text.split(`<!-- BEGIN REFERENCE LEARNING ${sessionId} -->`)[1];
      const endMarker = `<!-- END REFERENCE LEARNING ${sessionId} -->`;
      assert.ok(savedBlock?.includes(endMarker), "The original saved reference block must be complete");
      const savedPreference = savedBlock.split(endMarker)[0].replace(/^\s*### [^\n]*\r?\n/, "").trim();
      assert.equal(savedPreference, session.instruction_proposals.trim(), "The original saved reference block must confirm the exact preference");
      const full = fs.readFileSync(path.resolve("resources/ART_DIRECTION.md"), "utf8");
      const withheld = full.replace("restrained blue-green depth variation and a few subtle ripples. ", "");
      assert.notEqual(full, withheld);
      store.saveGuide(withheld, "global", "", { benchmark_control: "withheld previously confirmed water preference" });
      const studio = new Studio(store, provider("growth"), () => {}, () => {});
      const before = store.data.guides.length;
      studio.applyLearning(sessionId); await studio.pending;
      if (session.last_error) throw Error(session.last_error);
      const first = store.data.guides.length - before;
      const calls = ((session.guide_rule_reviews || []) as unknown[]).length;
      studio.applyLearning(sessionId); await studio.pending;
      const repeat = store.data.guides.length - before - first;
      assert.equal(repeat, 0); assert.equal(((session.guide_rule_reviews || []) as unknown[]).length, calls);
      // A different source proposes the same historically confirmed preference.
      const duplicateId = studio.createLearning(store.image(session.reference_path), "Previously confirmed water preference control");
      const duplicate = store.find("learn_sessions", duplicateId);
      store.commit(() => { duplicate.instruction_proposals = session.instruction_proposals;
        duplicate.messages = structuredClone(session.messages); duplicate.status = "ready"; duplicate.confirmed_source_session_id = sessionId; });
      const beforeDuplicate = store.data.guides.length;
      studio.applyLearning(duplicateId); await studio.pending;
      if (duplicate.last_error) throw Error(duplicate.last_error);
      const duplicateVersions = store.data.guides.length - beforeDuplicate;
      store.saveGuide(full, "global", "", { benchmark_control: "restore complete consolidated guide" });
      const feedback = [...original.feedback].reverse().find((f) => f.decision === "accepted" && f.score && original.revisions.find((r) => r.id === f.revision_id)?.parent_id);
      let learning: any = null;
      if (feedback) {
        const record = store.find("feedback", feedback.id);
        store.commit(() => { record.guide_learning_status = "pending"; });
        const guideBefore = store.data.guides.length;
        studio.reviewGuide("scene", record.id); await studio.pending;
        learning = { source_feedback_id: record.id, actual_human_score: record.score, outcome: record.guide_learning_status,
          error: record.guide_learning_error, new_guide_versions: store.data.guides.length - guideBefore,
          run: (record.guide_learning_runs as unknown[]).at(-1), gate_reviews: record.guide_rule_reviews || [] };
      }
      run.growth_checks = { previously_confirmed_source_session: sessionId,
        first_save_new_versions: first, repeat_save_new_versions: repeat, repeat_extra_requests: 0,
        duplicate_source_new_versions: duplicateVersions,
        first_gate_reviews: session.guide_rule_reviews || [], duplicate_gate_reviews: duplicate.guide_rule_reviews || [],
        score_learning: learning, used_new_candidate_ratings: false };
      save(); emit({ event: "growth_checks_saved", first_versions: first, repeat_versions: repeat, duplicate_versions: duplicateVersions, learning: learning?.outcome });
    }
    const ratingIndex = args.indexOf("--ratings");
    if (ratingIndex >= 0) {
      const bytes = fs.readFileSync(path.resolve(args[ratingIndex + 1]));
      const value = JSON.parse(bytes.toString());
      const ratings = validateRatings(value, run);
      const archivedFile = `human-ratings-source-${hash(bytes).slice(0, 16)}.json`;
      if (!fs.existsSync(path.join(folder, archivedFile))) fs.writeFileSync(path.join(folder, archivedFile), bytes, { flag: "wx" });
      run.human_ratings = ratings;
      run.human_rating_import = { source_file: archivedFile, source_sha256: hash(bytes), exported_at: value.created_at,
        imported_at: now(), human_confirmed: true };
      save();
    }
    save();
  } finally {
    store.close(); assert.equal(hash(fs.readFileSync(sourceFile)), sourceHash, "The active library must remain unchanged by the benchmark");
    run.source_manifest_verified_at = now();
    run.source_manifest_unchanged_since_preparation = sourceHash === run.source_manifest_sha256;
    save();
  }
}
