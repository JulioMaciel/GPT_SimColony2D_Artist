import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const safeId = (value) => String(value).normalize("NFKD").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "evaluation";
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const inlineJson = (value) => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (char) => ({ "<": "\\u003c", ">": "\\u003e", "&": "\\u0026", "\u2028": "\\u2028", "\u2029": "\\u2029" })[char]);
const inside = (root, file) => { const relative = path.relative(root, file); return relative && !relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative); };

export function prepareUnifiedReview(inputs, output) {
  const destination = path.resolve(output);
  const sources = [];
  const addFile = (file) => {
    const absolute = path.resolve(file);
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) return;
    if (!["benchmark.json", "review.json"].includes(path.basename(absolute))) return;
    if (!sources.some((source) => source.file === absolute)) sources.push({ file: absolute, root: path.dirname(absolute) });
  };
  const discover = (input) => {
    const absolute = path.resolve(input);
    if (!fs.existsSync(absolute)) throw Error(`Evaluation source does not exist: ${absolute}`);
    const info = fs.statSync(absolute);
    if (info.isFile()) { addFile(absolute); return; }
    for (const name of ["benchmark.json", "review.json"]) addFile(path.join(absolute, name));
    for (const child of fs.readdirSync(absolute, { withFileTypes: true }))
      if (child.isDirectory() && !child.name.startsWith(".")) discover(path.join(absolute, child.name));
  };
  for (const input of inputs) discover(input);
  if (!sources.length) throw Error("No benchmark.json or review.json inputs were found.");
  for (const source of sources) {
    if (destination === source.root || inside(source.root, destination))
      throw Error("Choose an output folder outside every evaluation source folder.");
  }
  if (fs.existsSync(destination)) throw Error("The output folder already exists; choose a new folder so saved review data is preserved.");

  const mediaDirectory = path.join(destination, "assets");
  fs.mkdirSync(mediaDirectory, { recursive: true });
  const copied = new Map();
  function copyMedia(source, relative, expectedHash) {
    if (typeof relative !== "string" || !relative.trim()) return "";
    const absolute = path.resolve(source.root, relative);
    if (!inside(source.root, absolute) || !fs.existsSync(absolute)) throw Error(`Missing or unsafe saved evidence file: ${relative}`);
    const bytes = fs.readFileSync(absolute);
    if (bytes.length < 8 || !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
      throw Error(`Saved review evidence is not a PNG: ${relative}`);
    const digest = sha256(bytes);
    if (expectedHash && digest !== expectedHash) throw Error(`Saved evidence hash does not match its manifest: ${relative}`);
    const key = `${source.file}:${relative}`;
    if (copied.has(key)) return copied.get(key);
    const name = `${safeId(path.basename(source.root))}-${digest.slice(0, 16)}.png`;
    const target = path.join(mediaDirectory, name);
    if (fs.existsSync(target)) {
      if (sha256(fs.readFileSync(target)) !== digest) throw Error(`Unified review media name collision: ${name}`);
    } else fs.writeFileSync(target, bytes, { flag: "wx" });
    copied.set(key, `assets/${name}`);
    return `assets/${name}`;
  }

  const items = [];
  const sourceRecords = [];
  for (const source of sources) {
    const bytes = fs.readFileSync(source.file);
    const sourceHash = sha256(bytes);
    const data = JSON.parse(bytes.toString("utf8"));
    const sourceId = safeId(`${path.basename(path.dirname(source.root))}-${path.basename(source.root)}`);
    sourceRecords.push({ id: sourceId, file: source.file, sha256: sourceHash, type: path.basename(source.file) });
    if (path.basename(source.file) === "review.json") {
      for (const dispute of data.disputes || []) for (const [index, correction] of (dispute.corrections || []).entries()) {
        const key = `${sourceId}:dispute:${dispute.job_id}:${dispute.review_id}:${index}`;
        items.push({ id: key, kind: "dispute", source: path.basename(source.root), eligibleForSkip: !!dispute.eligible_for_skip,
          note: dispute.note || "", parent: copyMedia(source, dispute.images?.parent), result: copyMedia(source, dispute.images?.result),
          comment: correction.annotation?.comment || "", instruction: correction.annotation?.instruction || "",
          overview: correction.overview || {}, detail: correction.detail || {}, correctionIndex: index + 1,
          stableHash: sha256(Buffer.from(JSON.stringify({ sourceHash, job: dispute.job_id, review: dispute.review_id, index, comment: correction.annotation?.comment || "" }))) });
      }
      continue;
    }

    const isTextReview = Array.isArray(data.jobs) && data.jobs.some((job) => job.response_text !== undefined || job.response !== undefined && !job.image_file && job.parent_file);
    const caseMap = new Map((data.config?.cases || []).map((item) => [item.id, item]));
    const groups = new Map();
    for (const job of data.jobs || []) {
      if (isTextReview ? !(job.response_text || job.response) : !job.image_file) continue;
      const key = `${job.case_id || "case"}:${job.repetition || 1}`;
      const group = groups.get(key) || [];
      group.push(job);
      groups.set(key, group);
    }
    for (const [groupKey, group] of groups) {
      if (group.length < 2) continue;
      const ordered = [...group].sort((a, b) => String(a.condition).localeCompare(String(b.condition)));
      if (items.length % 2) ordered.reverse();
      const [first, second] = ordered;
      const testCase = caseMap.get(first.case_id) || {};
      const key = `${sourceId}:${isTextReview ? "interpretation" : "image"}:${groupKey}`;
      if (isTextReview) {
        const context = (job) => ({
          response: job.response || {}, text: job.response_text || "", status: job.state || "saved",
        });
        items.push({ id: key, kind: "text-pair", source: data.config?.name || path.basename(source.root), title: testCase.title || first.title || groupKey,
          repetition: first.repetition || 1, scenario: first.scenario_comment || first.original_comment || "",
          parent: copyMedia(source, first.parent_file), locator: copyMedia(source, first.locator_file), crop: copyMedia(source, first.crop_file),
          a: context(first), b: context(second), aCondition: first.condition, bCondition: second.condition,
          stableHash: sha256(Buffer.from(JSON.stringify({ sourceHash, groupKey, first: first.input_sha256 || first.effective_input_sha256, second: second.input_sha256 || second.effective_input_sha256 }))) });
      } else {
        const images = (job) => ({ file: copyMedia(source, job.image_file, job.image_sha256), condition: job.condition });
        const control = data.config?.control_metric || null;
        const direction = testCase.direction || control;
        const expect = (condition) => direction ? condition === direction.lower_condition ? direction.lower_label || "Lower" : condition === direction.higher_condition ? direction.higher_label || "Higher" : "" : "";
        items.push({ id: key, kind: "image-pair", source: data.config?.name || path.basename(source.root), title: testCase.title || first.title || groupKey,
          repetition: first.repetition || 1, control: control?.label || "", parent: copyMedia(source, first.parent_file || second.parent_file),
          a: images(first), b: images(second), aExpectation: expect(first.condition), bExpectation: expect(second.condition),
          stableHash: sha256(Buffer.from(JSON.stringify({ sourceHash, groupKey, first: first.image_sha256, second: second.image_sha256 }))) });
      }
    }
  }
  if (!items.length) throw Error("The selected evaluation sources contain no complete comparison pairs or saved disputes.");
  const reviewId = sha256(Buffer.from(sourceRecords.map((source) => source.sha256).sort().join("\n"))).slice(0, 20);
  const manifest = { version: 1, id: reviewId, created_at: new Date().toISOString(), sources: sourceRecords,
    item_count: items.length, media_count: copied.size, items };
  fs.writeFileSync(path.join(destination, "review.json"), JSON.stringify(manifest, null, 2));
  fs.writeFileSync(path.join(destination, "review.html"), renderHtml(manifest));
  return { output: destination, items: items.length, media: copied.size, sources: sources.length, reviewId };
}

