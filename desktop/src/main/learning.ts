import type { Job, Library, Revision, StyleSession } from "../shared/types";
import { learnedSection } from "../shared/art";
import { correctionRequests } from "./prompts";
import { jsonObject } from "./provider";
import { loadFrozenPayload } from "./library";
import { mergeScoreDelta, type ScoreDeltaInput, type ScoreDeltaOperation } from "./learning-score-delta";
import type { FrozenRuleCatalog } from "./rules";
import { SCORE_LEARNING_DELTA_CONTRACT_VERSION } from "../shared/types";

export function learningRevisionChain(
  data: Library,
  selectedRevisionId: string,
  allowedRevisionIds?: string[],
) {
  const selected = data.revisions.find((revision) => revision.id === selectedRevisionId);
  if (!selected) throw Error("The selected image is no longer available for style learning.");
  const allowed = allowedRevisionIds ? new Set(allowedRevisionIds) : undefined;
  const revisions: Revision[] = [];
  const warnings: string[] = [];
  const visited = new Set<string>();
  let current: Revision | undefined = selected;
  while (current) {
    if (visited.has(current.id)) {
      warnings.push(`A parent cycle reaches revision ${current.id}; the cycle was cut.`);
      break;
    }
    if (current.scene_id !== selected.scene_id) {
      warnings.push(`Revision ${current.id} belongs to a different scene; the chain was cut.`);
      break;
    }
    visited.add(current.id);
    revisions.push(current);
    if (!current.parent_id) break;
    if (allowed && !allowed.has(current.parent_id)) {
      warnings.push(`Parent revision ${current.parent_id} is outside this practice session; the chain was cut.`);
      break;
    }
    const parent = data.revisions.find((revision) => revision.id === current!.parent_id);
    if (!parent) {
      warnings.push(`Parent revision ${current.parent_id} is missing; the chain was cut.`);
      break;
    }
    current = parent;
  }
  return { revisions: revisions.reverse(), warnings };
}

export function learningHistory(data: Library, revisions: Revision[], finalId: string, session?: StyleSession) {
  return revisions.map((revision, index) => {
    const job = data.jobs.find((item) => item.id === revision.job_id);
    const parent = data.revisions.find((item) => item.id === revision.parent_id && item.scene_id === revision.scene_id);
    const decisions = data.feedback.filter((item) => item.revision_id === revision.id);
    const practice = session?.feedback.find((item) => item.revision_id === revision.id);
    const latest = decisions.at(-1);
    const frozenStructure = job ? loadFrozenPayload<Job["prompt_structure"]>(job, "prompt_structure") : undefined;
    const frozenRequest = frozenStructure ? structuredClone(frozenStructure) : {
      version: "legacy" as const,
      prompt: job ? loadFrozenPayload<string>(job, "prompt") || loadFrozenPayload<string>(revision, "prompt") : loadFrozenPayload<string>(revision, "prompt"),
      instructions: job ? loadFrozenPayload<string>(job, "generation_instructions") || "" : "",
    };
    return {
      iteration: index + 1,
      revision_id: revision.id,
      parent_id: revision.parent_id,
      image_sha256: revision.sha256,
      decision: revision.status,
      score: practice?.score || latest?.score || null,
      user_note: practice?.note || "",
      decision_history: decisions.map((item) => ({
        feedback_id: item.id, created_at: item.created_at, decision: item.decision,
        score: item.score || null, note: String(item.note || ""), reason: String(item.reason || ""),
      })),
      edit_request: job?.note || "",
      frozen_request: frozenRequest,
      requested_corrections: correctionRequests(job?.annotation_snapshots || []),
      requested_controls: job?.control_requests || [],
      // Comments made on this result are observations, not proof that an edit ran.
      image_feedback: correctionRequests(data.annotations.filter((item) =>
        item.revision_id === revision.id && item.status !== "dismissed")),
      // Do not rewrite the evidence using comments edited after generation.
      correction_review: job?.correction_review || null,
      correction_review_outcomes: (job?.correction_review_runs || []).map((review) => ({
        id: review.id, created_at: review.created_at, status: review.status,
        corrections: structuredClone(review.corrections), response_id: review.response_id,
        usage: review.usage, error: review.error,
      })),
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

export function scoreDeltaRevisionEvidence(history: ReturnType<typeof learningHistory>, revisions: Revision[]) {
  const userEvidence = (entry: Record<string, unknown>) => {
    const found: string[] = [];
    const add = (value: unknown) => {
      if (typeof value === "string" && value.trim()) found.push(value.trim());
    };
    const addCorrections = (value: unknown) => {
      if (!Array.isArray(value)) return;
      for (const correction of value) {
        if (!correction || typeof correction !== "object") continue;
        const item = correction as Record<string, unknown>;
        add(item.original_user_comment);
        if (Array.isArray(item.user_clarifications)) item.user_clarifications.forEach(add);
      }
    };
    add(entry.user_note);
    add(entry.edit_request);
    if (Array.isArray(entry.decision_history)) for (const decision of entry.decision_history) {
      if (!decision || typeof decision !== "object") continue;
      const item = decision as Record<string, unknown>;
      add(item.note);
      add(item.reason);
    }
    addCorrections(entry.requested_corrections);
    addCorrections(entry.image_feedback);
    return [...new Set(found)];
  };
  return history.map((entry, index) => ({
    revision_id: entry.revision_id,
    scene_id: revisions[index].scene_id,
    parent_id: revisions[index].parent_id || null,
    score: typeof entry.score === "number" ? entry.score : null,
    user_evidence: userEvidence(entry as unknown as Record<string, unknown>),
  }));
}

export function parseScoreLearningDelta(text: string, catalog: FrozenRuleCatalog, input: ScoreDeltaInput) {
  const value = jsonObject(text);
  if (value.contract_version !== SCORE_LEARNING_DELTA_CONTRACT_VERSION ||
      value.base_catalog_id !== input.base_catalog_id || value.selected_revision_id !== input.selected_revision_id)
    throw Error("The score review did not return a delta for the frozen guide and selected revision.");
  if (typeof value.summary !== "string" || !value.summary.trim() || !Array.isArray(value.operations))
    throw Error("The score review did not return a valid delta summary and operations.");
  const merged = mergeScoreDelta(catalog, { ...input, operations: value.operations as ScoreDeltaOperation[] });
  if (!merged.ok) throw Error(`The score review returned an invalid delta (${merged.reason}); no guide changes were saved.`);
  return { summary: value.summary.trim(), operations: value.operations as ScoreDeltaOperation[], ...merged };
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
