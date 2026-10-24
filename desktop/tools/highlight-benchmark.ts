import fs from "node:fs";
import { studioProfilePath } from "../src/main/app-paths";
import path from "node:path";
import assert from "node:assert/strict";
import { atomicJson, hash, now } from "../src/main/library";
import { withoutLearning } from "../src/shared/art";
import { prepareHighlightAnalysis } from "../src/main/highlight-analysis";
import { OpenAIProvider, jsonObject } from "../src/main/provider";
import { EvaluationProvider, EVALUATION_RUNTIME, describeEvaluationInput, summarizeEvaluationCalls, assertEvaluationOutput } from "./evaluation-provider";

export function validateHighlightConfiguration(config: any) {
  assert.ok(["overview", "guide"].includes(config.axis), "Compare overview detail or guide context separately");
  assert.equal(config.conditions?.length, 2);
  assert.ok(Number.isInteger(config.repetitions) && config.repetitions >= 2);
  assert.equal(config.limits.images, 0, "Highlight interpretation does not generate images");
  assert.equal(config.limits.text, config.cases.length * 2 * config.repetitions);
  assert.ok(config.limits.text <= 24, "Each pilot is capped at 24 text calls");
  assert.equal(new Set(config.cases.map((c: any) => c.id)).size, config.cases.length);
  assert.equal(new Set(config.conditions.map((c: any) => c.id)).size, 2);
  const [a, b] = config.conditions.map((c: any) => c.policy);
  assert.equal(a.version, 1); assert.equal(b.version, 1);
  assert.notEqual(a[config.axis], b[config.axis], "The selected condition must differ");
  assert.equal(a[config.axis === "overview" ? "guide" : "overview"], b[config.axis === "overview" ? "guide" : "overview"], "Vary exactly one policy axis");
}

export function validateHighlightRatings(value: any, run: any) {
  assert.ok(value?.run_id === run.id && value?.human_confirmed === true && value?.source === "human_gallery", "Import confirmed human judgments from this gallery");
  assert.ok(Array.isArray(value.ratings) && value.ratings.length, "Provide human ratings");
  const seen = new Set();
  return value.ratings.map((rating: any) => {
    const job = run.jobs.find((j: any) => j.id === rating.id && j.state === "completed");
    assert.ok(job && !seen.has(rating.id) && job.input_sha256 === rating.input_sha256 &&
      ["yes", "no", "uncertain"].includes(rating.verdict) && typeof rating.note === "string", "Invalid, duplicate, or mismatched human rating");
    seen.add(rating.id);
    return { id: rating.id, input_sha256: rating.input_sha256, verdict: rating.verdict, note: rating.note.slice(0, 4000), source: "human_gallery" };
  });
}

