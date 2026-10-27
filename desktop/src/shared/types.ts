import type { CreatureDesign, CreatureInput, StudioModule } from "./creatures";
export type Weights = Record<string, number>;
export interface RecordBase {
  id: string;
  created_at: string;
  _frozen_payloads?: Record<string, FrozenPayloadReference>;
  [key: string]: unknown;
}
export interface FrozenPayloadReference {
  version: 1;
  format: "json" | "text";
  path: string;
  sha256: string;
  bytes: number;
}
export interface Scene extends RecordBase {
  module?: StudioModule;
  creature?: CreatureDesign;
  terrain?: TerrainDesign;
  paths?: TerrainDesign & { layout: "cardinal-16-v1" };
  walls?: TerrainDesign & { layout: "wall-cardinal-16-v1" };
  title: string;
  brief: string;
  tags: string[];
  aspect: string;
  accepted_revision_id: string;
  updated_at: string;
  biome?: string;
  style_practice?: boolean;
  random_scene?: boolean;
  random_setting_id?: string;
  scene_sample_ids?: string[];
}
export interface TerrainDesign {
  source_scene_id: string;
  source_revision_id: string;
  source_sha256: string;
  points: Point[];
  regions?: NormalizedBounds[];
  crop: PixelRect;
  description: string;
}
export interface Revision extends RecordBase {
  module?: StudioModule;
  creature?: CreatureDesign;
  scene_id: string;
  parent_id: string;
  job_id: string;
  status: "candidate" | "accepted" | "rejected";
  image_path: string;
  thumbnail_path: string;
  targets: Weights;
  prompt: string;
  guide_ids: string[];
  reference_ids: string[];
  sha256: string;
  width: number;
  height: number;
  style_session_id?: string;
}
export type StyleAnchorTopic = "wall" | "plant" | "terrain" | "prop";
export interface NormalizedBounds { x: number; y: number; width: number; height: number }
export interface Reference extends RecordBase {
  scene_id: string;
  role: string;
  title: string;
  image_path: string;
  sha256?: string;
  width?: number;
  height?: number;
  active?: boolean;
  generation_use?: boolean;
  target_annotation_ids?: string[];
  required_features?: string[];
  wall_targets?: import("./wall-target").WallTargetSpec[];
  wall_convention?: import("./wall-target").WallConvention;
  anchor_topic?: StyleAnchorTopic;
  anchor_note?: string;
  sample_id?: string;
  sample_note?: string;
  source_scene_id?: string;
  source_revision_id?: string;
  source_learning_session_id?: string;
  source_sha256?: string;
  bounds?: NormalizedBounds;
}
export interface Guide extends RecordBase {
  text: string;
  scope: "global" | "environment" | "scene" | "creature";
  scene_id: string;
  status: string;
  parent_id: string;
  rules?: GuideRule[];
}
export interface PromptCacheSettings {
  mode: "explicit";
  ttl: "30m";
}
export interface PromptReferenceIdentityV4 {
  id: string;
  role: string;
  sha256: string;
  image_detail: "auto" | "low" | "high" | "original";
}
export interface StablePrefixPayloadIdentityV1 {
  schema: "stable-prefix/v1";
  ordered_message_roles: ["developer", "user", "user"];
  ordered_reference_roles: string[];
  breakpoint_after: "stable-user-context";
  cache: PromptCacheSettings;
  stable: {
    developer_policy_sha256: string;
    user_content_sha256: string;
    guides: { id: string; scope: Guide["scope"]; sha256: string }[];
    references: PromptReferenceIdentityV4[];
  };
  dynamic: {
    user_content_sha256: string;
    references: PromptReferenceIdentityV4[];
  };
}
export interface FrozenPromptStructureV4 {
  version: 4;
  developer_policy: string;
  stable_user_content: string;
  dynamic_user_content: string;
  /** Combined display form retained for existing prompt inspection surfaces. */
  user_content: string;
  stable_input_hash: string;
  payload_identity: StablePrefixPayloadIdentityV1;
  payload_identity_hash: string;
  cache: PromptCacheSettings;
  checks?: {
    developer_policy: string;
    overview_content: string;
    detail_content: string;
    cache: PromptCacheSettings;
  };
}
export interface GuideRule {
  id: string;
  text: string;
  applies_to: string;
  source: { kind: "manual" | "seed" | "highlight" | "reference" | "score"; id: string };
  contributors?: {
    source: GuideRule["source"];
    applies_to: string;
    confidence: "explicit" | "inferred";
  }[];
  confidence: "explicit" | "inferred";
  status: "active" | "superseded" | "retired";
  superseded_by?: string;
}
export const PREFERENCE_REVIEW_CONTRACT_VERSION = "preference-review/v2" as const;
export const SCORE_LEARNING_DELTA_CONTRACT_VERSION = "score-learning-delta/v1" as const;
export type PreferenceReviewDecision = "add" | "covered" | "local" | "replace" | "conflict" | "uncertain";
export interface PreferenceReviewRuleEntry {
  citation_id: string;
  rule_id: string;
  text: string;
  origin: "editable_guide" | "protected_policy";
  eligible_for_replacement: boolean;
  applies_to?: string;
  status?: GuideRule["status"];
  source?: GuideRule["source"];
  contributors?: readonly NonNullable<GuideRule["contributors"]>[number][];
}
export interface PreferenceReviewRequestV2 {
  contract_version: typeof PREFERENCE_REVIEW_CONTRACT_VERSION;
  catalog_id: string;
  module: StudioModule;
  guide_id: string;
  guide_version: string;
  protected_policy_version: string;
  rule_scope: "global" | "creature";
  editable_rules: readonly PreferenceReviewRuleEntry[];
  protected_rules: readonly PreferenceReviewRuleEntry[];
  proposal: string;
  source_kind: "highlight" | "reference" | "score";
  source_id: string;
  source_evidence: unknown;
}
export interface PreferenceReviewResponseV2 {
  contract_version: typeof PREFERENCE_REVIEW_CONTRACT_VERSION;
  catalog_id: string;
  module: StudioModule;
  decision: PreferenceReviewDecision;
  reason: string;
  citation_id: string;
  applies_to: string;
  replacement_quote: string;
}
export interface CorrectionCropTreatment {
  mode: "clean_crop_bounds" | "locator_fallback";
  fallback_reason?: string;
  annotation_id?: string;
  parent_revision_id?: string;
  parent_sha256?: string;
  locator_reference_id?: string;
  crop_reference_id?: string;
  crop_sha256?: string;
  source_sha256?: string;
  crop_rect?: PixelRect;
  normalized_bounds?: { x: number; y: number; width: number; height: number };
}
export interface CropReferenceIdentityV2 extends PromptReferenceIdentityV4 {
  title: string;
  generation_use: boolean;
  message: "stable" | "dynamic";
  caption: string;
  annotation_id?: string;
  source_sha256?: string;
  crop_rect?: PixelRect;
  bounds?: NormalizedBounds;
}
export type ImageTreatment = (CorrectionCropTreatment & { experiment: "clean-crop-bounds/v1" }) |
  (CorrectionCropTreatment & {
    experiment: "clean-crop-bounds/v2";
    payload_version: 2;
    corrections: CorrectionCropTreatment[];
    ordered_references: CropReferenceIdentityV2[];
    payload_sha256: string;
  });
