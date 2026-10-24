import { CONTROLS, normalizeWeights } from "../shared/art";
import { CREATURE_CONTROLS, normalizeCreatureWeights, type StudioModule } from "../shared/creatures";
import type { ControlRequest, DeferredControl, Job, Revision, Weights } from "../shared/types";
import { controlInstructions } from "./direction-parameters";

/** Saved targets describe intent, not proof that the image implemented it. */
export function pendingControlRequests(module: StudioModule, targets: Weights, parent: Revision | undefined, parentJob?: Job, history: Job[] = []): ControlRequest[] {
  if (!parent) return [];
  const normalize = module === "creatures" ? normalizeCreatureWeights : normalizeWeights;
  const selected = normalize(targets), before = normalize(parent.targets);
  const requests: ControlRequest[] = [];
  for (const [key, label] of module === "creatures" ? CREATURE_CONTROLS : CONTROLS) {
    const changed = selected[key] !== before[key];
    const deferred = matchingDeferredControl(key, selected[key], before[key], parentJob, history, parent.scene_id);
    let baseline = deferred ? { ...before, [key]: deferred.from_value } : changed ? before : undefined;
    let sourceRevision = deferred?.revision_id || parent.id;
    if (!changed && !deferred) {
      let owner = parentJob;
      const visited = new Set<string>();
      while (owner && !visited.has(owner.id) && owner.scene_id === parent.scene_id && normalize(owner.targets)[key] === selected[key]) {
        visited.add(owner.id);
        const verdict = owner.correction_review?.corrections.find((item) => item.annotation_id === `control-${key}`)?.status;
        if (["satisfied", "superseded"].includes(verdict || "")) break;
        const prior = owner.control_requests?.find((request) => request.control_key === key && request.to_value === selected[key]);
        if (prior) { requests.push(structuredClone(prior)); break; }
        const legacyBefore = owner.parent_id && owner.parent_snapshot && typeof owner.parent_snapshot === "object"
          ? (owner.parent_snapshot as Revision).targets : undefined;
        if (legacyBefore?.[key] !== undefined && normalize(legacyBefore)[key] !== selected[key]) {
          baseline = normalize(legacyBefore); sourceRevision = owner.parent_id; break;
        }
        const parentId = owner.parent_id;
        owner = parentId ? history.find((job) => job.result_revision_id === parentId) : undefined;
      }
    }
    if (!baseline) continue;
    const instruction = controlInstructions(module, selected, baseline, { keys: [key] }).split("\n")
      .filter((line) => line.startsWith("- ")).join("\n");
    if (!instruction) continue;
    requests.push({ id: `control-${key}`, control_key: key, label, revision_id: sourceRevision,
      from_value: baseline[key], to_value: selected[key], comment: instruction, instruction,
      turns: [], status: "ready" });
  }
  return requests;
}

function matchingDeferredControl(key: string, selectedValue: number, parentValue: number,
  parentJob: Job | undefined, history: Job[], sceneId: string): DeferredControl | undefined {
  let owner = parentJob;
  const visited = new Set<string>();
  while (owner && !visited.has(owner.id) && owner.scene_id === sceneId) {
    visited.add(owner.id);
    const deferred = owner.deferred_controls?.find((item) => item.control_key === key && item.to_value === selectedValue &&
      item.from_value === parentValue);
    if (deferred) return deferred;
    const parentId = owner.parent_id;
    owner = parentId ? history.find((job) => job.result_revision_id === parentId) : undefined;
  }
  return undefined;
}
