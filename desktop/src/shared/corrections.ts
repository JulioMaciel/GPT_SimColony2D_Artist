import type { Annotation, AnnotationSnapshot, CorrectionAssessment, CorrectionReview, Job } from "./types";
import { includesAnnotation } from "./annotations";
import { usesWallSideTarget } from "./wall-target";
import { annotationInstructionSource } from "./annotations";

export const MAX_AUTOMATIC_CORRECTIONS = 3;

export function reviewRequests(job: Pick<Job, "annotation_snapshots" | "control_requests">): AnnotationSnapshot[] {
  return [...(job.annotation_snapshots || []), ...(job.control_requests || [])];
}

export function correctionResultsForJob(
  job: Pick<Job, "annotation_snapshots" | "control_requests" | "correction_review">,
  review: CorrectionReview | undefined = job.correction_review,
) {
  const submittedIds = new Set(reviewRequests(job).map((request) => request.id));
  const disagreements = (review?.disagreements || []).filter((annotationId) => submittedIds.has(annotationId));
  const disputedIds = new Set(disagreements);
  return {
    corrections: (review?.corrections || []).filter((item) => submittedIds.has(item.annotation_id)).map((item) =>
      disputedIds.has(item.annotation_id) && item.status !== "superseded" ? { ...item, status: "uncertain" as const } : item),
    disagreements,
  };
}

export function automaticRepairNeedsReview(review: CorrectionReview, submittedIds?: ReadonlySet<string>) {
  const corrections = submittedIds
    ? review.corrections.filter((item) => submittedIds.has(item.annotation_id))
    : review.corrections;
  const disagreements = submittedIds
    ? (review.disagreements || []).filter((annotationId) => submittedIds.has(annotationId))
    : review.disagreements || [];
  const uncertain = submittedIds
    ? corrections.some((item) => item.status === "uncertain")
    : review.status === "uncertain" || corrections.some((item) => item.status === "uncertain");
  const unmet = corrections.filter((item) => item.status === "unmet");
  const creatureNeedsReview = review.creature_visual_checks?.views.some((view) =>
    view.boundary?.status === "uncertain" || view.boundary?.progress.outcome === "regressed" ||
    view.preservation.some((item) => item.status !== "preserved") ||
    view.active_targets.some((item) => item.status !== "satisfied"));
  if (creatureNeedsReview) return true;
  if (uncertain || disagreements.length > 0 || corrections.some((item) => item.status === "uncertain")) return true;
  if (!unmet.length) return false;

  const assessments = review.assessments || [];
  const conditionalOverviewOnly = assessments.length === 1 && review.skipped_passes?.some((pass) =>
    pass.pass === "detail" && pass.reason === "conditional_all_required_corrections_unmet");
  if (assessments.length !== 2 && !conditionalOverviewOnly) return true;
  if (assessments.some((pass) => pass.status === "failed" || !!pass.error)) return true;

  const outcomes: string[] = [];
  for (const item of unmet) {
    const observations = assessments.map((pass) => pass.corrections.find((candidate) => candidate.annotation_id === item.annotation_id));
    if (observations.some((observation) => observation?.status !== "unmet" || !observation.remaining_regions?.length ||
      observation.progress?.version !== 1 || !observation.progress.evidence.trim() || observation.progress.outcome === "uncertain")) return true;
    const passOutcomes = observations.map((observation) => observation!.progress!.outcome);
    if (passOutcomes.some((outcome) => outcome !== passOutcomes[0])) return true;
    // A single conditional overview can only justify continuing when it reports clear improvement.
    if (conditionalOverviewOnly && passOutcomes[0] !== "improved") return true;
    outcomes.push(passOutcomes[0]);
  }
  // Different correction directions need human review; one regressing item cannot be hidden by another improving.
  return new Set(outcomes).size > 1;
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
    item.regions || null,
    item.comment,
    (item.turns || []).filter((turn) => turn.role === "user").map((turn) => turn.text),
    annotationInstructionSource(item) === "user_edited" || ["ready", "applied"].includes(item.status) ? item.instruction : "",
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
  const submittedIds = new Set(reviewRequests(job).map((request) => request.id));
  const submittedReview = job.correction_review ? { ...job.correction_review, ...correctionResultsForJob(job) } : undefined;
  return unresolvedCorrections(submittedReview).filter((correction) => {
    if (!submittedIds.has(correction.annotation_id)) return false;
    if (job.control_requests?.some((request) => request.id === correction.annotation_id)) return true;
    const current = annotations.find((annotation) => annotation.id === correction.annotation_id && includesAnnotation(annotation));
    const frozen = job.annotation_snapshots?.find((annotation) => annotation.id === correction.annotation_id);
    return current && frozen && sameCorrection(current, frozen);
  });
}

// A confirmed missed edit needs a different generation strategy, including when
// continuing older saved jobs that predate strategy/progress metadata.
export function refinementStrategy(parentJob: Job | undefined, annotations: Annotation[], note = "", focusedOnly = false): NonNullable<Job["generation_strategy"]> {
  if (!parentJob || parentJob.correction_review?.error || parentJob.correction_review?.status === "failed") return "edit";
  const pending = currentUnresolvedCorrections(parentJob, annotations).filter((item) => item.status === "unmet");
  if (!pending.length) return "edit";
  if (focusedOnly && annotations.length === 1 && usesWallSideTarget(annotations[0], note) &&
    pending.some((item) => item.annotation_id === annotations[0].id)) return "masked_edit";
  if (parentJob.automatic_correction?.stop_reason === "review_required" &&
    automaticRepairNeedsReview(parentJob.correction_review!, new Set(reviewRequests(parentJob).map((request) => request.id)))) return "edit";
  if ((["stalled", "no_improvement", "regressed"].includes(parentJob.automatic_correction?.stop_reason || "") || parentJob.generation_strategy === "masked_edit") && [...annotations, ...(parentJob.control_requests || [])].some((annotation) =>
    usesWallSideTarget(annotation, note) && pending.some((item) => item.annotation_id === annotation.id))) return "masked_edit";
  return "redraw";
}

export function correctionProgressStopReason(job: Job, annotations: Annotation[]): "no_improvement" | "regressed" | undefined {
  const review = job.correction_review;
  if (!review) return;
  const pending = currentUnresolvedCorrections(job, annotations).filter((item) => item.status === "unmet");
  if (!pending.length || automaticRepairNeedsReview(review, new Set(reviewRequests(job).map((request) => request.id)))) return;
  const assessments = review.assessments || [];
  if (assessments.length !== 2) return; // A conditional one-pass review may continue only when it shows improvement.
  const outcomes = pending.map((item) => assessments[0].corrections.find((observation) => observation.annotation_id === item.annotation_id)?.progress?.outcome);
  if (outcomes.every((outcome) => outcome === "unchanged")) return "no_improvement";
  if (outcomes.every((outcome) => outcome === "regressed")) return "regressed";
}

export function correctionsStalled(job: Job, annotations: Annotation[]) {
  return ["no_improvement", "regressed"].includes(correctionProgressStopReason(job, annotations) || "");
}
