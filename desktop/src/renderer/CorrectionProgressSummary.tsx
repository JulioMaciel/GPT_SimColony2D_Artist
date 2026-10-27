import type { Job } from "../shared/types";
import { CONTROLS } from "../shared/art";
import { CREATURE_CONTROLS, isCreature } from "../shared/creatures";
import { correctionEffortSummary, correctionProgressSummary, type TokenUsageTotal } from "../shared/correction-effort";

const formatDuration = (milliseconds: number) => {
  if (milliseconds < 1_000) return `${Math.round(milliseconds)} ms`;
  const seconds = milliseconds / 1_000;
  return seconds < 60 ? `${seconds.toFixed(1)} s` : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`;
};

function formatTokens(summary: TokenUsageTotal) {
  if (summary.inputTokens === null && summary.outputTokens === null && summary.totalTokens === null)
    return "unavailable";
  const detail = summary.inputTokens !== null || summary.outputTokens !== null
    ? `${summary.inputTokens === null ? "input unavailable" : `${summary.inputTokens.toLocaleString()} input`} · ${summary.outputTokens === null ? "output unavailable" : `${summary.outputTokens.toLocaleString()} output`} tokens`
    : `${summary.totalTokens!.toLocaleString()} reported tokens`;
  return summary.requestCount !== null && summary.measuredRequests < summary.requestCount
    ? `${detail} · usage missing for ${summary.requestCount - summary.measuredRequests} request${summary.requestCount - summary.measuredRequests === 1 ? "" : "s"}`
    : detail;
}

export function correctionStopDescription(job: Job) {
  const reason = job.automatic_correction?.stop_reason;
  switch (reason) {
    case "no_improvement": return { label: "Stopped: no improvement", next: "Edit the correction or review its locations before generating another image." };
    case "regressed": return { label: "Stopped: the requested feature regressed", next: "Review the changed areas and revise the correction before generating again." };
    case "stalled": return { label: "Stopped: no confirmed progress", next: "Edit the correction before another image; an unchanged retry is unlikely to help." };
    case "review_required": return { label: "Automatic images stopped for review", next: "Compare the findings below, then edit a correction or recheck uncertain evidence." };
    case "check_failed": return { label: "Stopped: the correction check failed", next: "Recheck the saved result with the text-only check." };
    case "limit": return { label: `Stopped at the ${job.automatic_correction?.limit || "saved"}-image correction limit`, next: "Choose one remaining correction for a focused repair, or edit its instruction first." };
    case "cancelled": return { label: "Automatic corrections cancelled", next: "Review any saved result and decide what should change before continuing." };
    case "generation_failed": return { label: "Stopped: image generation failed", next: "Review the saved error above, then retry if the request is still correct." };
    case "preparation_failed": return { label: "Stopped: the follow-up could not be prepared", next: "Review the correction location and request details before starting a new refinement." };
    case "feedback_changed": return { label: "Stopped because the active correction changed", next: "Check the current correction notes and submit only the changes still needed." };
    case "targeted_repair_review": return job.correction_only
      ? { label: "Stopped after one focused repair image", next: "Compare the repaired area with its Parent before choosing the next edit. Deferred sliders remain pending." }
      : { label: "Stopped after one targeted repair image", next: "Inspect the mask, N/E/S close-ups, and preservation evidence before choosing a next edit." };
    case "passed": return { label: "Automatic checks passed", next: "Review this candidate, then choose whether to keep it." };
    default:
      if (job.automatic_correction?.next_job_id) return { label: "Automatic follow-up image saved", next: "Select the newer version to see its result and why the chain stopped." };
      if (job.automatic_correction && job.automatic_correction.attempt > 0)
        return { label: "No stop reason was saved for this historical follow-up", next: "Review the saved result and checks before continuing." };
      return { label: "Manual refinement", next: "Review the saved result before deciding whether to keep or refine it." };
  }
}

function selectedControls(job: Job) {
  if (job.control_intent?.controls?.length) return job.control_intent.controls.map((control) => ({
    key: control.control_key,
    label: control.label,
    from: control.from_value,
    selected: control.selected_value,
    effective: job.targets[control.control_key],
    disposition: control.disposition,
  }));
  const entries = [
    ...(job.control_requests || []).map((control) => ({ ...control, disposition: "submitted" as const })),
    ...(job.deferred_controls || []).map((control) => ({ ...control, disposition: "deferred" as const })),
  ];
  return entries.map((control) => ({
    key: control.control_key,
    label: undefined,
    from: control.from_value,
    selected: control.to_value,
    effective: job.targets[control.control_key],
    disposition: control.disposition,
  }));
}

function requestText(job: Job) {
  if (job.creature_repair_contract) return {
    original: job.creature_repair_contract.original_comment,
    instruction: job.creature_repair_contract.interpreted_instruction,
  };
  const request = (job.annotation_snapshots || []).filter((annotation) => annotation.comment || annotation.instruction);
  const original = request.map((annotation) => annotation.comment).filter(Boolean).join(" · ");
  const instructions = [...new Set(request.map((annotation) => annotation.instruction).filter(Boolean))].join(" · ");
  return { original: original || job.note || "No saved correction text", instruction: instructions || job.note || "" };
}

function formatStopLabel(job: Job) {
  return correctionStopDescription(job);
}

export function CorrectionProgressSummary({
  job,
  revisionNumber,
  verdict,
  onEditInstruction,
  editAnnotationId,
  compact = false,
}: {
  job: Job;
  revisionNumber?: number;
  verdict?: "passed" | "needs_changes" | "uncertain" | "failed";
  onEditInstruction?: (annotationId: string) => void;
  editAnnotationId?: string;
  compact?: boolean;
}) {
  const effort = correctionEffortSummary(job);
  const change = requestText(job);
  const controls = selectedControls(job);
  const controlDefinitions = isCreature(job.scene_snapshot) ? CREATURE_CONTROLS : CONTROLS;
  const controlLabel = (key: string, fallback?: string) => {
    if (fallback) return fallback;
    const definition = controlDefinitions.find((entry) => Array.isArray(entry)
      ? entry[0] === key
      : "key" in entry && entry.key === key);
    return Array.isArray(definition) ? String(definition[1])
      : definition && "label" in definition ? String(definition.label) : key;
  };
  const automatic = job.automatic_correction;
  const origin = automatic && automatic.attempt > 0
    ? `Automatic follow-up · image ${automatic.attempt} of ${automatic.limit}`
    : job.generation_strategy === "creature_masked_edit" ? "Manual targeted repair"
      : "Manual image request";
  const progress = correctionProgressSummary(job);
  const stop = formatStopLabel(job);
  const verdictText = verdict === "passed" ? "Requested change appears satisfied"
    : verdict === "needs_changes" ? "Requested change remains unmet"
      : verdict === "uncertain" ? "Check could not confirm the result"
        : verdict === "failed" ? "Check failed"
          : job.correction_review ? "Check result saved" : "Not checked";
  const imageCount = effort.imageRequests === null ? "unavailable" : effort.imageRequests.toLocaleString();
  const reviewCount = effort.reviewCalls === null ? "unavailable" : effort.reviewCalls.toLocaleString();
  const generationTime = effort.generationMs === null
    ? effort.imageRequests === 0 ? "not run" : "unavailable"
    : formatDuration(effort.generationMs);
  const reviewTime = effort.reviewCalls === 0 ? "not run"
    : effort.reviewMs === null ? "unavailable" : formatDuration(effort.reviewMs);
  const totalTime = effort.totalCallMs === null ? "unavailable"
    : formatDuration(effort.totalCallMs);
  const generationTokens = formatTokens(effort.generationResponseTokens);
  const imageTokens = formatTokens(effort.imageToolTokens);
  const reviewTokens = formatTokens(effort.reviewResponseTokens);
  const costText = effort.generationCostUsd === null ? "unavailable"
    : `$${effort.generationCostUsd.toFixed(4)} image-generation estimate${effort.generationCostComplete ? "" : " (partial)"}`;

  if (!compact) return <details className="review-run-details">
    <summary>Request & run details</summary>
    <div className="review-run-content">
      <h3>{revisionNumber ? `V${revisionNumber} request` : "Saved request"}</h3>
      <p className="review-secondary">{origin}</p>
      {change.original !== "No saved correction text" && <p><b>Requested:</b> {change.original}</p>}
      {change.instruction && change.instruction !== change.original && <p><b>Instruction used:</b> {change.instruction}</p>}
      <p><b>Progress:</b> {progress}</p>
      {!!controls.length && <>
        <h3>Control values · {controls.length}</h3>
        <p className="review-secondary">Selected values describe the request. Findings above show what the image achieved.</p>
        <ul className="review-control-values">{controls.map((control) => <li key={control.key}>
          <b>{controlLabel(control.key, control.label)}</b>: selected {control.selected}; used {Number.isFinite(control.effective) ? control.effective : "unavailable"} · {control.disposition}
        </li>)}</ul>
        {controls.some((control) => control.disposition === "deferred") && <button type="button"
          onClick={() => document.querySelector(".sliders-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" })}>Review pending controls</button>}
      </>}
      <h3>Usage & timing</h3>
      <p><b>Recorded effort:</b> {imageCount} image request{effort.imageRequests === 1 ? "" : "s"} · {reviewCount} review call{effort.reviewCalls === 1 ? "" : "s"}</p>
      {effort.unconfirmedReviewAttempts > 0 && <p>{effort.unconfirmedReviewAttempts} review attempts without response evidence</p>}
      <dl className="review-metrics">
        <div><dt>Generation</dt><dd>{generationTime}</dd></div>
        <div><dt>Review calls</dt><dd>{reviewTime}</dd></div>
        <div><dt>Total call time</dt><dd>{totalTime}</dd></div>
        <div><dt>Image cost</dt><dd>{costText}</dd></div>
        <div><dt>Review cost</dt><dd>Unavailable</dd></div>
      </dl>
      <p><b>Generation tokens:</b> {generationTokens}</p>
      <p><b>Image tool tokens:</b> {imageTokens}</p>
      <p><b>Review tokens:</b> {reviewTokens}</p>
      <small>Times sum individual calls; parallel checks can overlap. Unavailable measurements are not zero.</small>
    </div>
  </details>;

  return <div className={`correction-summary${compact ? " compact" : ""}`} aria-label="Correction request and effort summary">
    <div className="correction-summary-heading">
      <strong>{revisionNumber ? `V${revisionNumber} request` : "Saved request"}</strong>
      <span>{origin}</span>
    </div>
    <p><b>Requested:</b> {change.original}</p>
    {change.instruction && change.instruction !== change.original && <p><b>Instruction used:</b> {change.instruction}</p>}
    <p className="correction-summary-verdict"><b>Result:</b> {verdictText} · <b>Progress:</b> {progress}</p>
    {!!controls.length && <details className="correction-summary-controls" open={!compact && controls.some((control) => control.disposition === "deferred")}>
      <summary>Control values for this image ({controls.length})</summary>
      <ul>{controls.map((control) => <li key={control.key}>
        <b>{controlLabel(control.key, control.label)}</b>: selected {control.selected}; used {Number.isFinite(control.effective) ? control.effective : "unavailable"} · {control.disposition}
      </li>)}</ul>
      {controls.some((control) => control.disposition === "deferred") && <div className="correction-summary-pending">
        <span>Deferred selections remain available in the refinement controls for a later image.</span>
        <button type="button" onClick={() => document.querySelector(".refinement-panel")?.scrollIntoView({ behavior: "smooth", block: "center" })}>Review pending controls</button>
      </div>}
    </details>}
    <p className="correction-summary-stop"><b>{stop.label}.</b> {stop.next}
      {onEditInstruction && editAnnotationId && ["no_improvement", "regressed", "stalled", "review_required"].includes(automatic?.stop_reason || "") &&
        <> <button type="button" onClick={() => onEditInstruction(editAnnotationId)}>Edit correction</button></>}
    </p>
    {!compact && <div className="correction-summary-effort">
      <p><b>Recorded effort:</b> {imageCount} image request{effort.imageRequests === 1 ? "" : "s"} · {reviewCount} review call{effort.reviewCalls === 1 ? "" : "s"}
        {effort.unconfirmedReviewAttempts > 0 && ` · ${effort.unconfirmedReviewAttempts} review attempt${effort.unconfirmedReviewAttempts === 1 ? "" : "s"} without response evidence`}</p>
      <p><b>Time:</b> generation {generationTime} · review calls {reviewTime} · total call time {totalTime}</p>
      <p><b>Usage by scope:</b> generation response {generationTokens}; image tool {imageTokens}; review responses {reviewTokens}.</p>
      <p><b>Cost:</b> image generation {costText}; review cost unavailable.</p>
      <small>Call times are summed; parallel checks can overlap. Missing measurements and costs are unavailable, not zero.</small>
    </div>}
  </div>;
}