export interface Job extends RecordBase {
  wall_convention?: import("./wall-target").WallConvention;
  wall_mode?: import("./wall-target").WallMode | "";
  correction_only?: boolean;
  scene_id: string;
  parent_id: string;
  targets: Weights;
  note: string;
  prompt: string;
  image_treatment_experiment?: ImageTreatment;
  prompt_structure?: {
    version: 3;
    developer_policy: string;
    user_content: string;
    stable_input_hash: string;
    cache?: { mode: "explicit"; ttl: "30m" };
    checks?: {
      developer_policy: string;
      overview_content: string;
      detail_content: string;
      cache: { mode: "explicit"; ttl: "30m" };
    };
  } | FrozenPromptStructureV4;
  references: Reference[];
  style_anchor_snapshot?: {
    id: string;
    sha256: string;
    topic: StyleAnchorTopic;
    source_scene_id: string;
    source_revision_id: string;
    source_learning_session_id?: string;
    source_sha256: string;
    bounds: NormalizedBounds;
    anchor_note?: string;
  }[];
  guide_ids: string[];
  reference_ids: string[];
  state: string;
  result_revision_id: string;
  scene_snapshot: Scene;
  style_session_id?: string;
  generation_error?: string;
  generation_started_at?: string;
  generated_at?: string;
  response_id?: string;
  provider_status?: string;
  provider_http_status?: number;
  revised_prompt?: string;
  usage?: Usage;
  image_usage?: Usage;
  cost_usd_estimate?: number | null;
  cost_estimate_complete?: boolean;
  provider_response_file?: string;
  provider_response_files?: string[];
  provider_response_runs?: ProviderResponseAttempt[];
  annotation_snapshots?: AnnotationSnapshot[];
  /** Requested control changes remain pending until a visual check confirms them. */
  control_requests?: ControlRequest[];
  /** Slider changes withheld from this image request because they do not match its submitted notes. */
  deferred_controls?: DeferredControl[];
  /** The user's full selected slider values and per-control submit/defer decisions for this frozen request. */
  control_intent?: ControlIntentV1;
  /** Explicitly preserves the legacy behavior of combining all slider changes with notes. */
  include_style_changes?: boolean;
  saved_result_available?: boolean;
  recovered_result?: { recovered_at: string; review_pending: boolean; pending_control_keys?: string[] };
  /** Frozen for this job. Missing on legacy jobs means the original dual-check policy. */
  correction_check_policy?: CorrectionCheckPolicy;
  correction_review?: CorrectionReview;
  correction_review_runs?: CorrectionReview[];
  focus_annotation_id?: string;
  deferred_annotation_ids?: string[];
  generation_strategy?: "edit" | "redraw" | "masked_edit" | "creature_masked_edit";
  generation_instructions?: string;
  creature_repair_contract?: CreatureRepairContractV1;
  creature_repair_plan?: CreatureRepairPlanV1;
  creature_repair_plan_runs?: CreatureRepairPlanV1[];
  repaint_plan?: {
    id?: string;
    created_at: string;
    status: "completed" | "failed";
    prompt: string;
    regions: { annotation_ids: string[]; rect: PixelRect }[];
    response_text?: string;
    response_id?: string;
    usage?: Usage;
    image_usage?: Usage;
    provider_status?: string;
    provider_response_file?: string;
    mask_path?: string;
    mask_sha256?: string;
    canvas_path?: string;
    canvas_sha256?: string;
    error?: string;
  };
  repaint_plan_runs?: NonNullable<Job["repaint_plan"]>[];
  automatic_correction?: {
    root_job_id: string;
    attempt: number;
    limit: number;
    next_job_id?: string;
    stop_reason?: "passed" | "limit" | "stalled" | "no_improvement" | "regressed" | "cancelled" | "check_failed" | "feedback_changed" | "generation_failed" | "preparation_failed" | "review_required" | "targeted_repair_review";
    error?: string;
  };
}
export type AnnotationSnapshot = Pick<Annotation,
  "id" | "revision_id" | "comment" | "instruction" | "instruction_source" | "turns" | "status"
