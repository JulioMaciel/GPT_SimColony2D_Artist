import type { Annotation } from "./types";

export function annotationLearningOutcome(annotation: Pick<Annotation,
  "global_guide_learning_status" | "global_rule_review_decision" | "global_rule_review_reason" | "guide_rule_reviews">) {
  const decision = String(annotation.global_rule_review_decision || "").trim();
  if (!decision && !annotation.global_guide_learning_status?.startsWith("completed")) return null;
  const lastReview = annotation.guide_rule_reviews?.at(-1);
  const existingRule = typeof lastReview?.existing_rule === "string" ? lastReview.existing_rule : "";
  const label = decision === "add" ? "Added to the guide"
    : decision === "covered" ? `Already covered by: ${existingRule}`
    : decision === "local" ? "Kept for this scene only"
    : decision === "replace" ? `Replaced: ${existingRule}`
    : decision === "conflict" ? `Conflicts with: ${existingRule}`
    : decision === "uncertain" ? "Needs your decision"
    : "No reusable rule proposed";
  const reason = String(lastReview?.reason || annotation.global_rule_review_reason || "")
    .replace(/\s+/g, " ").trim();
  return { label, reason };
}
