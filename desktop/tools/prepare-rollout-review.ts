import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hash, atomicJson } from "../src/main/library";
import { generationGuide } from "../src/main/prompts";
import { writeRuleRenderReport } from "../src/main/rule-report";
import { writeCorrectionReplayReport } from "../src/main/correction-replay-report";
import { shouldSkipCorrectionDetail } from "../src/shared/corrections";
import { assertEvaluationOutput } from "./evaluation-provider";

/** Package saved disagreements and exact rendering changes without opening a store. */
export function prepareRolloutReview(sourceFile: string, folder: string) {
  assertEvaluationOutput(path.dirname(sourceFile), folder);
  const bytes = fs.readFileSync(sourceFile), sourceHash = hash(bytes), source = JSON.parse(bytes.toString());
  const rules = writeRuleRenderReport(sourceFile, path.join(folder, "guide"));
  const replay = writeCorrectionReplayReport(sourceFile, path.join(folder, "checks"));
  const guides = rules.report.guides.map((guide, index) => {
    const original = source.guides.find((g: any) => g.id === guide.guideId);
    const candidate = fs.readFileSync(rules.candidatePaths[index], "utf8");
    return { ...guide, original_image_facing_characters: generationGuide(original.text).length,
      candidate_image_facing_characters: generationGuide(candidate).length,
      original_image_facing_sha256: hash(generationGuide(original.text)), candidate_image_facing_sha256: hash(generationGuide(candidate)) };
  });
  const reviews = new Map<string, { job: any; review: any }>();
  for (const job of source.jobs) for (const review of [...(job.correction_review_runs || []), ...(job.correction_review ? [job.correction_review] : [])])
    reviews.set(`${job.id}:${review.id || hash(JSON.stringify(review))}`, { job, review });
  const disputes: any[] = [];
  for (const { job, review } of reviews.values()) {
    const overview = review.assessments?.find((a: any) => a.pass === "overview"), detail = review.assessments?.find((a: any) => a.pass === "detail");
    if (!overview || !detail) continue;
    const corrections = overview.corrections.filter((item: any) => item.status === "unmet" && detail.corrections.some((other: any) => other.annotation_id === item.annotation_id && other.status === "satisfied"));
    if (!corrections.length) continue;
    const hasWall = job.references?.some((r: any) => r.role === "Wall construction target");
    const eligible = shouldSkipCorrectionDetail(overview, (job.annotation_snapshots || []).map((a: any) => a.id), !!hasWall);
    const image = source.revisions.find((r: any) => r.id === job.result_revision_id);
    const parent = source.revisions.find((r: any) => r.id === job.parent_id);
    const imageFiles: Record<string, string> = {};
    for (const [role, record] of [["result", image], ["parent", parent]] as const) if (record?.image_path) {
      const imageBytes = fs.readFileSync(record.image_path);
      if (hash(imageBytes) !== record.sha256) throw Error("Disputed artwork failed hash verification");
      const name = `${job.id}-${role}.png`; fs.writeFileSync(path.join(folder, name), imageBytes); imageFiles[role] = name;
    }
    disputes.push({ job_id: job.id, review_id: review.id, eligible_for_skip: eligible, has_wall_target: !!hasWall,
      note: job.note, images: imageFiles, corrections: corrections.map((item: any) => ({
        annotation: job.annotation_snapshots.find((a: any) => a.id === item.annotation_id),
        overview: item, detail: detail.corrections.find((a: any) => a.annotation_id === item.annotation_id), human_verdict: null,
      })) });
  }
  const report = { source_sha256: sourceHash, guides, replay: replay.report,
    potential_false_failure_items: disputes.reduce((sum, d) => sum + d.corrections.length, 0),
    eligible_disputed_items: disputes.filter((d) => d.eligible_for_skip).reduce((sum, d) => sum + d.corrections.length, 0),
    eligible_disputed_reviews: disputes.filter((d) => d.eligible_for_skip).length,
    disputes, source_unchanged: hash(fs.readFileSync(sourceFile)) === sourceHash,
    decision: "Dual checks remain the default. Human adjudication and a separately bounded whole-sequence pilot are required before conditional rollout." };
  atomicJson(path.join(folder, "review.json"), report);
  const escape = (value: unknown) => String(value).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
  fs.writeFileSync(path.join(folder, "review.html"), `<!doctype html><meta charset="utf-8"><title>Saved correction disagreements</title><style>body{font:16px system-ui;margin:30px}img{max-width:100%}pre{white-space:pre-wrap}</style><h1>Saved correction disagreements</h1><p>These are model disagreements, not human-verified mistakes. Compare the actual images against the original feedback. Repeated items in one review are not independent samples.</p>${disputes.map((d) => `<section><h2>Review ${escape(d.review_id)}</h2><p>Eligible for conditional skipping: ${d.eligible_for_skip}</p>${Object.entries(d.images).map(([role, file]) => `<h3>${role}</h3><img src="${file}">`).join("")}<pre>${escape(JSON.stringify(d.corrections, null, 2))}</pre></section>`).join("")}`);
  if (!report.source_unchanged) throw Error("The source changed during read-only review preparation");
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), source = args.indexOf("--source"), out = args.indexOf("--out");
  if (source < 0 || out < 0) throw Error("Provide --source library.json and --out folder-outside-library");
  const result = prepareRolloutReview(path.resolve(args[source + 1]), path.resolve(args[out + 1]));
  console.log(JSON.stringify({ source_unchanged: result.source_unchanged, disputed_items: result.potential_false_failure_items,
    eligible_disputed_items: result.eligible_disputed_items, eligible_disputed_reviews: result.eligible_disputed_reviews }));
}
