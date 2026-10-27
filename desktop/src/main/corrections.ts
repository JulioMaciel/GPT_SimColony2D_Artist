import type {
  AnnotationSnapshot, CorrectionReview, CorrectionAssessment, CorrectionProgressV1,
  CreatureRepairContractV1, CreatureVisualChecksV1, CreatureView,
} from "../shared/types";
import { jsonObject } from "./provider";
import { shouldSkipCorrectionDetail, unresolvedCorrections } from "../shared/corrections";
export { sameCorrection } from "../shared/corrections";

export interface CreatureReviewExpectation {
  contract?: CreatureRepairContractV1;
  submittedControls?: { annotation_id: string; control_key: string; label: string; target: number }[];
  pass: "overview" | "detail";
  availableCropViews?: readonly CreatureView[];
}

const CREATURE_VIEW_ORDER: CreatureView[] = ["north", "east", "south"];
const CREATURE_BOUNDARY_STATES = ["satisfied", "unmet", "uncertain"] as const;
const CREATURE_PRESERVATION_STATES = ["preserved", "preexisting_noncompliance", "regressed", "uncertain"] as const;

function parseCreatureVisualChecks(raw: unknown, expected: CreatureReviewExpectation): CreatureVisualChecksV1 {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("The correction check omitted the creature view and preservation checklist.");
  const value = raw as Record<string, unknown>;
  if (value.version !== 1 || !Array.isArray(value.views))
    throw Error("The correction check returned an invalid creature checklist.");
  const controls = expected.submittedControls || [];
  const contractViews = expected.contract?.requested_views || [];
  const expectedViews = CREATURE_VIEW_ORDER.filter((view) => contractViews.includes(view) || controls.length > 0);
  if (value.views.length !== expectedViews.length)
    throw Error("The correction check omitted or added a requested creature view.");
  const seenViews = new Set<CreatureView>();
  const availableCrops = new Set(expected.availableCropViews || []);
  const views = value.views.map((entry: unknown) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      throw Error("The correction check returned an invalid creature view.");
    const item = entry as Record<string, unknown>;
    if (typeof item.view !== "string" || !CREATURE_VIEW_ORDER.includes(item.view as CreatureView) ||
      !expectedViews.includes(item.view as CreatureView) || seenViews.has(item.view as CreatureView))
      throw Error("The correction check returned a missing or duplicate creature view.");
    const view = item.view as CreatureView;
    seenViews.add(view);
    const isRepairView = contractViews.includes(view);
    let boundary: CreatureVisualChecksV1["views"][number]["boundary"];
    if (isRepairView) {
      const rawBoundary = item.boundary;
      if (!rawBoundary || typeof rawBoundary !== "object" || Array.isArray(rawBoundary))
        throw Error("The correction check omitted a requested per-view boundary result.");
      const candidate = rawBoundary as Record<string, unknown>;
      const progress = candidate.progress as Record<string, unknown> | undefined;
      if (typeof candidate.status !== "string" || !CREATURE_BOUNDARY_STATES.includes(candidate.status as typeof CREATURE_BOUNDARY_STATES[number]) ||
        typeof candidate.evidence !== "string" || !candidate.evidence.trim() ||
        !progress || progress.version !== 1 ||
        typeof progress.outcome !== "string" || !["improved", "unchanged", "regressed", "uncertain"].includes(progress.outcome) ||
        typeof progress.evidence !== "string" || !progress.evidence.trim() ||
        typeof candidate.evidence_basis !== "string" ||
        !["whole_sheet", "paired_closeup", "whole_sheet_only", "insufficient"].includes(candidate.evidence_basis))
        throw Error("The correction check returned invalid per-view boundary evidence.");
      let status = candidate.status as typeof CREATURE_BOUNDARY_STATES[number];
      let outcome = progress.outcome as CorrectionProgressV1["outcome"];
      let evidence = candidate.evidence.trim();
      let progressEvidence = progress.evidence.trim();
      if (expected.pass === "overview" && candidate.evidence_basis !== "whole_sheet")
        throw Error("The overview check returned a non-overview evidence basis.");
      if (expected.pass === "detail") {
        if (candidate.evidence_basis === "paired_closeup" && !availableCrops.has(view))
          throw Error("The detail check claimed a close-up that was not supplied.");
        if (candidate.evidence_basis !== "paired_closeup") {
          status = "uncertain";
          outcome = "uncertain";
          evidence += " No paired close-up evidence was available for this view.";
          progressEvidence += " Detail direction remains uncertain without a paired close-up.";
        }
      }
      boundary = {
        status, evidence,
        progress: { version: 1, outcome, evidence: progressEvidence },
        evidence_basis: candidate.evidence_basis as NonNullable<typeof boundary>["evidence_basis"],
      };
    } else if (item.boundary !== undefined) {
      throw Error("The correction check assessed a creature view outside the submitted repair scope.");
    }
    const preservation: CreatureVisualChecksV1["views"][number]["preservation"] = [];
    const expectedPreserved = isRepairView ? expected.contract!.preserved_features : [];
    // A style-only view has no preservation items to assess. Accept an omitted
    // empty list, but never infer missing evidence for a repair's preserved features.
    const rawPreservations = item.preservation === undefined && expectedPreserved.length === 0 ? [] : item.preservation;
    if (!Array.isArray(rawPreservations))
      throw Error("The correction check omitted the preservation checklist.");
    const seenPreserved = new Set<string>();
    for (const rawPreservation of rawPreservations) {
      if (!rawPreservation || typeof rawPreservation !== "object" || Array.isArray(rawPreservation))
        throw Error("The correction check returned an invalid preservation item.");
      const feature = rawPreservation as Record<string, unknown>;
      if (typeof feature.feature !== "string" || !expectedPreserved.includes(feature.feature) || seenPreserved.has(feature.feature) ||
        typeof feature.status !== "string" || !CREATURE_PRESERVATION_STATES.includes(feature.status as typeof CREATURE_PRESERVATION_STATES[number]) ||
        typeof feature.evidence !== "string" || !feature.evidence.trim())
        throw Error("The correction check returned an invalid or duplicate preservation result.");
      seenPreserved.add(feature.feature);
      preservation.push({ feature: feature.feature, status: feature.status as typeof CREATURE_PRESERVATION_STATES[number], evidence: feature.evidence.trim() });
    }
    if (seenPreserved.size !== expectedPreserved.length)
      throw Error("The correction check omitted a preserved creature feature.");
    if (isRepairView && !boundary)
      throw Error("The correction check omitted a requested per-view boundary result.");
    if (!Array.isArray(item.active_targets))
      throw Error("The correction check omitted submitted creature control targets.");
    const activeTargets: CreatureVisualChecksV1["views"][number]["active_targets"] = [];
    const seenControls = new Set<string>();
    for (const rawTarget of item.active_targets) {
      if (!rawTarget || typeof rawTarget !== "object" || Array.isArray(rawTarget))
        throw Error("The correction check returned an invalid submitted control result.");
      const target = rawTarget as Record<string, unknown>;
      const control = controls.find((candidate) => candidate.control_key === target.control_key);
      if (!control || seenControls.has(control.control_key) || target.target !== control.target ||
        typeof target.status !== "string" || !CREATURE_BOUNDARY_STATES.includes(target.status as typeof CREATURE_BOUNDARY_STATES[number]) ||
        typeof target.evidence !== "string" || !target.evidence.trim())
        throw Error("The correction check returned an invalid or duplicate submitted control result.");
      seenControls.add(control.control_key);
      activeTargets.push({ control_key: control.control_key, target: control.target,
        status: target.status as typeof CREATURE_BOUNDARY_STATES[number], evidence: target.evidence.trim() });
    }
    if (seenControls.size !== controls.length)
      throw Error("The correction check omitted a submitted creature control.");
    return { view, ...(boundary ? { boundary } : {}), preservation, active_targets: activeTargets };
  });
  if (seenViews.size !== expectedViews.length) throw Error("The correction check omitted a requested creature view.");
  return { version: 1, views };
}

