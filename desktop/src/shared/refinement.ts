import type { AnnotationSnapshot, ControlRequest, Draft, Job } from "./types";
import { isWallMode, type WallMode } from "./wall-target";

/** Empty is an explicit reset; missing on older jobs means continue up this branch. */
export function inheritedWallMode(job: Job | undefined, history: Job[]): WallMode | "" {
  const seen = new Set<string>();
  const sceneId = job?.scene_id;
  while (job && job.scene_id === sceneId && !seen.has(job.id)) {
    seen.add(job.id);
    if (job.wall_mode === "" || isWallMode(job.wall_mode)) return job.wall_mode;
    if (isWallMode(job.wall_convention?.mode)) return job.wall_convention!.mode;
    const parentId: string = job.parent_id;
    job = parentId ? history.find((candidate) => candidate.result_revision_id === parentId) : undefined;
  }
  return "";
}

export function correctionScope(annotations: AnnotationSnapshot[], focus = "") {
  const corrections = annotations.filter((annotation) => !focus || annotation.id === focus)
    .map((annotation) => [annotation.id, annotation.comment, annotation.instruction,
      annotation.turns.filter((turn) => turn.role === "user").map((turn) => turn.text)])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return corrections.length ? JSON.stringify({ focus, corrections }) : "[]";
}

export function restoredControlSelection(draft: Draft | undefined, job: Job | undefined, scope: string) {
  const hasCorrections = scope !== "[]";
  // A previous include-all decision is scoped to its correction text. Old drafts
  // without that provenance must not turn a newly highlighted repair into a global edit.
  if (hasCorrections && draft?.control_scope !== scope) return {
    choices: Object.fromEntries([...(job?.control_requests || []), ...(job?.deferred_controls || [])]
      .map((control) => [control.control_key, "defer" as const])),
    includeAll: false,
  };
  return {
    choices: draft?.control_choices ?? job?.control_intent?.overrides ?? Object.fromEntries([
      ...(job?.control_requests || []).map((control) => [control.control_key, "submit" as const]),
      ...(job?.deferred_controls || []).map((control) => [control.control_key, "defer" as const]),
    ]),
    includeAll: draft?.include_style_changes ?? (!hasCorrections && (job?.control_intent?.include_all ?? job?.include_style_changes)) ?? false,
  };
}

export function carriedControlGroups(controls: ControlRequest[], parentId: string) {
  const groups = new Map<string, ControlRequest[]>();
  for (const control of controls) {
    if (!control.revision_id || control.revision_id === parentId) continue;
    groups.set(control.revision_id, [...(groups.get(control.revision_id) || []), control]);
  }
  return [...groups].map(([revisionId, requests]) => ({ revisionId, requests }));
}
