import type { AnnotationSnapshot, CorrectionReview, CorrectionAssessment, CorrectionProgressV1 } from "../shared/types";
import { jsonObject } from "./provider";
import { shouldSkipCorrectionDetail, unresolvedCorrections } from "../shared/corrections";
export { sameCorrection } from "../shared/corrections";

// A partial, duplicated or malformed review cannot certify the whole request.
export function parseCorrectionReview(text: string, annotations: AnnotationSnapshot[], targets: { annotation_id: string; required_features: string[] }[] = [],
  options: { requireProgress?: boolean } = {}) {
  const value = jsonObject(text);
  if (!Array.isArray(value.corrections)) throw Error("The correction check returned no checklist.");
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
    const remaining = item.remaining_regions;
    if (remaining !== undefined && (!Array.isArray(remaining) || remaining.length > 16 || remaining.some((raw: unknown) => {
      if (!raw || typeof raw !== "object") return true;
      const rect = raw as Record<string, number>;
      return ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
        rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0 ||
        rect.x + rect.width > 1.000001 || rect.y + rect.height > 1.000001;
    }))) throw Error("The correction check returned invalid remaining-defect locations.");
    let status = item.status as CorrectionReview["corrections"][number]["status"];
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
    const missing = features?.filter((feature) => feature.status === "unmet") || [];
    return {
      annotation_id: item.annotation_id,
      status,
      evidence: item.evidence.trim(),
      repair_instruction: status === "unmet" ? item.repair_instruction.trim() || `Rebuild the wall planes to make these missing structural features visible: ${missing.map((feature) => `${feature.name.replaceAll("_", " ")} (${feature.evidence})`).join("; ")}.` : "",
      ...(item.visible_change !== undefined ? { visible_change: item.visible_change as "changed" | "unchanged" | "uncertain" } : {}),
      ...(rawProgress !== undefined ? { progress: { ...(rawProgress as CorrectionProgressV1), evidence: (rawProgress as CorrectionProgressV1).evidence.trim() } } : {}),
      ...(Array.isArray(remaining) ? { remaining_regions: remaining.map((rect) => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })) } : {}),
      ...(features ? { features } : {}),
    };
  });
  if (seen.size !== expected.size) throw Error("The correction check omitted a highlighted request.");
  const status: CorrectionReview["status"] = corrections.some((item) => item.status === "unmet")
    ? "needs_changes" : corrections.some((item) => item.status === "uncertain") ? "uncertain" : "passed";
  return { status, corrections };
}

export function reconcileCorrections(
  assessments: CorrectionAssessment[],
  annotations: AnnotationSnapshot[],
  options: { conditionalOverviewOnly?: boolean; requireBothPasses?: boolean } = {},
) {
  const disagreements: string[] = [];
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
    : corrections.some((c) => c.status === "uncertain") ? "uncertain" : "passed";
  return { status, corrections, disagreements };
}
