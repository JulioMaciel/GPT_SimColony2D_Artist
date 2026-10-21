import fs from "node:fs";
import path from "node:path";
import { summarizeEvaluationCalls } from "./evaluation-provider";
import { directionConditions } from "./benchmark-preparation";

export function validateRatings(value: any, run: any) {
  if (value?.run_id !== run.id || value?.human_confirmed !== true || value?.source !== "human_gallery" || !Array.isArray(value.ratings) || !value.ratings.length)
    throw Error("Import actual human ratings exported from this benchmark gallery.");
  const metric = run.config?.control_metric;
  const seen = new Set<string>();
  return value.ratings.map((rating: any) => {
    const job = run.jobs.find((j: any) => j.id === rating.id && j.image_file);
    if (!job || seen.has(rating.id) || rating.image_sha256 !== job.image_sha256 || !Number.isInteger(rating.score) || rating.score < 1 || rating.score > 10 || typeof rating.note !== "string" ||
      metric && (!Number.isInteger(rating.direction_score) || rating.direction_score < 1 || rating.direction_score > 10))
      throw Error("A rating has an invalid image, hash, score or duplicate entry.");
    seen.add(rating.id);
    return { id: rating.id, image_sha256: rating.image_sha256, score: rating.score,
      ...(metric ? { direction_score: rating.direction_score } : {}),
      note: rating.note.slice(0, 4000), source: "human_gallery", imported_at: new Date().toISOString() };
  });
}
export function summarizeHumanRatings(run: any) {
  const ratings = new Map<string, any>((run.human_ratings || []).map((rating: any) => [rating.id, rating]));
  const conditions = run.config.conditions.map((condition: any) => {
    const scores = run.jobs.filter((job: any) => job.condition === condition.id).map((job: any) => ratings.get(job.id)?.score)
      .filter((score: unknown): score is number => typeof score === "number");
    return { condition: condition.id, count: scores.length, mean: scores.length ? scores.reduce((sum: number, score: number) => sum + score, 0) / scores.length : null,
      minimum: scores.length ? Math.min(...scores) : null, maximum: scores.length ? Math.max(...scores) : null };
  });
  const pairs = run.config.cases.flatMap((c: any) => Array.from({ length: run.config.repetitions }, (_, index) => {
    const repetition = index + 1;
    const jobs = run.jobs.filter((job: any) => job.case_id === c.id && job.repetition === repetition);
    const scores = Object.fromEntries(jobs.map((job: any) => [job.condition, ratings.get(job.id)?.score ?? null]));
    const complete = jobs.length === 2 && jobs.every((job: any) => ratings.has(job.id));
    const highest = complete ? Math.max(...Object.values(scores) as number[]) : null;
    const winners = complete ? jobs.filter((job: any) => scores[job.condition] === highest) : [];
    return { case_id: c.id, title: c.title, repetition, scores, preferred: !complete ? "unrated" : winners.length === 2 ? "tie" : winners[0].condition };
  }));
  const preferences: Record<string, number> = {};
  for (const pair of pairs) preferences[pair.preferred] = (preferences[pair.preferred] || 0) + 1;
  const notes = run.jobs.filter((job: any) => ratings.get(job.id)?.note.trim()).map((job: any) => ({ id: job.id, case_id: job.case_id, repetition: job.repetition,
    condition: job.condition, score: ratings.get(job.id).score, note: ratings.get(job.id).note }));
  return { conditions, pair_preferences: preferences, pairs, notes };
}
export function summarizeControlMetric(run: any) {
  const metric = run.config.control_metric;
  if (!metric) return null;
  const ratings = new Map<string, any>((run.human_ratings || []).map((rating: any) => [rating.id, rating]));
  const conditions = run.config.conditions.map((condition: any) => {
    const scores = run.jobs.filter((job: any) => job.condition === condition.id)
      .map((job: any) => ratings.get(job.id)?.direction_score)
      .filter((score: unknown): score is number => typeof score === "number");
    return { condition: condition.id, count: scores.length,
      mean: scores.length ? scores.reduce((sum: number, score: number) => sum + score, 0) / scores.length : null,
      minimum: scores.length ? Math.min(...scores) : null, maximum: scores.length ? Math.max(...scores) : null };
  });
  const pairs = run.config.cases.flatMap((c: any) => Array.from({ length: run.config.repetitions }, (_, index) => {
    const repetition = index + 1;
    const expected = directionConditions(run.config, c);
    const low = run.jobs.find((job: any) => job.case_id === c.id && job.repetition === repetition && job.condition === expected.lower);
    const high = run.jobs.find((job: any) => job.case_id === c.id && job.repetition === repetition && job.condition === expected.higher);
    const lowScore = low ? ratings.get(low.id)?.direction_score ?? null : null;
    const highScore = high ? ratings.get(high.id)?.direction_score ?? null : null;
    return { case_id: c.id, title: c.title, repetition, lower_condition: expected.lower, higher_condition: expected.higher,
      lower_score: lowScore, higher_score: highScore,
      result: lowScore === null || highScore === null ? "unrated" : lowScore < highScore ? "aligned" : lowScore === highScore ? "tied" : "reversed" };
  }));
  const results: Record<string, number> = {};
  for (const pair of pairs) results[pair.result] = (results[pair.result] || 0) + 1;
  return { label: metric.label, lower_condition: metric.lower_condition, higher_condition: metric.higher_condition, conditions, pairs, results };
}
const html = (text: unknown) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export function renderBenchmark(folder: string, run: any) {
  const metric = run.config.control_metric;
  const cases = run.config.cases.flatMap((c: any, caseIndex: number) => Array.from({ length: run.config.repetitions }, (_, index) => {
    const repetition = index + 1;
    let pair = run.jobs.filter((j: any) => j.case_id === c.id && j.repetition === repetition);
    // Balanced labels independent of condition and execution order.
    pair = [...pair].sort((a: any, b: any) => a.condition.localeCompare(b.condition));
    if ((caseIndex + repetition) % 2) pair.reverse();
    return `<section><h2>${html(c.title)} · repetition ${repetition}</h2>${pair[0]?.parent_file ? `<details><summary>Clean starting image</summary><img class="parent" src="${html(pair[0].parent_file)}" alt="Clean starting image"></details>` : ""}<div class="pair">${pair.map((j: any, i: number) => `<article data-id="${j.id}"><h3>Candidate ${i ? "B" : "A"}</h3>${j.image_file ? `<div class="canvas"><img src="${j.image_file}" alt="${html(c.title)} candidate ${i ? "B" : "A"}"></div><label>Overall drawing-style fit <select class="style-score" aria-label="Overall style rating ${j.id}"><option value="">Unrated</option>${Array.from({ length: 10 }, (_, n) => `<option value="${n + 1}">${n + 1}/10</option>`).join("")}</select></label>${metric ? `<label>${html(metric.label)} (1 = ${html(metric.lower_label || "Less")}, 10 = ${html(metric.higher_label || "More")}) <select class="direction-score" aria-label="${html(metric.label)} rating ${j.id}"><option value="">Unrated</option>${Array.from({ length: 10 }, (_, n) => `<option value="${n + 1}">${n + 1}/10</option>`).join("")}</select></label>` : ""}<label>Notes<textarea placeholder="What works or still needs correction?"></textarea></label>` : "<p>Awaiting generation</p>"}</article>`).join("")}</div></section>`;
  })).join("");
  const images = run.jobs.filter((j: any) => j.image_file).map((j: any) => ({ id: j.id, image_sha256: j.image_sha256 }));
  const scaleDescription = metric
    ? `Rate overall drawing-style fit separately from ${html(metric.label).toLowerCase()}. For that scale, 1 means ${html(metric.lower_label || "Less")} and 10 means ${html(metric.higher_label || "More")}; rate how clearly the image shows that property, not whether you like the result.`
    : "Rate the drawing style you want for future art.";
  fs.writeFileSync(path.join(folder, "gallery.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Blind art comparison</title><style>
body{font:16px/1.5 system-ui;background:#15191c;color:#eee;margin:28px}header{max-width:1000px}h1{font-size:30px}h2{font-size:22px}section{border-top:1px solid #4a5258;padding:24px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px}article{min-width:0}.canvas{overflow:auto;background:#080b0c;max-height:80vh}.canvas img{width:100%;height:auto;image-rendering:pixelated}.native .canvas img{width:auto;max-width:none}label{display:block;margin:12px 0}textarea{display:block;width:95%;height:70px}select,textarea,button{font:inherit;background:#252e33;color:white;border:1px solid #71818a;border-radius:5px;padding:8px}button{cursor:pointer}.toolbar{position:sticky;top:0;background:#15191ceF;padding:10px;z-index:2}.parent{max-width:100%;image-rendering:pixelated}.status{color:#b5d5be}@media(max-width:900px){.pair{grid-template-columns:1fr}}
</style><header><h1>Blind art comparison</h1><p>${run.config.cases.length} cases, repeated ${run.config.repetitions} times. Candidate labels hide which condition was used. ${scaleDescription} Use 1–3 for weak expression or fit, 4–6 for partial, 7–9 for clear or useful, and 10 for strong expression or fit.</p><p>Inspect object angles, wall side faces, crisp materials, ground seams and lighting. Leave uncertain judgments unrated. Ratings stay in this browser until you export them.</p></header><div class="toolbar"><button id="zoom">View native pixels</button> <button id="export">Export my ratings</button><label><input type="checkbox" id="confirm">These ratings are my own judgments.</label><span id="status" class="status"></span></div>${cases}<script>
const runId=${JSON.stringify(run.id)},images=${JSON.stringify(images)},storageKey='art-benchmark-'+runId;
const requiresDirection=${JSON.stringify(Boolean(metric))};
let saved={};try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{}
const articles=[...document.querySelectorAll('article[data-id]')].filter(a=>a.querySelector('select'));
for(const a of articles){const r=saved[a.dataset.id];if(r){a.querySelector('.style-score').value=r.score||'';const direction=a.querySelector('.direction-score');if(direction)direction.value=r.direction_score||'';a.querySelector('textarea').value=r.note||''}for(const field of a.querySelectorAll('select,textarea'))field.addEventListener('input',()=>{saved[a.dataset.id]={score:a.querySelector('.style-score').value,direction_score:a.querySelector('.direction-score')?.value||'',note:a.querySelector('textarea').value};localStorage.setItem(storageKey,JSON.stringify(saved));count()})}
function count(){document.querySelector('#status').textContent=articles.filter(a=>a.querySelector('.style-score').value).length+' of '+images.length+' style-rated'}count();
document.querySelector('#zoom').onclick=()=>{document.body.classList.toggle('native');document.querySelector('#zoom').textContent=document.body.classList.contains('native')?'Fit images':'View native pixels'};
document.querySelector('#export').onclick=()=>{if(!document.querySelector('#confirm').checked){document.querySelector('#status').textContent='Confirm that these ratings are your judgments before exporting.';return}if(requiresDirection&&articles.some(a=>a.querySelector('.style-score').value&&!a.querySelector('.direction-score').value)){document.querySelector('#status').textContent='Complete both style and direction ratings for each rated image before exporting.';return}const ratings=articles.filter(a=>a.querySelector('.style-score').value).map(a=>({...images.find(i=>i.id===a.dataset.id),score:Number(a.querySelector('.style-score').value),...(a.querySelector('.direction-score')?.value?{direction_score:Number(a.querySelector('.direction-score').value)}:{}),note:a.querySelector('textarea').value}));if(!ratings.length){document.querySelector('#status').textContent='Rate at least one image first.';return}const value={run_id:runId,source:'human_gallery',human_confirmed:true,created_at:new Date().toISOString(),ratings};const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='human-ratings-'+runId+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
</script></html>`);
}
export function summarizeBenchmark(folder: string, run: any) {
  const completed = run.jobs.filter((j: any) => j.image_file), ratings = run.human_ratings || [];
  const human = summarizeHumanRatings(run);
  const outcomes: Record<string, number> = {};
  for (const review of run.blind_reviews) {
    const preferred = review.response?.preferred;
    const imageId = review.label_key[preferred], condition = run.jobs.find((j: any) => j.id === imageId)?.condition || preferred || "invalid";
    outcomes[condition] = (outcomes[condition] || 0) + 1;
  }
  const correctionFidelity = run.config.comparison_type === "correction_fidelity";
  const modelFidelityReviews = correctionFidelity ? run.blind_reviews.map((review: any) => {
    const candidates = ["existing-path", "clean-crop-bounds"].map((condition) => {
      const item = run.jobs.find((job: any) => job.id === review.label_key?.A || job.id === review.label_key?.B);
      const label = item?.condition === condition ? (review.label_key?.A === item.id ? "A" : "B") :
        (run.jobs.find((job: any) => job.id === review.label_key?.A)?.condition === condition ? "A" : "B");
      const assessed = review.response?.candidates?.find((candidate: any) => candidate.label === label);
      return { condition, label, ...(assessed ? {
        marker_reproduction: assessed.marker_reproduction,
        required_change: assessed.required_change,
        matching_instances: assessed.matching_instances,
        unrelated_redraws: assessed.unrelated_redraws,
      } : {}) };
    });
    const preferredId = review.label_key?.[review.response?.preferred];
    return { case_id: review.pair_id, preferred_condition: run.jobs.find((job: any) => job.id === preferredId)?.condition || review.response?.preferred || "uncertain",
      reason: review.response?.reason || "", candidates };
  }) : undefined;
  const growth = run.growth_checks;
  const growthRequests = growth ? [...growth.first_gate_reviews, ...growth.duplicate_gate_reviews,
    ...(growth.score_learning?.run ? [growth.score_learning.run] : []), ...(growth.score_learning?.gate_reviews || [])] : [];
  const requests = [...completed, ...completed.flatMap((j: any) => j.correction_review?.assessments || []), ...run.blind_reviews, ...growthRequests];
  const accounting = run.request_accounting || summarizeEvaluationCalls({ limits: null, attempts: requests.map((r: any, index: number) => ({
    key: String(index), scope: "legacy_saved_record", kind: completed.includes(r) ? "images" : "text", created_at: r.created_at,
    status: r.status === "failed" ? "failed" : "completed", response_id: r.response_id || r.responseId, usage: r.usage, image_usage: r.image_usage,
  })) });
  const usage = { input_tokens: accounting.totals.responseUsage.inputTokens, output_tokens: accounting.totals.responseUsage.outputTokens };
  const summary = { completed_images: completed.length, maximum_paid_images: run.config.maximum_paid_images,
    independent_text_checks: accounting.text_calls, paid_image_calls: accounting.image_calls,
    request_accounting: accounting, model_pair_preferences: outcomes,
    ...(correctionFidelity ? { model_correction_fidelity: modelFidelityReviews } : {}),
    human_ratings_received: ratings.length, preference_evaluation_complete: run.jobs.length > 0 && ratings.length === run.jobs.length && completed.length === run.jobs.length,
    setup_parents: run.setup_parents || [], condition_measurements: run.condition_measurements || [],
    human_evaluation: human, control_direction: summarizeControlMetric(run),
    growth_checks: growth ? { first_save_new_versions: growth.first_save_new_versions, repeat_save_new_versions: growth.repeat_save_new_versions,
      duplicate_source_new_versions: growth.duplicate_source_new_versions, historical_score_learning: growth.score_learning?.outcome } : null,
    source_manifest_unchanged_since_preparation: run.source_manifest_unchanged_since_preparation ?? null,
    usage, image_usage: completed.map((j: any) => ({ id: j.id, usage: j.image_usage })), cost_usd: null };
  fs.writeFileSync(path.join(folder, "summary.json"), JSON.stringify(summary, null, 2));
  const sampleLimit = correctionFidelity
    ? "One paired draw per fixed case is a small directional proof; it does not estimate variability or establish broad superiority."
    : "Two repetitions per case expose variability but are too few to establish broad superiority.";
  const humanQueueStatus = correctionFidelity
    ? `Human correction judgments are pending. Use [human-review-queue.html](human-review-queue.html); no human ratings have been entered.`
    : "Human style preference remains unmeasured for unrated images. Use gallery.html to rate and export your judgments.";
  const fidelityDetails = correctionFidelity && modelFidelityReviews ? `\n## Blind model findings\n\nThese are model judgments, separate from the pending human review.\n\n${modelFidelityReviews.map((review: any) => `- **${review.case_id}:** model preferred ${review.preferred_condition}. ${review.candidates.map((candidate: any) => `${candidate.condition}: marker ${candidate.marker_reproduction?.status || "unavailable"}; required change ${candidate.required_change?.status || "unavailable"}; matching instances ${candidate.matching_instances?.status || "unavailable"}; unrelated redraws ${candidate.unrelated_redraws?.status || "unavailable"}`).join(". ")} Reason: ${review.reason}`).join("\n")}\n` : "";
  fs.writeFileSync(path.join(folder, "report.md"), `# Art benchmark\n\n${run.design}\n\nCompleted ${completed.length}/${run.config.maximum_paid_images} paid images and ${run.blind_reviews.length} blind pair comparisons.\n\nModel pair preferences: ${JSON.stringify(outcomes)}. These are evaluator judgments, not user scores. ${sampleLimit}\n\nHuman ratings received: ${ratings.length}/${run.jobs.length}. ${ratings.length > 0 && ratings.length === run.jobs.length ? "Actual imported ratings are recorded separately in benchmark.json." : humanQueueStatus}\n\n${fidelityDetails}\n${ratings.length ? `| Guide | Rated images | Mean human style score | Range |\n|---|---:|---:|---|\n${human.conditions.map((c: any) => `| ${c.condition} | ${c.count} | ${c.mean === null ? "Unrated" : c.mean.toFixed(2) + "/10"} | ${c.minimum ?? "—"}–${c.maximum ?? "—"} |`).join("\n")}\n\nPaired human choices inferred only from the user's numeric ratings: ${JSON.stringify(human.pair_preferences)}. These descriptive means and pair counts summarize this small sample; they do not isolate which visual trait caused a rating.\n\n${human.notes.length ? `Explicit human notes:\n\n${human.notes.map((n: any) => `- ${n.case_id}, repetition ${n.repetition}, ${n.condition}, ${n.score}/10: ${n.note}`).join("\n")}\n\n` : ""}` : ""}| Case | Repetition | Guide | Correction check | Human rating |\n|---|---:|---|---|---|\n${completed.map((j: any) => `| ${j.title} | ${j.repetition} | ${j.condition} | ${j.correction_review?.status || "No highlighted corrections"} | ${ratings.find((r: any) => r.id === j.id)?.score || "Unrated"} |`).join("\n")}\n\n${growth ? `Healthy expansion controls: a historically confirmed missing water preference created ${growth.first_save_new_versions} version; repeat save created ${growth.repeat_save_new_versions} with ${growth.repeat_extra_requests} extra requests; the same preference from another source created ${growth.duplicate_source_new_versions}. Learning from actual historical feedback (${growth.score_learning?.actual_human_score}/10) returned ${growth.score_learning?.outcome}. No new candidate received a fabricated rating.\n\n` : ""}Usage returned by the API: ${usage.input_tokens} input and ${usage.output_tokens} output tokens across ${accounting.totals.requestCount} recorded calls (${accounting.text_calls} text calls; ${accounting.image_calls} image calls, including follow-up and failed attempts). Image usage is retained as returned; dollar cost is unavailable.\n\nThe original library is checked for changes after the run. Unchanged since preparation: ${run.source_manifest_unchanged_since_preparation ?? "verification pending"}. All experiment images, frozen prompts, references, correction crops and raw review responses are retained in this folder. No generated candidate is treated as a kept image. Human benchmark ratings remain separate from production learning until explicitly incorporated.\n`);
  const controlDirection = summarizeControlMetric(run);


  if (controlDirection) {
    const reportFile = path.join(folder, "report.md");
    let report = fs.readFileSync(reportFile, "utf8").replace(/\n## Visible control direction[\s\S]*$/, "");
    report += `\n## Visible control direction\n\nThis score measures how clearly the named visual property appears, separately from overall style fit or preference.\n\n| Condition | Direction ratings | Mean expression | Range |\n|---|---:|---:|---:|\n${controlDirection.conditions.map((c: any) => `| ${c.condition} | ${c.count} | ${c.mean === null ? "Unrated" : c.mean.toFixed(2) + "/10"} | ${c.minimum ?? "—"}–${c.maximum ?? "—"} |`).join("\n")}\n\nPaired direction results: ${JSON.stringify(controlDirection.results)} (aligned, tied, reversed, or unrated). Small samples are descriptive and do not establish broad visual reliability.\n`;
    fs.writeFileSync(reportFile, report);
  }
  fs.appendFileSync(path.join(folder, "report.md"), `\n## Accounting coverage and rollout\n\nImage calls: ${accounting.image_calls}; text calls: ${accounting.text_calls}. Response usage recorded for ${accounting.totals.responseUsage.recordedRequests} calls; unavailable for ${accounting.totals.responseUsage.unavailableRequests}. Totals are recorded subtotals, not complete billing totals. Cache reads: ${accounting.totals.responseUsage.cacheReadTokens ?? "unavailable"}; cache writes: ${accounting.totals.responseUsage.cacheWriteTokens ?? "unavailable"}. Tool usage is kept in a separate scope.\n\nAcceptance: ${run.config.acceptance || "A separate acceptance decision is required before rollout."}\n\nNo automatic default or guide changes are made by this report.\n`);
  if (run.condition_measurements) fs.appendFileSync(path.join(folder, "report.md"), `\n## Per-condition request measurements\n\nSetup parents are included in total accounting above and excluded from this condition table. Cache fields overlap input tokens; do not add them again. Image-tool usage and dollar totals remain unavailable when the provider omits them.\n\n| Condition | Image calls | Text checks | Input | Output | Cache read | Cache write | Mean request seconds |\n|---|---:|---:|---:|---:|---:|---:|---:|\n${run.condition_measurements.map((c: any) => { const a = c.accounting, u = a.totals.responseUsage; return `| ${c.condition} | ${a.image_calls} | ${a.text_calls} | ${u.inputTokens ?? "unavailable"} | ${u.outputTokens ?? "unavailable"} | ${u.cacheReadTokens ?? "unavailable"} | ${u.cacheWriteTokens ?? "unavailable"} | ${c.mean_request_seconds?.toFixed(2) ?? "unavailable"} |`; }).join("\n")}\n\n## Frozen request audit\n\nText character counts exclude images, reference captions and wrappers and are not tokenizer counts. Exact correction-instruction matches are a structural check, not a judgment of correction coverage.\n\n| Case | Repetition | Condition | Text characters | Structure | Correction occurrences |\n|---|---:|---|---:|---|---|\n${run.jobs.map((j: any) => `| ${j.case_id} | ${j.repetition} | ${j.condition} | ${j.prompt_audit?.total_text_characters ?? "unavailable"} | ${j.prompt_audit?.structure_version ?? "legacy"} | ${JSON.stringify(j.prompt_audit?.correction_instruction_occurrences || [])} |`).join("\n")}\n`);
}