// A partial, duplicated or malformed review cannot certify the whole request.
export function parseCorrectionReview(text: string, annotations: AnnotationSnapshot[], targets: { annotation_id: string; required_features: string[] }[] = [],
  options: { requireProgress?: boolean; creatureReview?: CreatureReviewExpectation } = {}) {
  const value = jsonObject(text);
  if (!Array.isArray(value.corrections)) throw Error("The correction check returned no checklist.");
  const creatureVisualChecks = options.creatureReview
    ? parseCreatureVisualChecks(value.creature_visual_checks, options.creatureReview)
    : undefined;
  const expected = new Set(annotations.map((annotation) => annotation.id));
  const seen = new Set<string>();
  const corrections: CorrectionReview["corrections"] = value.corrections.map((entry: unknown) => {
    if (!entry || typeof entry !== "object") throw Error("The correction check returned an invalid item.");
    const item = entry as Record<string, unknown>;
    if (typeof item.annotation_id !== "string" || !expected.has(item.annotation_id) || seen.has(item.annotation_id) ||
      typeof item.status !== "string" || !["satisfied", "unmet", "uncertain", "superseded"].includes(item.status) ||
      typeof item.evidence !== "string" || !item.evidence.trim() ||
      typeof item.repair_instruction !== "string" || (item.status === "unmet" && !item.repair_instruction.trim()) ||
      (item.visible_change !== undefined && !["changed", "unchanged", "uncertain"].includes(item.visible_change as string)))
      throw Error("The correction check returned an invalid or duplicate item.");
    const rawProgress = item.progress;
    if ((options.requireProgress && rawProgress === undefined) || rawProgress !== undefined &&
      (!rawProgress || typeof rawProgress !== "object" || Array.isArray(rawProgress) ||
        (rawProgress as Record<string, unknown>).version !== 1 ||
        !["improved", "unchanged", "regressed", "uncertain"].includes(String((rawProgress as Record<string, unknown>).outcome)) ||
        typeof (rawProgress as Record<string, unknown>).evidence !== "string" ||
        !(rawProgress as Record<string, unknown>).evidence ||
        !(rawProgress as Record<string, string>).evidence.trim()))
      throw Error("The correction check returned missing or invalid progress evidence.");
    seen.add(item.annotation_id);
    const remaining = Array.isArray(item.remaining_regions) ? item.remaining_regions.map((rect) =>
      Array.isArray(rect) && rect.length === 4 ? { x: rect[0], y: rect[1], width: rect[2], height: rect[3] } : rect,
    ) : item.remaining_regions;
    if (remaining !== undefined && (!Array.isArray(remaining) || remaining.length > 16 || remaining.some((raw: unknown) => {
      if (!raw || typeof raw !== "object") return true;
      const rect = raw as Record<string, number>;
      return ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
        rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0 ||
        rect.x + rect.width > 1.000001 || rect.y + rect.height > 1.000001;
    }))) throw Error("The correction check returned invalid remaining-defect locations.");
    let status = item.status as CorrectionReview["corrections"][number]["status"];
    let repairInstruction = status === "unmet" ? item.repair_instruction.trim() : "";
    let features: CorrectionReview["corrections"][number]["features"];
    const target = targets.find((target) => target.annotation_id === item.annotation_id);
    if (target && status !== "superseded") {
      if (!Array.isArray(item.features)) throw Error("The correction check omitted the visual target feature checklist.");
      const named = new Set<string>();
      features = item.features.map((raw: unknown) => {
        const feature = raw as Record<string, unknown> | undefined;
        if (!feature || typeof feature.name !== "string" || !target.required_features.includes(feature.name) || named.has(feature.name) ||
          typeof feature.status !== "string" || !["satisfied", "unmet", "uncertain"].includes(feature.status) ||
          typeof feature.evidence !== "string" || !feature.evidence.trim()) throw Error("The correction check returned an invalid visual target feature.");
        named.add(feature.name);
        return { name: feature.name, status: feature.status as "satisfied" | "unmet" | "uncertain", evidence: feature.evidence.trim() };
      });
      if (named.size !== target.required_features.length) throw Error("The correction check omitted a required visual target feature.");
      if (features.some((feature) => feature.status === "unmet")) status = "unmet";
      else if (status === "satisfied" && features.some((feature) => feature.status === "uncertain")) status = "uncertain";
    }
    if (creatureVisualChecks && options.creatureReview) {
      const contract = options.creatureReview.contract;
      if (contract?.correction_id === item.annotation_id) {
        const boundaryChecks = creatureVisualChecks.views.flatMap((view) => view.boundary ? [{ view: view.view, ...view.boundary }] : []);
        if (boundaryChecks.some((check) => check.status === "unmet")) {
          status = "unmet";
          const missingViews = boundaryChecks.filter((check) => check.status === "unmet").map((check) => check.view);
          repairInstruction ||= "Reduce the named boundary prominence in the " + missingViews.join(", ") +
            " view" + (missingViews.length === 1 ? "" : "s") + " while preserving the listed features.";
        } else if (boundaryChecks.some((check) => check.status === "uncertain") && status === "satisfied") {
          status = "uncertain";
        }
      }
      const activeControl = options.creatureReview.submittedControls?.find((control) => control.annotation_id === item.annotation_id);
      if (activeControl) {
        const checks = creatureVisualChecks.views.flatMap((view) => view.active_targets
          .filter((target) => target.control_key === activeControl.control_key).map((target) => ({ view: view.view, ...target })));
        if (checks.some((check) => check.status === "unmet")) {
          status = "unmet";
          const missingViews = checks.filter((check) => check.status === "unmet").map((check) => check.view);
          repairInstruction ||= "The submitted " + activeControl.label + " target " + activeControl.target +
            " remains unmet in the " + missingViews.join(", ") + " view" + (missingViews.length === 1 ? "" : "s") + ".";
        } else if (checks.some((check) => check.status === "uncertain") && status === "satisfied") {
          status = "uncertain";
        }
      }
    }
    const missing = features?.filter((feature) => feature.status === "unmet") || [];
    return {
      annotation_id: item.annotation_id,
      status,
      evidence: item.evidence.trim(),
      repair_instruction: status === "unmet" ? repairInstruction || "Rebuild the wall planes to make these missing structural features visible: " +
        missing.map((feature) => feature.name.replaceAll("_", " ") + " (" + feature.evidence + ")").join("; ") + "." : "",
      ...(item.visible_change !== undefined ? { visible_change: item.visible_change as "changed" | "unchanged" | "uncertain" } : {}),
      ...(rawProgress !== undefined ? { progress: { ...(rawProgress as CorrectionProgressV1), evidence: (rawProgress as CorrectionProgressV1).evidence.trim() } } : {}),
      ...(Array.isArray(remaining) ? { remaining_regions: remaining.map((rect) => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })) } : {}),
      ...(features ? { features } : {}),
    };
  });
  if (seen.size !== expected.size) throw Error("The correction check omitted a highlighted request.");
  const status: CorrectionReview["status"] = corrections.some((item) => item.status === "unmet")
    ? "needs_changes" : corrections.some((item) => item.status === "uncertain") ? "uncertain" : "passed";
  return { status, corrections, ...(creatureVisualChecks ? { creature_visual_checks: creatureVisualChecks } : {}) };
}

