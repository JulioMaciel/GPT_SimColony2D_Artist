import type { Annotation, AnnotationSnapshot, CorrectionAssessment, CorrectionReview, Job } from "./types";
import { includesAnnotation } from "./annotations";
import { usesWallSideTarget } from "./wall-target";

export const MAX_AUTOMATIC_CORRECTIONS = 3;

export function reviewRequests(job: Pick<Job, "annotation_snapshots" | "control_requests">): AnnotationSnapshot[] {
  return [...(job.annotation_snapshots || []), ...(job.control_requests || [])];
}

export function automaticRepairNeedsReview(review: CorrectionReview) {
  return review.status === "uncertain" || !!review.disagreements?.length || review.corrections.some((item) =>
    item.status === "uncertain" || item.status === "unmet" &&
    !(review.assessments?.length && review.assessments.every((pass) => {
      const observation = pass.corrections.find((candidate) => candidate.annotation_id === item.annotation_id);
      return observation?.status === "unmet" && observation.remaining_regions?.length;
    })));
}

/** A detail pass may be omitted only after a complete parsed overview found every
 * requested correction unmet and the request has no required visual feature target. */
export function shouldSkipCorrectionDetail(
  assessment: Pick<CorrectionAssessment, "pass" | "status" | "corrections" | "error">,
  requiredAnnotationIds: string[],
  hasVisualFeatureTargets: boolean,
) {
  if (hasVisualFeatureTargets || assessment.pass !== "overview" || assessment.error ||
    assessment.status !== "needs_changes" || !requiredAnnotationIds.length ||
    !Array.isArray(assessment.corrections) || assessment.corrections.length !== requiredAnnotationIds.length) return false;
  const expected = new Set(requiredAnnotationIds);
  const seen = new Set<string>();
  for (const correction of assessment.corrections) {
    if (!expected.has(correction.annotation_id) || seen.has(correction.annotation_id) || correction.status !== "unmet") return false;
    seen.add(correction.annotation_id);
  }
  return seen.size === expected.size;
}

export function sameCorrection(a: AnnotationSnapshot, b: AnnotationSnapshot) {
  const signature = (item: AnnotationSnapshot) => JSON.stringify([
    item.revision_id,
    item.image_hash || "",
    item.points || [],
    item.comment,
    (item.turns || []).filter((turn) => turn.role === "user").map((turn) => turn.text),
    ["ready", "applied"].includes(item.status) ? item.instruction : "",
  ]);
  return signature(a) === signature(b);
}

// Read older saved reviews too: reconciliation used to discard disputed repairs.
// A repair from one checker remains a suggestion, never proof of a missed edit.
export function unresolvedCorrections(review?: Pick<CorrectionReview, "corrections" | "assessments">) {
  return (review?.corrections || [])
    .filter((correction) => ["unmet", "uncertain"].includes(correction.status))
    .map((correction) => ({
      ...correction,
      repair_instruction: [...new Set([
        correction.repair_instruction,
        ...(review?.assessments || []).flatMap((assessment) => assessment.corrections
          .filter((item) => item.annotation_id === correction.annotation_id && item.status === "unmet")
          .map((item) => item.repair_instruction)),
      ].map((instruction) => instruction.trim()).filter(Boolean))].join("\n"),
    }));
}

export function currentUnresolvedCorrections(
  job: Pick<Job, "correction_review" | "annotation_snapshots" | "control_requests">,
  annotations: Annotation[],
) {
  return unresolvedCorrections(job.correction_review).filter((correction) => {
    if (job.control_requests?.some((request) => request.id === correction.annotation_id)) return true;
    const current = annotations.find((annotation) => annotation.id === correction.annotation_id && includesAnnotation(annotation));
    const frozen = job.annotation_snapshots?.find((annotation) => annotation.id === correction.annotation_id);
    return current && frozen && sameCorrection(current, frozen);
  });
}

// A confirmed missed edit needs a different generation strategy, including when
// continuing older saved jobs that predate strategy/progress metadata.
export function refinementStrategy(parentJob: Job | undefined, annotations: Annotation[], note = ""): NonNullable<Job["generation_strategy"]> {
  if (!parentJob || parentJob.correction_review?.error || parentJob.correction_review?.status === "failed") return "edit";
  const pending = currentUnresolvedCorrections(parentJob, annotations).filter((item) => item.status === "unmet");
  if (!pending.length) return "edit";
  if ((parentJob.automatic_correction?.stop_reason === "stalled" || parentJob.generation_strategy === "masked_edit") && [...annotations, ...(parentJob.control_requests || [])].some((annotation) =>
    usesWallSideTarget(annotation, note) && pending.some((item) => item.annotation_id === annotation.id))) return "masked_edit";
  return "redraw";
}

export function correctionsStalled(job: Job, annotations: Annotation[]) {
  if (!["redraw", "masked_edit"].includes(job.generation_strategy || "") || job.correction_review?.error) return false;
  const pending = currentUnresolvedCorrections(job, annotations);
  const assessments = job.correction_review?.assessments || [];
  return assessments.length === 2 && assessments.every((pass) => pass.status !== "failed" && !pass.error) &&
    pending.length > 0 && pending.every((item) => item.status === "unmet" &&
      assessments.every((pass) => pass.corrections.some((observation) => observation.annotation_id === item.annotation_id &&
        observation.status === "unmet" && (observation.visible_change === "unchanged" ||
          (job.generation_strategy === "masked_edit" && observation.features?.length && observation.features.every((feature) => feature.status === "unmet"))))));
}
