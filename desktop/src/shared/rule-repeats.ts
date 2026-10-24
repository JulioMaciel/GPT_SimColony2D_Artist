import type { Annotation } from "./types";
import { learnedRuleKey } from "./learned-rules";

export type RuleRepeatDecision = "covered" | "conflict";

export interface RuleRepeatNote {
  annotation_id: string;
  scene_id: string;
  revision_id: string;
  date: string;
  comment: string;
  decision: string;
  review_id: string;
}

export interface RuleRepeatGroup {
  rule_key: string;
  rule_text: string;
  decision: RuleRepeatDecision;
  notes: RuleRepeatNote[];
  distinct_scene_count: number;
  distinct_scene_revision_count: number;
  distinct_scene_ids: string[];
  latest_date: string;
  flagged: boolean;
}

export interface RuleRepeatReport {
  rules: RuleRepeatGroup[];
  no_rule_proposed: RuleRepeatNote[];
}

const clean = (value: unknown) => typeof value === "string" ? value.trim() : "";
const isCompleted = (value: unknown) => typeof value === "string" && value.startsWith("completed");

/** Summarize completed annotation reviews without changing the supplied library data. */
export function ruleRepeatReport(annotations: readonly Annotation[]): RuleRepeatReport {
  const groups = new Map<string, RuleRepeatGroup>();
  const noRuleProposed: RuleRepeatNote[] = [];

  const addNote = (annotation: Annotation, review: Record<string, unknown> | undefined, decision: string) => {
    const note: RuleRepeatNote = {
      annotation_id: annotation.id,
      scene_id: clean(annotation.scene_id),
      revision_id: clean(annotation.revision_id),
      date: clean(review?.created_at) || clean(annotation.created_at),
      comment: clean(annotation.comment),
      decision,
      review_id: clean(review?.id),
    };
    return note;
  };

  for (const annotation of annotations) {
    const reviews = Array.isArray(annotation.guide_rule_reviews)
      ? annotation.guide_rule_reviews.filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
      : [];
    let hasCompletedReview = false;
    for (const review of reviews) {
      if (review.status !== "completed") continue;
      hasCompletedReview = true;
      const decision = clean(review.decision);
      const existingRule = clean(review.existing_rule);
      if ((decision === "covered" || decision === "conflict") && existingRule) {
        const ruleKey = learnedRuleKey(existingRule);
        const groupKey = `${decision}\0${ruleKey}`;
        let group = groups.get(groupKey);
        if (!group) {
          group = {
            rule_key: ruleKey,
            rule_text: existingRule,
            decision,
            notes: [],
            distinct_scene_count: 0,
            distinct_scene_revision_count: 0,
            distinct_scene_ids: [],
            latest_date: "",
            flagged: false,
          };
          groups.set(groupKey, group);
        }
        group.notes.push(addNote(annotation, review, decision));
      } else if (decision === "unchanged" || (!existingRule && !clean(review.proposal) && !clean(annotation.global_rule))) {
        noRuleProposed.push(addNote(annotation, review, decision || clean(annotation.global_rule_review_decision)));
      }
    }

    // Older completed annotation reviews stored their outcome on the annotation
    // and did not keep an entry in guide_rule_reviews.
    if (!hasCompletedReview && isCompleted(annotation.global_guide_learning_status)) {
      const decision = clean(annotation.global_rule_review_decision);
      if (decision === "unchanged" || (!clean(annotation.global_rule) && !reviews.length))
        noRuleProposed.push(addNote(annotation, undefined, decision));
    }
  }

  for (const group of groups.values()) {
    const sceneIds = new Set(group.notes.map((note) => note.scene_id).filter(Boolean));
    const sceneRevisionPairs = new Set(group.notes
      .filter((note) => note.scene_id && note.revision_id)
      .map((note) => `${note.scene_id}\0${note.revision_id}`));
    group.distinct_scene_ids = [...sceneIds].sort((a, b) => a.localeCompare(b));
    group.distinct_scene_count = sceneIds.size;
    group.distinct_scene_revision_count = sceneRevisionPairs.size;
    group.latest_date = group.notes.map((note) => note.date).filter(Boolean).sort().at(-1) || "";
    group.flagged = group.distinct_scene_count >= 3;
    group.notes.sort((a, b) => a.date.localeCompare(b.date) || a.annotation_id.localeCompare(b.annotation_id));
  }

  const rules = [...groups.values()].sort((a, b) =>
    b.distinct_scene_count - a.distinct_scene_count ||
    b.distinct_scene_revision_count - a.distinct_scene_revision_count ||
    b.latest_date.localeCompare(a.latest_date) ||
    a.rule_text.localeCompare(b.rule_text) ||
    a.decision.localeCompare(b.decision));
  noRuleProposed.sort((a, b) => b.date.localeCompare(a.date) || a.annotation_id.localeCompare(b.annotation_id));
  return { rules, no_rule_proposed: noRuleProposed };
}