function renderHtml(manifest) {
  const data = inlineJson(manifest);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unified art evaluation review</title>
<style>
:root{color-scheme:dark;--bg:#141a16;--panel:#1c241e;--line:#3b4738;--text:#e2e5d7;--muted:#a1ad98;--accent:#d5bb82;--warm:#363125}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 "Segoe UI",system-ui,sans-serif}button,input,select,textarea{font:inherit}button{padding:9px 13px;border:1px solid var(--line);border-radius:5px;background:#252f27;color:var(--text);cursor:pointer}button:hover:not(:disabled){border-color:var(--accent)}button:disabled{opacity:.45;cursor:not-allowed}.app{max-width:1580px;margin:0 auto;padding:22px 28px 34px}.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:4px 0 16px;border-bottom:1px solid var(--line)}h1{font:28px Georgia,serif;margin:0;color:#e7dcc1}.subtitle{margin:5px 0 0;color:var(--muted);font-size:12px}.top-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.confirm{display:flex;align-items:center;gap:8px;color:#d4c79f;font-size:11px}.primary{background:#715f3d;border-color:#9a845a;color:#fff2d6}.progress{display:flex;align-items:center;gap:14px;margin:16px 0;color:var(--muted);font-size:11px}.progress-bar{height:5px;flex:1;background:#29332a;border-radius:5px;overflow:hidden}.progress-bar i{display:block;height:100%;background:var(--accent);width:0;transition:width .2s}.queue{display:flex;gap:6px;overflow:auto;padding:4px 0 15px}.queue button{flex:0 0 36px;width:36px;height:34px;padding:0;font-size:10px}.queue button.current{border-color:var(--accent);color:var(--accent)}.queue button.done{background:#394431}.card{border:1px solid var(--line);background:var(--panel);border-radius:8px;padding:20px;min-height:65vh}.card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;margin-bottom:14px}.card-head h2{font:22px Georgia,serif;margin:0 0 5px}.eyebrow{font-size:9px;letter-spacing:1.5px;text-transform:uppercase;color:#a3ae8f}.context{padding:12px 14px;margin:12px 0 17px;border-left:2px solid #85774d;background:#292a20;color:#d5ceb1;font-size:12px;white-space:pre-wrap}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.candidate{min-width:0;border:1px solid #394438;border-radius:6px;padding:13px;background:#171f19}.candidate h3{margin:0 0 9px;color:var(--accent);font:16px Georgia,serif}.image-scroll{overflow:auto;max-height:64vh;background:#101512;border:1px solid #303a31;border-radius:4px;overscroll-behavior:contain}.image-scroll img{display:block;width:auto;height:auto;max-width:none;image-rendering:pixelated}.image-tools{display:flex;align-items:center;gap:8px;margin:8px 0;color:var(--muted);font-size:10px}.image-tools button{padding:4px 8px;font-size:10px}.rating{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:13px}.rating label,.dispute-verdict label{display:flex;flex-direction:column;gap:5px;color:var(--muted);font-size:10px}.rating select,.dispute-verdict select,.rating textarea,.dispute-verdict textarea{width:100%;padding:8px;border:1px solid #3c473a;border-radius:4px;background:#111712;color:var(--text)}textarea{resize:vertical;min-height:66px}.rating .wide{grid-column:1/-1}.text-answer{font-size:12px;white-space:pre-wrap;max-height:42vh;overflow:auto;color:#d0d7c7}.comparison-details{margin-top:14px}.comparison-details summary{cursor:pointer;color:var(--accent);font-size:11px}.comparison-details .pair{margin-top:12px}.dispute-images{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.dispute-images h3{margin:0 0 8px;font:15px Georgia,serif;color:var(--accent)}.dispute-verdict{display:grid;grid-template-columns:minmax(180px,.5fr) minmax(0,1fr);gap:12px;margin-top:17px;padding:15px;border:1px solid #474e39;border-radius:5px;background:#24281e}.evidence{margin-top:12px}.evidence summary{cursor:pointer;color:#c5cbaa;font-size:11px}.evidence pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#abb59f;font:11px/1.55 ui-monospace,monospace}.nav{display:flex;justify-content:space-between;gap:12px;margin-top:16px}.status{color:var(--muted);font-size:11px}.empty{padding:40px;text-align:center;color:var(--muted)}.help{color:#8e9a87;font-size:10px;margin-top:10px}.keyboard{color:#b0b99f}.sr{position:absolute;left:-9999px}@media(max-width:850px){.app{padding:14px}.pair,.dispute-images{grid-template-columns:1fr}.top{align-items:flex-start;flex-direction:column}.card{padding:14px}.image-scroll{max-height:54vh}.dispute-verdict{grid-template-columns:1fr}}@media(max-width:520px){h1{font-size:23px}.rating{grid-template-columns:1fr}.rating .wide{grid-column:auto}.progress{gap:8px}}
</style></head><body><main class="app"><header class="top"><div><h1>Art evaluation review</h1><p class="subtitle">Compare saved candidates and check disagreements. Your choices remain in this browser until you export them.</p></div><div class="top-actions"><label class="confirm"><input id="confirm" type="checkbox">These are my own human judgments</label><button class="primary" id="export" disabled>Export confirmed review</button></div></header><div class="progress"><span id="count"></span><div class="progress-bar"><i id="bar"></i></div><span class="keyboard">← / → move · Ctrl+Enter export</span></div><nav class="queue" id="queue" aria-label="Review queue"></nav><section class="card" id="card"></section><div class="nav"><button id="previous">← Previous</button><span class="status" id="status" aria-live="polite"></span><button id="next">Next →</button></div><p class="help">Export requires every comparison to be rated, plus your confirmation. Image previews are shown at their stored pixel size; scroll to inspect edges and details.</p></main>
<script>const review=${data};const root=document.querySelector('#card');const storageKey='stronghold-unified-review:'+review.id;let saved={};let current=0;try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')}catch{};const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const currentItem=()=>review.items[current];const val=(id,key)=>saved[id]?.[key]||'';const put=(id,key,value)=>{saved[id]={...(saved[id]||{}),[key]:value};localStorage.setItem(storageKey,JSON.stringify(saved));render()};const selector=(id,key,label,options,wide=false)=>'<label class="'+(wide?'wide':'')+'">'+esc(label)+'<select data-id="'+esc(id)+'" data-key="'+esc(key)+'"><option value="">Choose…</option>'+options.map(o=>'<option value="'+esc(o[0])+'" '+(val(id,key)===o[0]?'selected':'')+'>'+esc(o[1])+'</option>').join('')+'</select></label>';const area=(id,key,label)=>'<label class="wide">'+esc(label)+'<textarea data-id="'+esc(id)+'" data-key="'+esc(key)+'" placeholder="Optional evidence or notes">'+esc(val(id,key))+'</textarea></label>';function image(file,label){return file?'<div><h3>'+esc(label)+'</h3><div class="image-scroll"><img src="'+esc(file)+'" alt="'+esc(label)+'"></div></div>':''}function responseText(value){const r=value.response||{};return esc(r.instruction||r.clarification_question||value.text||'No saved interpretation.')+(r.reasoning?'\n\nReasoning: '+esc(r.reasoning):'')}function candidate(label,data,id,side,control){return '<article class="candidate"><h3>'+label+'</h3><div class="text-answer">'+responseText(data)+'</div><div class="rating">'+selector(id,side+'_intent','Preserves user intent and scope',[['yes','Yes'],['no','No'],['uncertain','Uncertain']])+(control?selector(id,side+'_direction',control+' is clearly expressed',[['1','1 · barely visible'],['2','2'],['3','3'],['4','4'],['5','5 · clear'],['6','6'],['7','7'],['8','8'],['9','9'],['10','10 · very clear']]):'')+'</div></article>'}function render(){const item=currentItem();if(!item){root.innerHTML='<div class="empty">No saved reviews in this queue.</div>';return}document.querySelector('#count').textContent=(current+1)+' / '+review.items.length+' · '+review.items.filter(i=>complete(i)).length+' rated';document.querySelector('#bar').style.width=(review.items.filter(i=>complete(i)).length/review.items.length*100)+'%';document.querySelector('#previous').disabled=current===0;document.querySelector('#next').disabled=current===review.items.length-1;document.querySelector('#status').textContent=item.kind==='dispute'?(item.eligibleForSkip?'Candidate for conditional skip review':'Dual-check dispute'):item.source;document.querySelector('#queue').innerHTML=review.items.map((entry,index)=>'<button aria-label="Review item '+(index+1)+'" class="'+(index===current?'current ':'')+(complete(entry)?'done':'')+'" data-index="'+index+'">'+(index+1)+'</button>').join('');document.querySelectorAll('#queue button').forEach(button=>button.onclick=()=>{current=Number(button.dataset.index);render()});const title=item.title|| (item.kind==='dispute'?'Checker disagreement':'Evaluation comparison');let body='<div class="card-head"><div><span class="eyebrow">'+esc(item.kind==='dispute'?'Saved checker disagreement':item.kind==='text-pair'?'Highlight interpretation':'Image comparison')+'</span><h2>'+esc(title)+'</h2><span class="status">'+esc(item.repetition?'Repetition '+item.repetition:'')+'</span></div><span class="status">'+esc(item.kind==='dispute'?(item.eligibleForSkip?'Eligible to review for skip policy':'Keep dual check'):item.source)+'</span></div>';if(item.kind==='image-pair'){body+='<div class="context">'+esc(item.control?'Rate style fit separately from visible '+item.control+'.':'Rate each candidate style fit against the approved art direction.')+'</div><div class="pair">'+['a','b'].map(side=>'<article class="candidate"><h3>Candidate '+side.toUpperCase()+'</h3><div class="image-scroll"><img src="'+esc(item[side].file)+'" alt="Candidate '+side.toUpperCase()+'"></div><div class="image-tools"><span>'+esc(item.control?item.control+' · expected direction is included in export':'Independent style rating')+'</span></div><div class="rating">'+selector(item.id,side+'_style','Style fit',[['1','1 · low'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['8','8'],['9','9'],['10','10 · high']])+(item.control?selector(item.id,side+'_direction',item.control+' visibility',[['1','1 · barely visible'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['8','8'],['9','9'],['10','10 · very clear']]):'')+'</div></article>').join('')+'</div>'+area(item.id,'note','Notes');if(item.parent)body+='<details class="comparison-details"><summary>Show the clean parent image</summary><div class="pair">'+image(item.parent,'Parent image')+'</div></details>'}else if(item.kind==='text-pair'){body+='<div class="context"><strong>Original feedback</strong><br>'+esc(item.scenario)+'</div><div class="pair">'+candidate('Interpretation A',item.a,item.id,'a','')+candidate('Interpretation B',item.b,item.id,'b','')+'</div>'+area(item.id,'note','Notes');if(item.parent||item.locator||item.crop)body+='<details class="comparison-details"><summary>Show source scene, locator and crop</summary><div class="pair">'+image(item.parent,'Source scene')+image(item.locator,'Marked source')+image(item.crop,'Highlighted crop')+'</div></details>'}else{body+='<div class="context"><strong>User feedback</strong><br>'+esc(item.comment)+'<br><br><strong>Reviewed instruction</strong><br>'+esc(item.instruction)+'</div><div class="dispute-images">'+image(item.parent,'Parent image')+image(item.result,'Result image')+'</div><div class="dispute-verdict">'+selector(item.id,'verdict','Your assessment',[['satisfied','Satisfied'],['unmet','Unmet'],['uncertain','Uncertain']])+area(item.id,'note','Visible evidence')+'</div><details class="evidence"><summary>Show saved overview and detail checks</summary><div class="pair"><div><strong>Overview</strong><pre>'+esc(JSON.stringify(item.overview,null,2))+'</pre></div><div><strong>Detail</strong><pre>'+esc(JSON.stringify(item.detail,null,2))+'</pre></div></div></details>'}root.innerHTML=body;root.querySelectorAll('select,textarea').forEach(input=>{input.addEventListener('change',()=>put(input.dataset.id,input.dataset.key,input.value));input.addEventListener('input',()=>{if(input.tagName==='TEXTAREA')saved[input.dataset.id]={...(saved[input.dataset.id]||{}),[input.dataset.key]:input.value};localStorage.setItem(storageKey,JSON.stringify(saved));updateExport()})});updateExport()}function complete(item){const v=saved[item.id]||{};if(item.kind==='dispute')return !!v.verdict;if(item.kind==='text-pair')return !!v.a_intent&&!!v.b_intent;if(item.kind==='image-pair')return !!v.a_style&&!!v.b_style&&(!item.control||!!v.a_direction&&!!v.b_direction);return false}function updateExport(){const ready=review.items.length>0&&review.items.every(complete)&&document.querySelector('#confirm').checked;document.querySelector('#export').disabled=!ready;document.querySelector('#count').textContent=(current+1)+' / '+review.items.length+' · '+review.items.filter(i=>complete(i)).length+' rated'}document.querySelector('#previous').onclick=()=>{current=Math.max(0,current-1);render()};document.querySelector('#next').onclick=()=>{current=Math.min(review.items.length-1,current+1);render()};document.querySelector('#confirm').onchange=updateExport;document.querySelector('#export').onclick=()=>{if(!document.querySelector('#confirm').checked||!review.items.every(complete))return;const ratings=review.items.map(item=>{const answers={...(saved[item.id]||{})};if(item.kind==='image-pair'){answers.candidates={A:{condition:item.a.condition,style_score:Number(answers.a_style),...(item.control?{direction_score:Number(answers.a_direction),expected_direction:item.aExpectation}:{})},B:{condition:item.b.condition,style_score:Number(answers.b_style),...(item.control?{direction_score:Number(answers.b_direction),expected_direction:item.bExpectation}:{})}}}return{id:item.id,kind:item.kind,source:item.source,input_sha256:item.stableHash,answers}});const value={review_id:review.id,source:'unified_human_review',human_confirmed:true,created_at:new Date().toISOString(),ratings};const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='confirmed-art-evaluation-ratings-'+review.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};document.addEventListener('keydown',event=>{if(['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))return;if(event.key==='ArrowLeft'){current=Math.max(0,current-1);render()}else if(event.key==='ArrowRight'){current=Math.min(review.items.length-1,current+1);render()}else if(event.ctrlKey&&event.key==='Enter')document.querySelector('#export').click()});render();</script></body></html>`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outputIndex = args.indexOf("--out");
  if (outputIndex < 0 || !args[outputIndex + 1]) throw Error("Usage: node tools/prepare-unified-review.mjs --out <new-folder> <evaluation-folder-or-json> [...]");
  const inputs = args.filter((_, index) => index !== outputIndex && index !== outputIndex + 1);
  if (!inputs.length) throw Error("Provide at least one benchmark.json or review.json source.");
  const result = prepareUnifiedReview(inputs, args[outputIndex + 1]);
  console.log(JSON.stringify(result, null, 2));
}