export async function main({ app, safeStorage, nativeImage }: any) {
  const args = process.argv.slice(2), index = args.indexOf("--output"), configIndex = args.indexOf("--config");
  assert.ok(index >= 0 && args[index + 1], "Choose an explicit evaluation output folder");
  const folder = path.resolve(args[index + 1]);
  const configBytes = fs.readFileSync(path.resolve(configIndex >= 0 ? args[configIndex + 1] : "tools/highlight-benchmark.config.json"));
  const config = JSON.parse(configBytes.toString()); validateHighlightConfiguration(config);
  const profile = studioProfilePath(app);
  const settings = JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8"));
  const sourceFile = path.join(settings.libraryPath, "library.json"), sourceBytes = fs.readFileSync(sourceFile);
  assertEvaluationOutput(settings.libraryPath, folder);
  const sourceHash = hash(sourceBytes), manifest = path.join(folder, "benchmark.json");
  fs.mkdirSync(folder, { recursive: true });
  if (!fs.existsSync(manifest)) {
    const source = JSON.parse(sourceBytes.toString());
    const guide = [...source.guides].reverse().find((g: any) => g.status === "applied" && g.scope === "global" && !g.scene_id);
    assert.ok(guide, "An approved source guide is required");
    const run: any = { id: hash(configBytes + now()).slice(0, 20), created_at: now(), runtime: EVALUATION_RUNTIME,
      source_manifest_sha256: sourceHash, config_sha256: hash(configBytes), config, guide, jobs: [], human_ratings: [],
      coverage_limits: "No saved creature artwork was selected. Synthetic comments are test instructions, never user preference or learning evidence. Interpretation only: no reusable-rule calls or image generation." };
    for (const [caseIndex, c] of config.cases.entries()) {
      const original = source.annotations.find((a: any) => a.id === c.annotation_id);
      assert.ok(original, `Missing source highlight ${c.id}`);
      const annotation = structuredClone(original);
      annotation.turns = c.scenario_comment ? [] : annotation.turns.filter((t: any) => t.role === "user");
      if (c.scenario_comment) annotation.comment = c.scenario_comment;
      const parent = fs.readFileSync(original.image_path), locator = fs.readFileSync(original.guide_path);
      assert.equal(hash(parent), original.image_hash, "Source PNG must match saved hash");
      const parentFile = `${c.id}-parent.png`, locatorFile = `${c.id}-locator.png`;
      fs.writeFileSync(path.join(folder, parentFile), parent); fs.writeFileSync(path.join(folder, locatorFile), locator);
      const contextGuide = withoutLearning(guide.text, `HIGHLIGHT LEARNING ${annotation.id}`);
      for (let repetition = 1; repetition <= config.repetitions; repetition++) {
        const conditions = (caseIndex + repetition) % 2 ? config.conditions : [...config.conditions].reverse();
        const pairs: any[] = [];
        for (const condition of conditions) {
          const prepared = prepareHighlightAnalysis({ annotation, scope: "global", guide: contextGuide, guideVersion: guide,
            parent, locator, policy: condition.policy, crop: (bytes, rect) => nativeImage.createFromBuffer(bytes).crop(rect).toPNG() });
          assert.ok(prepared.crop, `A valid close-up is required to compare ${c.id}`);
          const opaque = hash(`${run.id}:${c.id}:${repetition}:${condition.id}`).slice(0, 14);
          const images = [parentFile, locatorFile, `${c.id}-crop.png`];
          fs.writeFileSync(path.join(folder, images[2]), prepared.crop);
          let imageIndex = 0;
          const content = prepared.input[0].content.map((part) => "image_url" in part
            ? { type: "input_image", detail: part.detail, image_file: images[imageIndex++], sha256: [hash(parent), hash(locator), hash(prepared.crop!)][imageIndex - 1] }
            : part);
          const input = [{ role: "user", content }];
          const requestFile = `${opaque}.input.json`;
          atomicJson(path.join(folder, requestFile), { input, context: prepared.context });
          const item = { id: opaque, case_id: c.id, title: c.title, repetition, condition: condition.id, state: "prepared",
            scenario_comment: c.scenario_comment || null, original_comment: original.comment, source_annotation_id: original.id,
            input_file: requestFile, input_sha256: hash(fs.readFileSync(path.join(folder, requestFile))),
            effective_input_sha256: hash(JSON.stringify(describeEvaluationInput(prepared.input))),
            analysis_context: prepared.context, parent_file: parentFile, locator_file: locatorFile, crop_file: images[2] };
          run.jobs.push(item); pairs.push(item);
        }
        assert.deepEqual(pairs[0].analysis_context.images.close_up, pairs[1].analysis_context.images.close_up);
        if (config.axis === "overview") assert.deepEqual(pairs[0].analysis_context.guide, pairs[1].analysis_context.guide);
        else assert.deepEqual(pairs[0].analysis_context.images, pairs[1].analysis_context.images, "Guide experiments must retain identical images and detail");
        for (const item of pairs) item.treatment_applied = config.axis === "guide"
          ? pairs[0].analysis_context.guide.sent_characters !== pairs[1].analysis_context.guide.sent_characters
          : pairs[0].analysis_context.images.full_scene.detail !== pairs[1].analysis_context.images.full_scene.detail;
      }
    }
    atomicJson(manifest, run);
  }
  const run = JSON.parse(fs.readFileSync(manifest, "utf8"));
  assert.equal(run.config_sha256, hash(configBytes), "Configuration changed; use another folder");
  assert.deepEqual(run.runtime, EVALUATION_RUNTIME, "Runtime changed; use another folder");
  const key = args.includes("--run-paid") ? process.env.OPENAI_API_KEY?.trim() || safeStorage.decryptString(fs.readFileSync(path.join(profile, "api-key.encrypted"))) : "";
  const evaluation = new EvaluationProvider(new OpenAIProvider(() => key), path.join(folder, "calls"), run.config.limits);
  const save = () => {
    const journal = evaluation.snapshot();
    run.accounting = summarizeEvaluationCalls(journal);
    run.condition_measurements = run.config.conditions.map((condition: any) => {
      const ids = new Set(run.jobs.filter((j: any) => j.condition === condition.id).map((j: any) => j.id));
      const attempts = journal.attempts.filter((a: any) => ids.has(a.scope));
      const complete = attempts.filter((a: any) => a.status === "completed");
      return { condition: condition.id, accounting: summarizeEvaluationCalls({ ...journal, attempts }),
        mean_elapsed_seconds: complete.length ? complete.reduce((sum: number, a: any) => sum + (Date.parse(a.completed_at) - Date.parse(a.created_at)) / 1000, 0) / complete.length : null,
        clarification_responses: run.jobs.filter((j: any) => j.condition === condition.id && j.response?.status === "needs_clarification").length,
        changed_context_inputs: run.jobs.filter((j: any) => j.condition === condition.id && j.treatment_applied).length,
        full_guide_fallback_inputs: run.jobs.filter((j: any) => j.condition === condition.id && condition.policy.guide === "targeted" && j.analysis_context.guide.mode === "full-guide").length };
    });
    atomicJson(manifest, run);
    renderHighlightBenchmark(folder, run);
  };
  try {
    const ratingIndex = args.indexOf("--ratings");
    if (ratingIndex >= 0) {
      const bytes = fs.readFileSync(path.resolve(args[ratingIndex + 1]));
      run.human_ratings = validateHighlightRatings(JSON.parse(bytes.toString()), run);
      atomicJson(path.join(folder, `human-ratings-${hash(bytes).slice(0, 16)}.json`), JSON.parse(bytes.toString()));
    }
    if (args.includes("--run-paid")) for (const item of run.jobs) {
      if (item.state === "completed") continue;
      assert.equal(hash(fs.readFileSync(sourceFile)), sourceHash, "Source changed during evaluation");
      const bytes = fs.readFileSync(path.join(folder, item.input_file));
      assert.equal(hash(bytes), item.input_sha256, "Frozen highlight input changed");
      const frozen = JSON.parse(bytes.toString());
      const input = frozen.input.map((message: any) => ({ ...message, content: message.content.map((part: any) => {
        if (!part.image_file) return part;
        const image = fs.readFileSync(path.join(folder, part.image_file));
        assert.equal(hash(image), part.sha256, "Frozen highlight image changed");
        return { type: "input_image", image_url: `data:image/png;base64,${image.toString("base64")}`, detail: part.detail };
      }) }));
      assert.equal(hash(JSON.stringify(describeEvaluationInput(input))), item.effective_input_sha256, "Effective highlight input changed");
      console.log(JSON.stringify({ event: "highlight_started", case: item.case_id, repetition: item.repetition, condition: item.condition }));
      const result = await evaluation.scoped(item.id).request(input, { json: true, signal: new AbortController().signal });
      const value = jsonObject(result.text);
      assert.ok(["ready", "needs_clarification"].includes(String(value.status)), "Unusable highlight interpretation; inspect saved response");
      assert.ok(String(value.status === "ready" ? value.instruction || "" : value.clarification_question || "").trim(), "Missing instruction or clarification");
      Object.assign(item, { state: "completed", response: value, response_text: result.text, response_id: result.responseId, usage: result.usage });
      save();
    }
  } finally {
    run.source_manifest_unchanged_since_preparation = hash(fs.readFileSync(sourceFile)) === run.source_manifest_sha256;
    run.source_unchanged_during_run = hash(fs.readFileSync(sourceFile)) === sourceHash;
    save();
    assert.ok(run.source_unchanged_during_run, "Production library changed during evaluation");
  }
}