function reconcileCreatureVisualChecks(
  assessments: CorrectionAssessment[],
  expectation: Pick<CreatureReviewExpectation, "contract" | "submittedControls">,
  conditionalOverviewOnly = false,
) {
  const observations = assessments.map((assessment) => assessment.creature_visual_checks).filter((item): item is CreatureVisualChecksV1 => !!item);
  if (!observations.length) return undefined;
  const disagreements = new Set<string>();
  const viewIds = [...new Set(observations.flatMap((checks) => checks.views.map((view) => view.view)))];
  const views: CreatureVisualChecksV1["views"] = viewIds.map((view) => {
    const perPass = observations.map((checks) => checks.views.find((item) => item.view === view));
    const compare = <T extends { status: string; evidence: string }>(items: (T | undefined)[], passNames: string[]) => {
      const complete = items.length === 2 && items.every(Boolean);
      const agrees = complete && items[0]!.status === items[1]!.status;
      return {
        status: agrees ? items[0]!.status : conditionalOverviewOnly && items.length === 1 && items[0] ? items[0].status : "uncertain",
        evidence: items.map((item, index) => passNames[index] + ": " + (item?.evidence || "No usable assessment.")).join("\n"),
        disagrees: complete && !agrees,
      };
    };
    const passNames = assessments.filter((assessment) => assessment.creature_visual_checks).map((assessment) => assessment.pass);
    const rawViews = perPass.filter((item): item is NonNullable<typeof item> => !!item);
    const boundaryItems = rawViews.map((item) => item.boundary);
    let boundary: CreatureVisualChecksV1["views"][number]["boundary"];
    if (boundaryItems.some(Boolean)) {
      const completion = compare(boundaryItems.map((item) => item && ({ status: item.status, evidence: item.evidence })), passNames);
      const progress = compare(boundaryItems.map((item) => item && ({ status: item.progress.outcome, evidence: item.progress.evidence })), passNames);
      const completeTwoPasses = boundaryItems.length === 2 && boundaryItems.every(Boolean);
      const evidenceBasis = boundaryItems.length === 2 && boundaryItems.every(Boolean) &&
        boundaryItems.some((item) => item!.evidence_basis === "whole_sheet_only" || item!.evidence_basis === "insufficient")
        ? "whole_sheet_only" as const
        : boundaryItems.length === 2 && boundaryItems.every(Boolean) ? "combined" as const
          : boundaryItems[0]?.evidence_basis || "insufficient";
      boundary = {
        status: completion.status as NonNullable<typeof completion.status> extends string ? "satisfied" | "unmet" | "uncertain" : never,
        progress: { version: 1, outcome: (progress.status === "improved" || progress.status === "unchanged" || progress.status === "regressed"
          ? progress.status : "uncertain"), evidence: progress.evidence },
        evidence: completion.evidence,
        evidence_basis: completeTwoPasses ? evidenceBasis : "insufficient",
      };
      if (completion.disagrees || progress.disagrees) disagreements.add(expectation.contract?.correction_id || "");
    }
    const preservationFeatures = [...new Set(rawViews.flatMap((item) => item.preservation.map((feature) => feature.feature)))];
    const preservation = preservationFeatures.map((feature) => {
      const items = perPass.map((item) => item?.preservation.find((candidate) => candidate.feature === feature));
      const result = compare(items.map((item) => item && ({ status: item.status, evidence: item.evidence })), passNames);
      if (result.disagrees && expectation.contract) disagreements.add(expectation.contract.correction_id);
      return { feature, status: result.status as CreatureVisualChecksV1["views"][number]["preservation"][number]["status"], evidence: result.evidence };
    });
    const controlKeys = [...new Set(rawViews.flatMap((item) => item.active_targets.map((target) => target.control_key)))];
    const active_targets = controlKeys.map((control_key) => {
      const control = expectation.submittedControls?.find((item) => item.control_key === control_key);
      const items = perPass.map((item) => item?.active_targets.find((candidate) => candidate.control_key === control_key));
      const result = compare(items.map((item) => item && ({ status: item.status, evidence: item.evidence })), passNames);
      if (result.disagrees && control) disagreements.add(control.annotation_id);
      return { control_key, target: control?.target ?? items.find(Boolean)?.target ?? 0,
        status: result.status as CreatureVisualChecksV1["views"][number]["active_targets"][number]["status"], evidence: result.evidence };
    });
    return { view, ...(boundary ? { boundary } : {}), preservation, active_targets };
  });
  const needsAttention = views.some((view) =>
    view.boundary?.status === "uncertain" || view.boundary?.progress.outcome === "regressed" ||
    view.preservation.some((item) => item.status !== "preserved") ||
    view.active_targets.some((item) => item.status !== "satisfied"));
  return { checks: { version: 1 as const, views }, disagreements: [...disagreements].filter(Boolean), needsAttention };
}

