import type { Library, Revision, StyleSession } from "../shared/types";
import { learnedSection } from "../shared/art";
import { correctionRequests } from "./prompts";
import { jsonObject } from "./provider";

export function learningHistory(data: Library, revisions: Revision[], finalId: string, session?: StyleSession) {
  return revisions.map((revision, index) => {
    const job = data.jobs.find((item) => item.id === revision.job_id)!;
    const parent = data.revisions.find((item) => item.id === revision.parent_id);
    const decisions = data.feedback.filter((item) => item.revision_id === revision.id);
    const practice = session?.feedback.find((item) => item.revision_id === revision.id);
    const latest = decisions.at(-1);
    return {
      iteration: index + 1,
      revision_id: revision.id,
      parent_id: revision.parent_id,
      decision: revision.status,
      score: practice?.score || latest?.score || null,
      user_note: practice?.note || "",
      decision_history: decisions.map((item) => ({
        feedback_id: item.id, created_at: item.created_at, decision: item.decision,
        score: item.score || null, note: String(item.note || ""), reason: String(item.reason || ""),
      })),
      edit_request: job.note || "",
      requested_corrections: correctionRequests(job.annotation_snapshots || []),
      // Comments made on this result are observations, not proof that an edit ran.
      image_feedback: correctionRequests(data.annotations.filter((item) =>
        item.revision_id === revision.id && item.status !== "dismissed")),
      // Do not rewrite the evidence using comments edited after generation.
      correction_review: job.correction_review || null,
      targets: revision.targets,
      target_changes: parent ? Object.fromEntries(Object.entries(revision.targets)
        .filter(([key, value]) => value !== parent.targets[key])
        .map(([key, value]) => [key, { from: parent.targets[key], to: value }])) : {},
      is_final_choice: revision.id === finalId,
    };
  });
}

const preferenceKey = (text: string) => text.replace(/^\s*[-*]\s+/, "")
  .replace(/\s+/g, " ").trim().toLowerCase().replace(/[.!;]+$/, "");
export function parseStyleLearning(text: string, history: ReturnType<typeof learningHistory>, guide: string) {
  const value = jsonObject(text);
  if (typeof value.no_change !== "boolean" || typeof value.summary !== "string")
    throw Error("The style review did not return a valid decision and summary.");
  if (value.no_change) return { no_change: true, summary: value.summary, learned_preferences: "", evidence: [] };
  const preferences = typeof value.learned_preferences === "string" ? value.learned_preferences.trim() : "";
  const bullets = preferences.split(/\r?\n/).filter((line) => line.trim());
  if (!bullets.length || bullets.length > 12 || preferences.length > 2400 ||
      bullets.some((line) => !/^[-*] \S/.test(line)) || preferences.includes("<!--"))
    throw Error("The style review must return up to 12 concise preference bullets (2400 characters).");
  if (new Set(bullets.map(preferenceKey)).size !== bullets.length)
    throw Error("The style review repeated the same preference.");
  if (!Array.isArray(value.evidence)) throw Error("The style review omitted its supporting visual evidence.");
  const previous = new Set(learnedSection(guide).split(/\r?\n/).filter(Boolean).map(preferenceKey));
  const evidence = value.evidence as Record<string, unknown>[];
  for (const item of evidence) {
    if (!item || typeof item.preference !== "string" ||
        !bullets.some((bullet) => preferenceKey(bullet) === preferenceKey(String(item.preference))) ||
        typeof item.observation !== "string" || !item.observation.trim() ||
        !Array.isArray(item.revision_ids) || !item.revision_ids.length ||
        !item.revision_ids.every((revisionId) => typeof revisionId === "string" && history.some((entry) => entry.revision_id === revisionId)))
      throw Error("The style review cited invalid or missing image evidence.");
    if (!history.some((entry) => (item.revision_ids as string[]).includes(entry.revision_id) &&
        (entry.score || entry.user_note || entry.edit_request || entry.requested_corrections.length || entry.image_feedback.length ||
          entry.decision_history.some((decision) => decision.note || decision.reason))))
      throw Error("The style review inferred a preference from images without scores or user comments.");
  }
  for (const bullet of bullets)
    if (!previous.has(preferenceKey(bullet)) &&
        !evidence.some((item) => preferenceKey(String(item.preference)) === preferenceKey(bullet)))
      throw Error("The style review added a preference without supporting image evidence.");
  return { no_change: false, summary: value.summary, learned_preferences: preferences, evidence };
}

export function parseGuideRuleReview(text: string, guide: string) {
  const value = jsonObject(text);
  if (!["add", "covered", "local", "conflict", "uncertain"].includes(String(value.decision)) ||
      typeof value.reason !== "string" || !value.reason.trim() || typeof value.existing_rule !== "string")
    throw Error("The reusable preference check returned an invalid decision.");
  if (["covered", "conflict"].includes(String(value.decision)) &&
      (!value.existing_rule.trim() || !guide.includes(value.existing_rule)))
    throw Error("The reusable preference check did not cite an existing guide rule.");
  return { decision: String(value.decision), reason: value.reason.trim(), existing_rule: value.existing_rule };
}