const escape = (value: unknown) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export function renderHighlightBenchmark(folder: string, run: any) {
  const verdict = run.human_ratings.some((r: any) => r.verdict === "no") ? "Blocked by a human-reported loss of intent or scope"
    : run.human_ratings.length !== run.jobs.length || run.human_ratings.some((r: any) => r.verdict === "uncertain")
      ? "Pending human review; no rollout" : "Pilot criteria met; broader coverage and an explicit default decision are still required";
  const sections = run.config.cases.flatMap((c: any, caseIndex: number) => Array.from({ length: run.config.repetitions }, (_, index) => {
    let pair = run.jobs.filter((j: any) => j.case_id === c.id && j.repetition === index + 1).sort((a: any, b: any) => a.condition.localeCompare(b.condition));
    if ((caseIndex + index) % 2) pair.reverse();
    return `<section><h2>${escape(c.title)} · repetition ${index + 1}</h2><p>${escape(pair[0]?.scenario_comment || pair[0]?.original_comment || "")}</p><details><summary>Inspect full scene, locator and close-up</summary><img src="${escape(pair[0]?.parent_file)}"><img src="${escape(pair[0]?.locator_file)}"><img src="${escape(pair[0]?.crop_file)}"></details><div class="pair">${pair.map((item: any, i: number) => `<article data-id="${item.id}" data-hash="${item.input_sha256}"><h3>Interpretation ${i ? "B" : "A"}</h3><pre>${escape(item.response_text || "Awaiting interpretation")}</pre><label>Preserves intent and scope <select><option value="">Unrated</option><option>yes</option><option>no</option><option>uncertain</option></select></label><textarea placeholder="Missing instances, scope changes, or uncertainty"></textarea></article>`).join("")}</div></section>`;
  }));
  fs.writeFileSync(path.join(folder, "gallery.html"), `<!doctype html><meta charset="utf-8"><title>Highlight interpretation review</title><style>body{font:16px system-ui;margin:32px;max-width:1500px}section{border-top:1px solid #bbb;padding:20px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:24px}pre{white-space:pre-wrap;font-size:14px}img{max-width:100%;display:block;margin:12px 0}textarea{width:95%;min-height:70px;display:block;margin-top:10px}</style><h1>Highlight interpretation review</h1><p>Rate the interpretations against the images and feedback. Conditions are hidden. Model wording alone does not prove that all matching instances were located. Ratings remain separate from learning.</p><p>${escape(run.config.acceptance)}</p><label><input id="confirm" type="checkbox">These are my own human judgments</label><button id="export">Export ratings</button>${sections.join("")}<script>const runId=${JSON.stringify(run.id)};const storage='highlight-review:'+runId;for(const a of document.querySelectorAll('article')){const old=JSON.parse(localStorage.getItem(storage+':'+a.dataset.id)||'null');if(old){a.querySelector('select').value=old.verdict;a.querySelector('textarea').value=old.note}a.oninput=()=>localStorage.setItem(storage+':'+a.dataset.id,JSON.stringify({verdict:a.querySelector('select').value,note:a.querySelector('textarea').value}))}document.querySelector('#export').onclick=()=>{if(!document.querySelector('#confirm').checked){alert('Confirm these are your own human judgments.');return}const ratings=Array.from(document.querySelectorAll('article')).map(a=>({id:a.dataset.id,input_sha256:a.dataset.hash,verdict:a.querySelector('select').value,note:a.querySelector('textarea').value}));if(ratings.some(r=>!r.verdict)){alert('Complete every rating before exporting.');return}const url=URL.createObjectURL(new Blob([JSON.stringify({run_id:runId,source:'human_gallery',human_confirmed:true,ratings},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='highlight-human-ratings.json';a.click();URL.revokeObjectURL(url)}</script>`);
  fs.writeFileSync(path.join(folder, "report.md"), `# Highlight ${run.config.axis === "guide" ? "guide-context" : "overview-detail"} pilot\n\nCompleted: ${run.jobs.filter((j: any) => j.state === "completed").length}/${run.jobs.length} interpretation calls.\n\nBudgets: ${run.config.limits.images} image calls and ${run.config.limits.text} text calls.\n\nAcceptance: ${run.config.acceptance}\n\nHuman ratings: ${run.human_ratings.length}. Decision: ${verdict}.\n\n${run.coverage_limits}\n\nSource unchanged during run: ${run.source_unchanged_during_run ?? "not run"}. Unchanged since preparation: ${run.source_manifest_unchanged_since_preparation ?? "pending"}.\n\nRecorded usage and cache coverage:\n\n\`\`\`json\n${JSON.stringify(run.accounting, null, 2)}\n\`\`\`\n`);
  if (run.condition_measurements) fs.appendFileSync(path.join(folder, "report.md"), `\n## Measured conditions\n\n| Condition | Calls | Input tokens | Output tokens | Cache reads | Cache writes | Mean seconds | Clarifications |\n|---|---:|---:|---:|---:|---:|---:|---:|\n${run.condition_measurements.map((c: any) => { const usage = c.accounting.totals.responseUsage; return `| ${c.condition} | ${c.accounting.text_calls} | ${usage.inputTokens ?? "unavailable"} | ${usage.outputTokens ?? "unavailable"} | ${usage.cacheReadTokens ?? "unavailable"} | ${usage.cacheWriteTokens ?? "unavailable"} | ${c.mean_elapsed_seconds?.toFixed(2) ?? "unavailable"} | ${c.clarification_responses} |`; }).join("\n")}\n\nCache fields overlap input totals and are not added again. Latency reflects this small run, including provider/environment variability. No dollar total or visual-reliability conclusion is inferred from these measurements. Full-guide fallbacks retain identical context and are not counted as reduced-context successes. Treatment/fallback counts are recorded per condition in benchmark.json.\n`);
}