> & { label?: string; region_label?: string; points?: Point[]; regions?: NormalizedBounds[]; image_hash?: string };
export type CreatureView = "north" | "east" | "south";
export interface CreatureRepairContractV1 {
  version: 1;
  correction_id: string;
  source_revision_id: string;
  source_image_sha256: string;
  parent_revision_id: string;
  parent_sha256: string;
  original_comment: string;
  interpreted_instruction: string;
  user_note: string;
  target_boundary: string;
  intended_visible_change: string;
  scope: "all_views" | "explicit_views";
  requested_views: CreatureView[];
  allowed_changes: string[];
  preserved_features: string[];
  preservation_exception: string;
}
export interface CreatureRepairCropV1 {
  view: CreatureView;
  rect: PixelRect;
  image_path: string;
  sha256: string;
  result_image_path?: string;
  result_sha256?: string;
}
export interface CreatureRepairPlanV1 {
  id: string;
  created_at: string;
  status: "locating" | "completed" | "failed";
  prompt: string;
  parent_revision_id: string;
  parent_sha256: string;
  width: number;
  height: number;
  regions: { annotation_id: string; view: CreatureView; rect: PixelRect }[];
  response_text?: string;
  response_id?: string;
  usage?: Usage;
  image_usage?: Usage;
  provider_status?: string;
  provider_response_file?: string;
  mask_path?: string;
  mask_sha256?: string;
  canvas_path?: string;
  canvas_sha256?: string;
  crops?: CreatureRepairCropV1[];
  error?: string;
  preservation_measurement?: {
    status: "measured" | "unavailable";
    reason?: string;
    comparison_width?: number;
    comparison_height?: number;
    target_pixels?: number;
    exterior_pixels?: number;
    exterior_changed_pixels?: number;
    exterior_changed_percent?: number;
    boundary_pixels?: number;
    boundary_changed_pixels?: number;
    boundary_changed_percent?: number;
    comparison_sha256?: string;
    crop_error?: string;
  };
}
export interface ControlRequest extends AnnotationSnapshot {
  control_key: string;
  from_value: number;
  to_value: number;
}
export interface DeferredControl {
  control_key: string;
  from_value: number;
  to_value: number;
  revision_id: string;
}
export type ControlChoice = "submit" | "defer";
export type ControlAssociationKind = "direct" | "suggested" | "unrelated";
export interface ControlAssociationSnapshot {
  control_key: string;
  relationship: ControlAssociationKind;
  annotation_ids: string[];
  reason: string;
}
export interface ControlIntentEntry extends ControlAssociationSnapshot {
  label: string;
  from_value: number;
  selected_value: number;
  disposition: "submitted" | "deferred";
}
export interface ControlIntentV1 {
  version: 1;
  /** All values selected before any deferred slider is reset to its effective target. */
  selected_targets: Weights;
  /** Frozen disposition for each selected change in this request. */
  choices: Record<string, ControlChoice>;
  /** User overrides only; useful if include-all is turned off in a later draft. */
  overrides: Record<string, ControlChoice>;
  include_all: boolean;
  controls: ControlIntentEntry[];
}
export interface PixelRect { x: number; y: number; width: number; height: number }
export interface CorrectionAssessment {
  review_rules_version?: 2;
  id?: string;
  created_at?: string;
  pass: "overview" | "detail";
  /** Wall-clock duration for this recorded assessment call, when measured locally. */
  duration_ms?: number;
  status: CorrectionReview["status"];
  corrections: CorrectionReview["corrections"];
  creature_visual_checks?: CreatureVisualChecksV1;
  prompt: string;
  response_text?: string;
  response_id?: string;
  usage?: Usage;
  image_usage?: Usage;
  provider_status?: string;
  provider_response_file?: string;
  error?: string;
}
export interface CorrectionCheckPolicy {
  version: 1;
  mode: "dual" | "conditional" | "parallel";
}
export interface CorrectionProgressV1 {
  version: 1;
  outcome: "improved" | "unchanged" | "regressed" | "uncertain";
  evidence: string;
}
export interface CreatureBoundaryCheckV1 {
  status: "satisfied" | "unmet" | "uncertain";
  progress: CorrectionProgressV1;
  evidence: string;
  evidence_basis: "whole_sheet" | "paired_closeup" | "whole_sheet_only" | "insufficient" | "combined";
}
export interface CreatureVisualViewCheckV1 {
  view: CreatureView;
  boundary?: CreatureBoundaryCheckV1;
  preservation: {
    feature: string;
    status: "preserved" | "preexisting_noncompliance" | "regressed" | "uncertain";
    evidence: string;
  }[];
  active_targets: {
    control_key: string;
    target: number;
    status: "satisfied" | "unmet" | "uncertain";
    evidence: string;
  }[];
}
export interface CreatureVisualChecksV1 {
  version: 1;
  views: CreatureVisualViewCheckV1[];
}
export interface CorrectionSkippedPass {
  pass: "detail";
  reason: "conditional_all_required_corrections_unmet";
  created_at: string;
}
export interface ComparisonImageTransform {
  method: "identity" | "resize";
  source_width: number;
  source_height: number;
  comparison_width: number;
  comparison_height: number;
  scale_x: number;
  scale_y: number;
}
export interface CorrectionCropEvidence {
  version: 1;
  status: "available" | "partial" | "unavailable";
  reason?: string;
  canvas: { policy: "saved_parent_dimensions"; width: number; height: number };
  parent: { sha256: string; width: number; height: number; transform: ComparisonImageTransform };
  result: { sha256: string; width: number; height: number; comparison_sha256?: string; transform?: ComparisonImageTransform };
}
export interface ProviderResponseAttempt {
  id: string;
  created_at: string;
  status: string;
  response_id?: string;
  provider_status?: string;
  http_status?: number;
  usage?: Usage;
  image_usage?: Usage;
  revised_prompt?: string;
  provider_response_file?: string;
  cost_usd_estimate?: number | null;
  cost_estimate_complete?: boolean;
  error?: string;
}
export interface CorrectionReview {
  id: string;
  created_at: string;
  status: "passed" | "needs_changes" | "uncertain" | "failed";
  corrections: {
    annotation_id: string;
    status: "satisfied" | "unmet" | "uncertain" | "superseded";
    evidence: string;
    repair_instruction: string;
    visible_change?: "changed" | "unchanged" | "uncertain";
    /** Outcome-specific comparison with the Parent; absent on historical reviews. */
    progress?: CorrectionProgressV1;
    /** Remaining defect locations in the clean result, normalized to 0–1. */
    remaining_regions?: PixelRect[];
    features?: { name: string; status: "satisfied" | "unmet" | "uncertain"; evidence: string }[];
  }[];
  /** Scoped creature review evidence; it never certifies whole-creature compliance. */
  creature_visual_checks?: CreatureVisualChecksV1;
  error?: string;
  usage?: Usage;
  response_id?: string;
  assessments?: CorrectionAssessment[];
  /** Explicitly records a policy decision; this is not a failed or missing assessment. */
  skipped_passes?: CorrectionSkippedPass[];
  disagreements?: string[];
  crop_evidence?: CorrectionCropEvidence;
  crops?: {
    annotation_id: string;
    rect: PixelRect;
    parent_path: string;
    result_path: string;
    /** Hashes of the saved crop files on the comparison canvas. */
    parent_sha256: string;
    result_sha256: string;
    inherited_locator?: boolean;
    view?: "north" | "east" | "south" | "sheet";
    source_view?: "north" | "east" | "south";
    localization?: "current_parent_bounds" | "inherited_locator_fallback" | "corresponding_view_fallback" | "inherited_corresponding_view_fallback" | "sheet_locator";
    localization_note?: string;
    parent_source_sha256?: string;
    result_source_sha256?: string;
    parent_comparison_sha256?: string;
    result_comparison_sha256?: string;
    parent_transform?: ComparisonImageTransform;
    result_transform?: ComparisonImageTransform;
    parent_original_width?: number;
    parent_original_height?: number;
    result_original_width?: number;
    result_original_height?: number;
  }[];
}
export interface Usage {
  input_tokens?: number;
  output_tokens?: number;
  [key: string]: unknown;
}
export interface Feedback extends RecordBase {
  scene_id: string;
  revision_id: string;
  decision: string;
  score: number;
  guide_learning_status: string;
  guide_learning_error?: string;
}
export interface Point {
  x: number;
  y: number;
}
export interface Annotation extends RecordBase {
  label?: string;
  scene_id: string;
  revision_id: string;
  image_path: string;
  image_hash: string;
  points: Point[];
  /** Separate selected tiles in normalized image coordinates; absent on legacy polygons. */
  regions?: NormalizedBounds[];
  comment: string;
  status: string;
  region_label: string;
  guide_path: string;
  turns: { role: string; text: string }[];
  instruction: string;
  /** Missing on legacy annotations; treat it as generated. */
  instruction_source?: "generated" | "user_edited";
  slider_targets: Weights;
  clarifying_question: string;
  analysis_error: string;
  base_targets: Weights;
  global_rule?: string;
  global_rule_review_decision?: string;
  global_rule_review_reason?: string;
  global_rule_context_signature?: string;
  global_guide_revision_id?: string;
  global_guide_learning_status?: string;
  global_guide_learning_error?: string;
  guide_rule_reviews?: Record<string, unknown>[];
  excluded_from_refinement?: boolean;
}
export interface Draft extends RecordBase {
  scene_id: string;
  revision_id: string;
  targets: Weights;
  note: string;
  annotation_ids: string[];
  focus_annotation_id?: string;
  control_choices?: Record<string, ControlChoice>;
  include_style_changes?: boolean;
  wall_mode?: import("./wall-target").WallMode | "";
  control_scope?: string;
}
export interface StyleSession extends RecordBase {
  scene_id: string;
  biome: string;
  status: string;
  revision_ids: string[];
  current_revision_id: string;
  feedback: {
    revision_id: string;
    iteration: number;
    score: number;
    note: string;
  }[];
  active_job_id: string;
  draft_score: number;
  draft_note: string;
  draft_revision_id: string;
  generation_error: string;
  guide_update_error: string;
}
export interface LearningSession extends RecordBase {
  module?: StudioModule;
  reference_path: string;
  reference_name: string;
  reference_sha256?: string;
  guide_id: string;
  guide_text: string;
  messages: { role: string; text: string; [key: string]: unknown }[];
  instruction_proposals: string;
  status: string;
  last_error: string;
  requests: { created_at: string; usage?: Usage; [key: string]: unknown }[];
}
export interface Library {
  schema_version: number;
  frozen_payload_storage_version?: 1;
  created_at: string;
  scenes: Scene[];
  revisions: Revision[];
  jobs: Job[];
  guides: Guide[];
  feedback: Feedback[];
  references: Reference[];
  annotations: Annotation[];
  refinement_drafts: Draft[];
  style_sessions: StyleSession[];
  learn_sessions: LearningSession[];
  [key: string]: unknown;
}
export interface Settings {
  appearance?: import("./appearance").AppearanceSettings;
  randomOptions?: import("./random-options").RandomOptions;
  libraryPath: string;
  hasKey: boolean;
  rememberKey: boolean;
  weights: Weights;
  creatureWeights?: Weights;
  godotLibraryPath: string;
  canImportGodot: boolean;
  secureStorage: boolean;
}
export interface RequestActivity {
  kind: "image" | "text";
  startedAt: number;
  timeoutMs: number;
}
export interface Snapshot {
  library: Library;
  settings: Settings;
  busy: { id: string; label: string; progress?: string; request?: RequestActivity } | null;
  artReviews?: import("./art-reviews").ArtReviewSet[];
  artReviewWarnings?: string[];
}
export interface GenerateInput {
  /** Optional scene samples for a fresh environment drawing; refinements inherit their parent. */
  sceneSampleIds?: string[];
  sceneId: string;
  parentId: string;
  targets: Weights;
  note: string;
  annotationIds: string[];
  /** Opt in to including every changed slider alongside submitted notes. Defaults off when notes exist. */
  includeStyleChanges?: boolean;
  /** Per-control submit/defer overrides; unmatched controls follow the explicit correction association rule. */
  controlChoices?: Record<string, ControlChoice>;
  sessionId?: string;
  focusAnnotationId?: string;
  /** Opt in to an alternate check policy for this new job. Omission preserves dual checks. */
  correctionCheckPolicy?: "dual" | "conditional" | "parallel";
  wallMode?: import("./wall-target").WallMode | "";
  /** Run the focused highlight only, preserving all slider selections for later. */
  correctionOnly?: boolean;
  /** Opt in to a view-checked mask for one localized creature correction. */
  targetedCreatureRepair?: boolean;
  /** Opt in to the clean-crop/bounds image request experiment for this new job. */
  imageTreatmentExperiment?: "clean-crop-bounds/v1" | "clean-crop-bounds/v2";
  /** Opt in to the versioned stable guide/reference prefix for this new job. */
  promptExperiment?: "stable-prefix/v1";
}
export interface CommandMap {
  createArtReview: { input: import("./art-reviews").CreateArtReviewInput; output: string };
  importArtReviews: { input: void; output: string | undefined };
  saveArtReview: { input: import("./art-reviews").SaveArtReviewInput; output: import("./art-reviews").ArtReviewJudgment };
  exportArtReviews: { input: { setId: string }; output: boolean };
  deriveWalls: {
    input: { revisionId: string; points: Point[]; regions?: NormalizedBounds[]; guideData: string; description: string };
    output: string;
  };
  derivePaths: {
    input: { revisionId: string; points: Point[]; regions?: NormalizedBounds[]; guideData: string; description: string };
    output: string;
  };
  deriveTerrain: {
    input: { revisionId: string; points: Point[]; regions?: NormalizedBounds[]; guideData: string; description: string };
    output: string;
  };
  createCreature: { input: CreatureInput; output: string };
  promoteCreatureFeatures: { input: { sceneId: string; targets: Weights }; output: void };
  deriveCreature: {
    input: { revisionId: string; action: "body" | "equipment" | "opposite" };
    output: string;
  };
  snapshot: { input: void; output: Snapshot };
  createScene: {
    input: {
      title: string;
      brief: string;
      tags: string[];
      aspect: string;
      random?: boolean;
      practice?: boolean;
      settingId?: string;
      sceneSampleIds?: string[];
    };
    output: string;
  };
  updateScene: {
    input: { id: string; brief: string; tags: string[] };
    output: void;
  };
  saveDraft: {
    input: {
      sceneId: string;
      revisionId: string;
      targets: Weights;
      note: string;
      annotationIds: string[];
      focusAnnotationId?: string;
      controlChoices?: Record<string, ControlChoice>;
      includeStyleChanges?: boolean;
      wallMode?: import("./wall-target").WallMode | "";
      controlScope?: string;
    };
    output: void;
  };
  generate: { input: GenerateInput; output: string };
  redrawLatest: { input: string | { sceneId: string; sceneSampleIds: string[] }; output: string };
  retryJob: { input: string; output: void };
  checkCorrections: { input: string; output: void };
  recoverCorrectionReview: { input: string; output: void };
  recoverResult: { input: string; output: string };
  cancel: { input: void; output: void };
  importPng: {
    input: { sceneId: string; parentId: string; jobId?: string };
    output: string | null;
  };
  decide: {
    input: {
      revisionId: string;
      decision: "accepted" | "rejected";
      score?: number;
    };
    output: void;
  };
  learnFromScores: {
    input: { id: string; intentionalReReview?: boolean };
    output: void;
  };
  saveSettings: {
    input: { apiKey?: string; rememberKey: boolean; clearKey?: boolean };
    output: void;
  };
  saveAppearance: {
    input: import("./appearance").AppearanceSettings;
    output: boolean;
  };
  saveRandomOptions: {
    input: import("./random-options").RandomOptions;
    output: boolean;
  };
  selectLibrary: { input: void; output: void };
  importGodot: { input: void; output: void };
  exportPng: { input: string; output: string | null };
  addReference: {
    input: { sceneId: string; role: string; revisionId?: string };
    output: void;
  };
  saveStyleAnchor: {
    input: {
      revisionId: string;
      bounds: NormalizedBounds;
      topic: StyleAnchorTopic;
      name: string;
      anchorNote?: string;
    };
    output: string;
  };
  saveLearningStyleAnchor: {
    input: {
      sessionId: string;
      bounds: NormalizedBounds;
      topic: StyleAnchorTopic;
      name: string;
      anchorNote?: string;
    };
    output: string;
  };
  updateStyleAnchor: {
    input: { id: string; name?: string; active?: boolean };
    output: void;
  };
  removeStyleAnchor: { input: string; output: void };
  removeReference: { input: string; output: void };
  saveGuide: {
    input: {
      text: string;
      scope: Guide["scope"];
      sceneId: string;
      restoreId?: string;
    };
    output: void;
  };
  requestGuideRuleMerge: {
    input: { guideId: string; ruleIds: string[]; scope: Guide["scope"]; sceneId: string };
    output: string;
  };
  saveGuideRuleMerge: {
    input: { guideId: string; ruleIds: string[]; mergedRule: string; scope: Guide["scope"]; sceneId: string };
    output: string;
  };
  annotate: {
    input: {
      sceneId: string;
      revisionId: string;
      points: Point[];
      regions?: NormalizedBounds[];
      comment: string;
      guideData: string;
      targets: Weights;
    };
    output: string;
  };
  analyzeAnnotation: { input: { id: string; answer?: string }; output: void };
  editAnnotationInstruction: { input: { id: string; instruction: string }; output: void };
  rememberAnnotation: { input: { id: string }; output: void };
  applyAnnotation: {
    input: { id: string; undo?: boolean; dismiss?: boolean; includeOnly?: boolean };
    output: void;
  };
  practiceFeedback: {
    input: { id: string; score: number; note: string; finish: boolean };
    output: void;
  };
  practiceDraft: {
    input: { id: string; score: number; note: string };
    output: void;
  };
  retryLearning: {
    input: { kind: "practice" | "scene"; id: string };
    output: void;
  };
  createLearning: { input: { clipboard?: boolean; module?: StudioModule }; output: string | null };
  discussReference: {
    input: { id: string; message: string; sample?: boolean; retry?: boolean };
    output: void;
  };
  applyLearning: { input: string; output: void };
}
export type Command = keyof CommandMap;
export interface StudioBridge {
  invoke<K extends Command>(
    command: K,
    input: CommandMap[K]["input"],
  ): Promise<CommandMap[K]["output"]>;
  onChanged(callback: () => void): () => void;
  onBeforeClose(callback: () => Promise<void>): () => void;
  imageUrl(path: string): string;
}
declare global {
  interface Window {
    studio: StudioBridge;
  }
}
