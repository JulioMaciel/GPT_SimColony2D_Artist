import fs from "node:fs";
import path from "node:path";
const folder = path.resolve("output/paid-art-comparison-2026-10-18");
const experiment = JSON.parse(fs.readFileSync(path.join(folder, "experiment.json"), "utf8"));
const data = JSON.stringify({
  jobs: experiment.jobs.map(({ key, correction_review }) => ({ key, correction_review })),
  reviews: experiment.reviews,
}).replaceAll("<", "\\u003c");
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Stronghold — paid art comparison</title>
<style>
:root{color-scheme:dark;font:16px/1.55 system-ui,sans-serif;background:#171b1b;color:#e7e6dd}body{max-width:1700px;margin:auto;padding:32px}h1{font-size:34px;line-height:1.2;margin-bottom:10px}h2{margin-top:36px}p{max-width:950px;color:#c4c8c3}a{color:#b9d4bc}button,select{font:inherit;color:inherit;background:#2a3430;border:1px solid #536357;border-radius:7px;padding:7px 12px;cursor:pointer}button[aria-pressed=true]{background:#4b654d}.controls{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:26px 0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px}.card{min-width:0;border:1px solid #3b4440;border-radius:10px;overflow:hidden;background:#202725}.card header{display:flex;align-items:center;justify-content:space-between;padding:14px;gap:12px}.card h3{margin:0}.image-shell{overflow:auto;display:flex;align-items:flex-start;justify-content:flex-start;max-height:80vh;background:#111}.image-shell img{width:100%;height:auto;display:block}.card footer{padding:14px}.card details{padding:0 14px 14px}.card summary{cursor:pointer;color:#bfd4bd}.card li{margin:12px 0}.tag{font-size:13px;color:#cad3ca}.review{border-left:3px solid #718772;padding:6px 18px;margin:18px 0}.notes{font-size:14px}.links{margin-top:40px;border-top:1px solid #3b4440;padding-top:20px}body[data-zoom=actual] .image-shell img{width:1536px;max-width:none}body[data-zoom=gameplay] .image-shell img{width:384px;max-width:100%;margin:auto}@media(max-width:850px){body{padding:18px}.pair{grid-template-columns:1fr}h1{font-size:28px}}
</style>
<body data-zoom="fit"><h1>Stronghold art: old and revised guide</h1>
<p>Four paid edits compare the same parent, corrections, master style sheet and settings. Only the global guide changes within each pair. These images are unrated candidates. The shorter guide is not presumed to win.</p>
<div class="controls"><label>View <select id="zoom"><option value="fit">Fit side by side</option><option value="actual">Full pixel size</option><option value="gameplay">25% gameplay scale</option></select></label><a href="master-style.png" target="_blank">Master style sheet</a><a href="report.md">Findings</a></div>
<main id="content"></main>
<div class="links"><p class="notes">The checklists and blind review are model assessments, not human ratings. A single sample per condition cannot separate prompt effects from generation variability. Compare visible outcomes and unintended changes directly.</p><a href="experiment.json">Experiment, usage and response records</a> · <a href="design.md">Comparison design</a> · <a href="expansion-tests.json">Guide expansion controls</a></div>
<script>
const data=${data};
document.querySelector('#zoom').addEventListener('change',event=>document.body.dataset.zoom=event.target.value);
for(const scene of ['catacombs','graveyard']){
 const section=document.createElement('section');const title=document.createElement('h2');title.textContent=scene==='catacombs'?'Catacombs — prop angles, floor moss, wall sides':'Graveyard Vale — terrain, water, rocks, wall sides, lighting';section.append(title);
 const pair=document.createElement('div');pair.className='pair';
 for(const variant of ['old','revised']){
  const key=scene+'-'+variant;const job=data.jobs.find(job=>job.key===key);const card=document.createElement('article');card.className='card';
  const header=document.createElement('header');const label=document.createElement('h3');label.textContent=variant==='old'?'Old guide':'Revised guide';const button=document.createElement('button');button.textContent='Show parent';button.setAttribute('aria-pressed','false');header.append(label,button);card.append(header);
  const shell=document.createElement('div');shell.className='image-shell';const img=document.createElement('img');img.src=key+'.png';img.alt=label.textContent+' — '+scene;shell.append(img);card.append(shell);
  button.addEventListener('click',()=>{const parent=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',String(parent));button.textContent=parent?'Show result':'Show parent';img.src=parent?scene+'-parent.png':key+'.png';img.alt=(parent?'Parent':label.textContent)+' — '+scene});
  const footer=document.createElement('footer');const counts={};for(const item of job.correction_review?.corrections||[])counts[item.status]=(counts[item.status]||0)+1;const tag=document.createElement('div');tag.className='tag';tag.textContent='Production check: '+Object.entries(counts).map(([status,count])=>count+' '+status).join(' · ');const link=document.createElement('a');link.href=key+'.png';link.target='_blank';link.textContent='Open PNG';footer.append(tag,link,document.createTextNode(' · '));const prompt=document.createElement('a');prompt.href=key+'.prompt.txt';prompt.textContent='Frozen prompt';footer.append(prompt);card.append(footer);
  const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Inspect correction evidence';details.append(summary);const list=document.createElement('ul');for(const item of job.correction_review?.corrections||[]){const li=document.createElement('li');li.textContent=item.status+': '+item.evidence;list.append(li)}details.append(list);card.append(details);pair.append(card);
 }
 section.append(pair);const review=data.reviews.find(review=>review.scene===scene);if(review){const reading=document.createElement('div');reading.className='review';const preferred=review.label_key[review.response.preferred];reading.textContent='Blind review: '+(preferred?.endsWith('-revised')?'revised guide preferred':preferred?.endsWith('-old')?'old guide preferred':review.response.preferred)+'. '+review.response.reason;section.append(reading)}document.querySelector('#content').append(section);
}
</script></body></html>`;
fs.writeFileSync(path.join(folder, "comparison.html"), html);
process.stdout.write(path.join(folder, "comparison.html") + "\n");