export function reconcileCorrections(
  assessments: CorrectionAssessment[],
  annotations: AnnotationSnapshot[],
  options: { conditionalOverviewOnly?: boolean; requireBothPasses?: boolean; creatureReview?: Pick<CreatureReviewExpectation, "contract" | "submittedControls"> } = {},
) {
  const creatureResult = options.creatureReview
    ? reconcileCreatureVisualChecks(assessments, options.creatureReview, options.conditionalOverviewOnly)
    : undefined;
  const disagreements: string[] = creatureResult?.disagreements || [];
  const requiredPassFailed = options.requireBothPasses && (assessments.length !== 2 || assessments.some((assessment) =>
    assessment.status === "failed" || !!assessment.error));
  const onePassUnmet = options.conditionalOverviewOnly && assessments.length === 1 &&
    shouldSkipCorrectionDetail(assessments[0], annotations.map((annotation) => annotation.id), false);
  const observationsByCorrection: CorrectionReview["corrections"] = annotations.map((annotation) => {
    const observations = assessments.map((pass) => pass.corrections.find((c) => c.annotation_id === annotation.id));
    const agree = observations.length === 2 && observations.every(Boolean) && observations[0]!.status === observations[1]!.status ||
      !!onePassUnmet && observations.length === 1 && observations[0]?.status === "unmet";
    if (assessments.length === 2 && !agree) disagreements.push(annotation.id);
    const passProgress = observations.map((observation) => observation?.progress);
    const hasProgress = passProgress.some(Boolean);
    const progress = hasProgress ? {
      version: 1 as const,
      outcome: passProgress.length === 2 && passProgress.every(Boolean) && passProgress[0]!.outcome === passProgress[1]!.outcome
        ? passProgress[0]!.outcome : passProgress.length === 1 && passProgress[0] ? passProgress[0].outcome : "uncertain" as const,
      evidence: assessments.map((pass, index) => `${pass.pass}: ${passProgress[index]?.evidence || "No progress evidence."}`).join("\n"),
    } : undefined;
    const featureNames = [...new Set(observations.flatMap((observation) => observation?.features?.map((feature) => feature.name) || []))];
    const features = featureNames.map((name) => {
      const pairs = observations.map((observation) => observation?.features?.find((feature) => feature.name === name));
      return { name, status: pairs.length === 2 && pairs.every(Boolean) && pairs[0]!.status === pairs[1]!.status ? pairs[0]!.status : "uncertain" as const,
        evidence: assessments.map((pass, index) => `${pass.pass}: ${pairs[index]?.evidence || "No feature assessment."}`).join("\n") };
    });
    return { annotation_id: annotation.id, status: agree ? observations[0]!.status : "uncertain",
      evidence: assessments.map((pass, index) => `${pass.pass}: ${observations[index]?.evidence || pass.error || "No usable assessment."}`).join("\n"),
      visible_change: assessments.length === 2 && agree && observations[0]!.visible_change && observations[0]!.visible_change === observations[1]!.visible_change
        ? observations[0]!.visible_change : "uncertain",
      ...(progress ? { progress } : {}),
      ...(features.length ? { features } : {}),
      remaining_regions: observations.flatMap((observation) => observation?.remaining_regions || []),
      repair_instruction: agree && observations[0]!.status === "unmet" ? observations[0]!.repair_instruction : "" };
  });
  const pending = unresolvedCorrections({ corrections: observationsByCorrection, assessments });
  const corrections = observationsByCorrection.map((correction) =>
    pending.find((item) => item.annotation_id === correction.annotation_id) || correction);
  const status: CorrectionReview["status"] = requiredPassFailed || assessments.every((a) => a.status === "failed") ? "failed"
    : corrections.some((c) => c.status === "unmet") ? "needs_changes"
    : corrections.some((c) => c.status === "uncertain") || creatureResult?.needsAttention ? "uncertain" : "passed";
  return { status, corrections, disagreements,
    ...(creatureResult ? { creature_visual_checks: creatureResult.checks } : {}) };
}
