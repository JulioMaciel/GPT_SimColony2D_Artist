import assert from "node:assert/strict";
import fs from "node:fs";
import { studioProfilePath } from "../src/main/app-paths";
import path from "node:path";
import { LibraryStore, hash, migrate, pngHeader } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { OpenAIProvider } from "../src/main/provider";
import { learningHistory, learningRevisionChain, parseScoreLearningDelta, scoreDeltaRevisionEvidence } from "../src/main/learning";
import { catalogRules, freezeRuleCatalog, protectedRuleContext } from "../src/main/rules";
import { SCORE_LEARNING_DELTA_CONTRACT_VERSION } from "../src/shared/types";
import { assertEvaluationOutput, EvaluationProvider, snapshotEvaluationLibrary, summarizeEvaluationCalls } from "./evaluation-provider";

type ProofConfig = {
  version: number;
  name: string;
  output_directory: string;
  budget: { text_calls: number; image_calls: number };
  score_delta_max_operations: number;
  confirmed_addition: {
    source_session_id: string;
    proposal: string;
    confirmed_user_quote: string;
    withheld_guide_block: string;
  };
  score_feedback_id: string;
  cases: { id: string; kind: string; max_text_calls: number; expected_decision?: string; expected_error?: string }[];
  accounting: { reference_gate_calls: number; score_learning_calls: number; score_operation_gate_calls_max: number; planned_max_text_calls: number; planned_max_image_calls: number };
};

type ImageArtifact = { role: string; source_path: string; copy_path: string; sha256: string; bytes: number };

const emptyUsage = { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
const textOf = (input: unknown[]) => {
  const found: string[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (typeof record.text === "string") found.push(record.text);
    if (Array.isArray(record.content)) visit(record.content);
  };
  visit(input);
  return found.join("\n");
};

export function validateLearningProofConfig(config: ProofConfig) {
  assert.equal(config.version, 1, "Unsupported learning-proof configuration version");
  assert.ok(config.output_directory.startsWith("appdata:"), "Keep the mutable copied library in the local app-data profile");
  assert.ok(!config.output_directory.slice("appdata:".length).split(/[\\/]/).includes(".."), "The app-data output path cannot escape its profile");
  assert.equal(config.budget.text_calls, 16, "Keep the EVAL-02 text-call ceiling at 16");
  assert.equal(config.budget.image_calls, 0, "Learning proof must not generate images");
  assert.equal(config.score_delta_max_operations, 12, "Use the score-delta validator operation limit");
  assert.equal(config.accounting.reference_gate_calls, 2);
  assert.equal(config.accounting.score_learning_calls, 1);
  assert.equal(config.accounting.score_operation_gate_calls_max, config.score_delta_max_operations);
  assert.equal(config.accounting.planned_max_text_calls,
    config.accounting.reference_gate_calls + config.accounting.score_learning_calls + config.accounting.score_operation_gate_calls_max);
  assert.ok(config.accounting.planned_max_text_calls <= config.budget.text_calls, "Every planned gate and score request must fit the paid-call cap");
  assert.equal(config.accounting.planned_max_image_calls, 0);
  assert.equal(config.cases.reduce((sum, item) => sum + item.max_text_calls, 0), config.accounting.planned_max_text_calls);
  assert.equal(new Set(config.cases.map((item) => item.id)).size, config.cases.length, "Case IDs must be unique");
  assert.deepEqual(config.cases.map((item) => item.id), ["confirmed-addition", "same-source-repeat", "covered-duplicate", "invalid-evidence", "score-no-change"]);
  assert.equal(config.confirmed_addition.proposal, config.confirmed_addition.confirmed_user_quote,
    "The addition must exactly match historically confirmed user wording");
  assert.ok(config.cases.every((item) => Number.isInteger(item.max_text_calls) && item.max_text_calls >= 0));
  return true;
}

function pathInside(root: string, target: string) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function rejectSymlinkPath(root: string, target: string) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  if (!pathInside(root, target)) throw Error("Learning-proof source evidence must stay inside the selected library.");
  let cursor = path.resolve(root);
  for (const segment of relative.split(path.sep)) {
    cursor = path.join(cursor, segment);
    if (fs.lstatSync(cursor).isSymbolicLink()) throw Error("Linked learning-proof evidence is not allowed.");
  }
}

function copyLocalImage(sourceRoot: string, copyRoot: string, sourcePath: string, role: string, expectedSha256?: string): ImageArtifact {
  const absolute = path.resolve(sourceRoot, sourcePath);
  rejectSymlinkPath(sourceRoot, absolute);
  const relative = path.relative(path.resolve(sourceRoot), absolute);
  const bytes = fs.readFileSync(absolute);
  const digest = hash(bytes);
  if (expectedSha256 && digest !== expectedSha256) throw Error(`The ${role} source image hash does not match its saved record.`);
  pngHeader(bytes);
  const destination = path.resolve(copyRoot, relative);
  if (!pathInside(copyRoot, destination)) throw Error("Learning-proof evidence destination escapes its copy.");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  if (fs.existsSync(destination)) {
    if (hash(fs.readFileSync(destination)) !== digest) throw Error(`Conflicting copied evidence at ${relative}.`);
  } else fs.copyFileSync(absolute, destination);
  return { role, source_path: absolute, copy_path: path.relative(copyRoot, destination).replaceAll("\\", "/"), sha256: digest, bytes: bytes.length };
}

function activeGlobalGuide(data: any) {
  return [...data.guides].reverse().find((guide: any) => guide.status === "applied" && guide.scope === "global" && !guide.scene_id);
}

function prepareFixtureLibrary(sourceBytes: Buffer, sourceRoot: string, copyRoot: string, config: ProofConfig) {
  assertEvaluationOutput(sourceRoot, copyRoot);
  if (fs.existsSync(copyRoot)) throw Error(`Prepared learning-proof library already exists: ${copyRoot}`);
  snapshotEvaluationLibrary(sourceBytes, sourceRoot, copyRoot);
  const manifestPath = path.join(copyRoot, "library.json");
  const data = migrate(JSON.parse(fs.readFileSync(manifestPath, "utf8")));
  const session = data.learn_sessions.find((record: any) => record.id === config.confirmed_addition.source_session_id);
  const feedback = data.feedback.find((record: any) => record.id === config.score_feedback_id);
  const guide = activeGlobalGuide(data);
  assert.ok(session && feedback && guide, "The selected learning evidence or active global guide is missing.");
  const userConfirmation = (session.messages || []).find((message: any) => message.role === "user" && message.text?.trim() === config.confirmed_addition.confirmed_user_quote);
  assert.ok(userConfirmation, "The historical reference discussion does not contain the exact confirmed preference.");
  const sourceSessionRecordSha256 = hash(JSON.stringify(session));
  const sourceFeedbackRecordSha256 = hash(JSON.stringify(feedback));
  const block = config.confirmed_addition.withheld_guide_block;
  assert.equal((String(guide.text).split(block).length - 1), 1, "The configured equivalent guide block must occur exactly once in the source guide.");
  const originalGuideText = String(guide.text);
  const withheldGuideText = originalGuideText.replace(block, "").replace(/\n{3,}/g, "\n\n").trim();
  assert.ok(!/\b(roofless|cutaway|roof transparency|upper floors)\b/i.test(withheldGuideText),
    "The copied guide still contains an equivalent roofless-cutaway instruction.");

  const images: ImageArtifact[] = [];
  const localize = (record: any, field: string, role: string, expected?: string) => {
    if (typeof record[field] !== "string" || !record[field]) throw Error(`Missing ${role} path in the source library.`);
    const artifact = copyLocalImage(sourceRoot, copyRoot, record[field], role, expected);
    record[field] = path.resolve(copyRoot, artifact.copy_path);
    images.push(artifact);
  };
  localize(session, "reference_path", "confirmed-reference", undefined);
  const chain = learningRevisionChain(data, feedback.revision_id);
  assert.ok(chain.revisions.length > 0 && chain.warnings.length === 0, "The selected score feedback has an incomplete revision chain.");
  for (const revision of chain.revisions) {
    localize(revision, "image_path", `score-revision:${revision.id}`, revision.sha256);
    if (revision.thumbnail_path) localize(revision, "thumbnail_path", `score-thumbnail:${revision.id}`);
  }
  const masterReferences = data.references.filter((reference: any) => !reference.scene_id && reference.active !== false && /master/i.test(reference.role));
  assert.ok(masterReferences.length > 0, "The score-learning case requires its saved master-style reference.");
  for (const reference of masterReferences) localize(reference, "image_path", `master-reference:${reference.id}`,
    typeof reference.sha256 === "string" ? reference.sha256 : undefined);
  fs.writeFileSync(manifestPath, JSON.stringify(data, null, 2));

  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(copyRoot, path.resolve("resources"), codec);
  let withheldGuide;
  let preparedSessionRecordSha256 = "";
  try {
    const current = store.guide("global");
    assert.equal(current?.id, guide.id);
    assert.equal(hash(current?.text || ""), hash(originalGuideText));
    withheldGuide = store.saveGuide(withheldGuideText, "global", "", {
      benchmark_fixture: "withheld confirmed preference in isolated library",
      withheld_from_guide_id: guide.id,
      withheld_preference_sha256: hash(config.confirmed_addition.proposal),
    });
    store.commit(() => {
      const fixtureSession = store.find("learn_sessions", session.id);
      fixtureSession.instruction_proposals = config.confirmed_addition.proposal;
      delete fixtureSession.save_context_signature;
    });
    preparedSessionRecordSha256 = hash(JSON.stringify(store.find("learn_sessions", session.id)));
    assert.equal(store.guide("global")?.id, withheldGuide.id);
    assert.ok(!store.guide("global")?.text.includes(config.confirmed_addition.proposal));
  } finally { store.close(); }

  const copiedManifest = fs.readFileSync(manifestPath);
  return {
    source_manifest_sha256: hash(sourceBytes),
    source_manifest_bytes: sourceBytes.length,
    copied_library_sha256: hash(copiedManifest),
    copied_library_bytes: copiedManifest.length,
    source_guide: { id: guide.id, sha256: hash(originalGuideText), text_characters: originalGuideText.length },
    withheld_guide: { id: withheldGuide.id, sha256: hash(withheldGuideText), text_characters: withheldGuideText.length,
      removed_block_sha256: hash(block), remaining_equivalent_terms: false },
    confirmed_addition: { source_session_id: session.id, proposal: config.confirmed_addition.proposal,
      user_quote: config.confirmed_addition.confirmed_user_quote, evidence_sha256: hash(JSON.stringify(userConfirmation)),
      source_record_sha256: sourceSessionRecordSha256, prepared_record_sha256: preparedSessionRecordSha256 },
    score_feedback: { id: feedback.id, revision_id: feedback.revision_id, score: feedback.score,
      chain_revision_ids: chain.revisions.map((revision: any) => revision.id),
      source_record_sha256: sourceFeedbackRecordSha256 },
    copied_images: images,
  };
}

function scoreDeltaContext(store: LibraryStore, feedbackId: string) {
  const feedback = store.find("feedback", feedbackId);
  const guideRecord = store.guide("global");
  assert.ok(guideRecord, "The copied library has no active global guide.");
  const chain = learningRevisionChain(store.data, feedback.revision_id);
  const history = learningHistory(store.data, chain.revisions, feedback.revision_id);
  const catalog = freezeRuleCatalog({
    module: "scenes",
    guide: { id: guideRecord.id, text: guideRecord.text, rules: catalogRules(guideRecord.text, guideRecord.rules || [], { kind: "score", id: feedbackId }) },
    protected_rules: protectedRuleContext("global"),
  });
  const input = {
    base_catalog_id: catalog.catalog_id,
    source_id: feedbackId,
    selected_revision_id: feedback.revision_id,
    revisions: scoreDeltaRevisionEvidence(history, chain.revisions),
    operations: [],
  };
  return { feedback, guideRecord, chain, catalog, input };
}

function runInvalidEvidenceFixture(store: LibraryStore, config: ProofConfig) {
  const { feedback, catalog, input } = scoreDeltaContext(store, config.score_feedback_id);
  const response = {
    contract_version: SCORE_LEARNING_DELTA_CONTRACT_VERSION,
    base_catalog_id: input.base_catalog_id,
    selected_revision_id: feedback.revision_id,
    summary: "Offline negative control: a score preference cites an image outside the frozen review chain.",
    operations: [{ kind: "add", text: "Use crisp light seams on the stone path.", applies_to: "stone paths",
      evidence: [{ revision_id: "offline-missing-revision", visual_observation: "The path has sharply defined edge stones" }] }],
  };
  assert.ok(!input.revisions.some((revision: any) => revision.revision_id === "offline-missing-revision"));
  assert.throws(() => parseScoreLearningDelta(JSON.stringify(response), catalog, input), /invalid delta \(invalid_evidence\)/);
  return { id: "invalid-evidence", outcome: "rejected", reason: "invalid_evidence", provider_calls: 0,
    source_feedback_id: feedback.id, rejected_revision_id: "offline-missing-revision", guide_changed: false };
}

function createOfflineProvider(config: ProofConfig, requests: { kind: string; response_id: string }[]) {
  return {
    async request(input: unknown[], options: any) {
      const prompt = textOf(input);
      let kind = "";
      let response: Record<string, unknown>;
      if (prompt.includes("REVIEW REUSABLE GUIDE PREFERENCE — CONTRACT")) {
        kind = "reference_gate";
        const marker = "FROZEN REQUEST\n";
        const request = JSON.parse(prompt.slice(prompt.lastIndexOf(marker) + marker.length).trim());
        const existing = request.editable_rules.find((rule: any) => rule.status === "active" && rule.text.trim() === config.confirmed_addition.proposal);
        response = { contract_version: request.contract_version, catalog_id: request.catalog_id, module: request.module,
          decision: existing ? "covered" : "add", reason: existing ? "The copied guide now contains this confirmed preference." : "The confirmed preference is absent from the copied guide.",
          citation_id: existing?.citation_id || "", applies_to: "building interiors", replacement_quote: "" };
      } else if (prompt.includes("SCORE LEARNING DELTA REVIEW")) {
        kind = "score_learning";
        const marker = "REQUEST IDENTITY AND REVISION CHAIN\n";
        const suffix = prompt.slice(prompt.lastIndexOf(marker) + marker.length);
        const request = JSON.parse(suffix.split("\n\nEXPLICIT GUIDE CONTEXT")[0]);
        response = { contract_version: request.contract_version, base_catalog_id: request.base_catalog_id,
          selected_revision_id: request.selected_revision_id,
          summary: "The saved score supports the current guide; no additional reusable preference is supported.", operations: [] };
      } else throw Error("The offline fixture received an unconfigured provider request.");

      const responseId = `offline-${requests.length + 1}`;
      requests.push({ kind, response_id: responseId });
      const evidence = { responseId, status: "completed", usage: emptyUsage, imageUsage: emptyUsage, revisedPrompt: "",
        imageToolCallIds: [], imageToolCalls: [], envelope: { id: responseId, status: "completed" } };
      options.onResponseEvidence?.(evidence);
      return { responseId, text: JSON.stringify(response), usage: emptyUsage, imageUsage: emptyUsage, revisedPrompt: "", evidence };
    },
  };
}

async function runOfflineCases(sourceBytes: Buffer, sourceRoot: string, outputRoot: string, config: ProofConfig) {
  const copyRoot = path.join(outputRoot, "library");
  const frozen = prepareFixtureLibrary(sourceBytes, sourceRoot, copyRoot, config);
  const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };
  const store = new LibraryStore(copyRoot, path.resolve("resources"), codec);
  const requests: { kind: string; response_id: string }[] = [];
  const provider = createOfflineProvider(config, requests);
  const cases: Record<string, unknown>[] = [];
  try {
    const positive = store.find("learn_sessions", config.confirmed_addition.source_session_id);
    const studio = new Studio(store, provider as any, () => {}, () => {});
    let beforeGuides = store.data.guides.length;
    let beforeRequests = requests.length;
    studio.applyLearning(positive.id); await studio.pending;
    assert.equal(positive.last_error, "", `Offline addition failed: ${positive.last_error || "unknown error"}`);
    const positiveReviews = Array.isArray(positive.guide_rule_reviews) ? positive.guide_rule_reviews as any[] : [];
    const addDecision = positiveReviews.at(-1)?.decision;
    assert.equal(addDecision, "add");
    cases.push({ id: "confirmed-addition", outcome: addDecision, provider_calls: requests.length - beforeRequests,
      guide_versions_added: store.data.guides.length - beforeGuides });

    beforeGuides = store.data.guides.length;
    beforeRequests = requests.length;
    studio.applyLearning(positive.id); await studio.pending;
    assert.equal(requests.length, beforeRequests, "Repeated save must not create a paid request.");
    assert.equal(store.data.guides.length, beforeGuides, "Repeated save must not create a guide version.");
    cases.push({ id: "same-source-repeat", outcome: "no-change-no-request", provider_calls: 0, guide_versions_added: 0 });

    const duplicateId = studio.createLearning(store.image(positive.reference_path), "Offline covered-duplicate fixture");
    const duplicate = store.find("learn_sessions", duplicateId);
    store.commit(() => {
      duplicate.instruction_proposals = config.confirmed_addition.proposal;
      duplicate.messages = structuredClone(positive.messages);
      duplicate.confirmed_source_session_id = positive.id;
      duplicate.status = "ready";
    });
    beforeGuides = store.data.guides.length;
    beforeRequests = requests.length;
    const duplicateStudio = new Studio(store, provider as any, () => {}, () => {});
    duplicateStudio.applyLearning(duplicate.id); await duplicateStudio.pending;
    assert.equal(duplicate.last_error, "", `Offline duplicate review failed: ${duplicate.last_error || "unknown error"}`);
    const duplicateReviews = Array.isArray(duplicate.guide_rule_reviews) ? duplicate.guide_rule_reviews as any[] : [];
    const duplicateDecision = duplicateReviews.at(-1)?.decision;
    assert.equal(duplicateDecision, "covered");
    assert.equal(store.data.guides.length, beforeGuides, "A covered duplicate must not add a guide version.");
    cases.push({ id: "covered-duplicate", outcome: duplicateDecision, provider_calls: requests.length - beforeRequests, guide_versions_added: 0 });

    cases.push(runInvalidEvidenceFixture(store, config));

    const feedback = store.find("feedback", config.score_feedback_id);
    beforeGuides = store.data.guides.length;
    beforeRequests = requests.length;
    const scoreStudio = new Studio(store, provider as any, () => {}, () => {});
    scoreStudio.reviewGuide("scene", feedback.id, { intentionalReReview: true }); await scoreStudio.pending;
    assert.equal(feedback.guide_learning_error, "", `Offline no-change score review failed: ${feedback.guide_learning_error || "unknown error"}`);
    assert.equal(feedback.guide_learning_status, "completed_no_change");
    assert.equal(store.data.guides.length, beforeGuides);
    cases.push({ id: "score-no-change", outcome: feedback.guide_learning_status, provider_calls: requests.length - beforeRequests,
      guide_versions_added: 0 });
  } finally { store.close(); }

  const textRequests = requests.length;
  const imageRequests = 0;
  assert.equal(requests.filter((request) => request.kind === "reference_gate").length, config.accounting.reference_gate_calls);
  assert.equal(requests.filter((request) => request.kind === "score_learning").length, config.accounting.score_learning_calls);
  assert.ok(textRequests <= config.accounting.planned_max_text_calls);
  assert.ok(config.accounting.planned_max_text_calls <= config.budget.text_calls);
  return { mode: "offline-stub", status: "passed", paid_attempts: { text: 0, image: 0 }, stubbed_provider_requests: { text: textRequests, image: imageRequests },
    maximum_possible_calls: { text: config.accounting.planned_max_text_calls, image: 0 }, cap: config.budget,
    cases, calls: requests, fixture_copy: frozen };
}

function loadProfileSettings(app: any) {
  const profile = studioProfilePath(app);
  const settings = JSON.parse(fs.readFileSync(path.join(profile, "settings.json"), "utf8"));
  if (typeof settings.libraryPath !== "string" || !settings.libraryPath) throw Error("The saved library location is unavailable.");
  return { profile, libraryRoot: path.resolve(settings.libraryPath), sourceFile: path.join(settings.libraryPath, "library.json") };
}

function resolveOutputDirectory(profile: string, configured: string) {
  if (!configured.startsWith("appdata:")) return path.resolve(configured);
  const relative = configured.slice("appdata:".length).replace(/^[\\/]+/, "");
  const output = path.resolve(profile, relative);
  if (!pathInside(profile, output)) throw Error("The learning-proof output must remain inside the app-data profile.");
  return output;
}

function imageCodec(nativeImage: any) {
  return { inspect(bytes: Buffer) { const image = nativeImage.createFromBuffer(bytes); if (image.isEmpty()) throw Error("Invalid PNG");
    return { ...image.getSize(), thumbnail: image.resize({ width: 480 }).toPNG() }; } };
}

function writeJson(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
}

function summarizeCase(store: LibraryStore, caseId: string, owner: any, priorGuideCount: number, accounting: any) {
  const reviews = Array.isArray(owner.guide_rule_reviews) ? owner.guide_rule_reviews : [];
  const latest = reviews.at(-1);
  const outcome = caseId === "score-no-change" ? owner.guide_learning_status : latest?.decision || owner.status;
  return { id: caseId, outcome,
    error: owner.last_error || owner.guide_learning_error || "", gate_reviews: reviews.length,
    new_guide_versions: Math.max(0, store.data.guides.length - priorGuideCount), accounting };
}

async function runPaidCases(app: any, safeStorage: any, nativeImage: any, config: ProofConfig, configBytes: Buffer, outputRoot: string) {
  const { profile, libraryRoot, sourceFile } = loadProfileSettings(app);
  assertEvaluationOutput(libraryRoot, outputRoot);
  const preparedPath = path.join(outputRoot, "prepared.json");
  const prepared = JSON.parse(fs.readFileSync(preparedPath, "utf8"));
  if (hash(configBytes) !== prepared.config_sha256) throw Error("The learning-proof configuration changed after preparation.");
  const dryRunFile = path.join(outputRoot, "dry-run", "report.json");
  if (prepared.offline_dry_run_status !== "passed" || hash(fs.readFileSync(dryRunFile)) !== prepared.offline_dry_run_sha256)
    throw Error("The offline dry-run evidence is missing or changed; do not start a paid proof.");
  const dryRun = JSON.parse(fs.readFileSync(dryRunFile, "utf8"));
  if (dryRun.status !== "passed" || dryRun.paid_attempts?.text !== 0 || dryRun.paid_attempts?.image !== 0 ||
      dryRun.maximum_possible_calls?.text > config.budget.text_calls || dryRun.maximum_possible_calls?.image !== 0)
    throw Error("The saved offline dry-run does not satisfy the configured call limits.");
  const sourceBytes = fs.readFileSync(sourceFile);
  if (hash(sourceBytes) !== prepared.source_manifest_sha256) throw Error("The source library changed after preparation; stop and prepare a new proof.");
  const copyManifestPath = path.join(outputRoot, "prepared", "library", "library.json");
  if (hash(fs.readFileSync(copyManifestPath)) !== prepared.copied_library_sha256)
    throw Error("The prepared copy changed before its paid run; stop and inspect the isolated library.");
  if (fs.existsSync(path.join(outputRoot, "result.json"))) throw Error("A learning-proof result already exists. Do not automatically rerun it.");

  const run: any = { version: 1, config_sha256: prepared.config_sha256, source_manifest_sha256: prepared.source_manifest_sha256,
    started_at: new Date().toISOString(), status: "in_progress", cases: [] as Record<string, unknown>[], paid_calls: { text: 0, image: 0 } };
  const resultFile = path.join(outputRoot, "result.json");
  writeJson(resultFile, run);
  const key = process.env.OPENAI_API_KEY?.trim() || safeStorage.decryptString(fs.readFileSync(path.join(profile, "api-key.encrypted")));
  const evaluation = new EvaluationProvider(new OpenAIProvider(() => key), path.join(outputRoot, "calls"),
    { images: config.budget.image_calls, text: config.budget.text_calls });
  const codec = imageCodec(nativeImage);
  const store = new LibraryStore(path.join(outputRoot, "prepared", "library"), path.resolve("resources"), codec);
  const save = () => {
    const accounting = summarizeEvaluationCalls(evaluation.snapshot());
    run.paid_calls = { text: accounting.text_calls, image: accounting.image_calls };
    run.request_accounting = accounting;
    writeJson(resultFile, run);
  };
  try {
    const positive = store.find("learn_sessions", config.confirmed_addition.source_session_id);
    let guideCount = store.data.guides.length;
    let beforeAttempts = evaluation.snapshot().attempts.length;
    const additionStudio = new Studio(store, evaluation.scoped("learning-proof:confirmed-addition"), () => {}, () => {});
    additionStudio.applyLearning(positive.id); await additionStudio.pending; save();
    let summary = summarizeCase(store, "confirmed-addition", positive, guideCount,
      evaluation.snapshot().attempts.length - beforeAttempts);
    run.cases.push(summary); save();
    if (summary.outcome !== "add" || summary.error) {
      run.status = "stopped_after_addition_failure"; save();
      run.finished_at = new Date().toISOString();
      run.source_manifest_sha256_after = hash(fs.readFileSync(sourceFile));
      run.source_unchanged = run.source_manifest_sha256_after === prepared.source_manifest_sha256;
      run.expectations_passed = false;
      run.request_accounting = summarizeEvaluationCalls(evaluation.snapshot());
      save();
      return run;
    }

    guideCount = store.data.guides.length;
    const beforeRepeat = evaluation.snapshot().attempts.length;
    additionStudio.applyLearning(positive.id); await additionStudio.pending; save();
    summary = { id: "same-source-repeat", outcome: "no-change-no-request", error: "", gate_reviews: 0,
      new_guide_versions: store.data.guides.length - guideCount,
      accounting: evaluation.snapshot().attempts.length - beforeRepeat };
    run.cases.push(summary); save();
    if (summary.accounting !== 0 || summary.new_guide_versions !== 0) throw Error("Repeated reference save made an unexpected paid call or guide version.");

    const duplicateId = additionStudio.createLearning(store.image(positive.reference_path), "Covered-duplicate proof fixture");
    const duplicate = store.find("learn_sessions", duplicateId);
    store.commit(() => {
      duplicate.instruction_proposals = config.confirmed_addition.proposal;
      duplicate.messages = structuredClone(positive.messages);
      duplicate.confirmed_source_session_id = positive.id;
      duplicate.status = "ready";
    });
    guideCount = store.data.guides.length;
    beforeAttempts = evaluation.snapshot().attempts.length;
    const duplicateStudio = new Studio(store, evaluation.scoped("learning-proof:covered-duplicate"), () => {}, () => {});
    duplicateStudio.applyLearning(duplicate.id); await duplicateStudio.pending; save();
    summary = summarizeCase(store, "covered-duplicate", duplicate, guideCount,
      evaluation.snapshot().attempts.length - beforeAttempts);
    run.cases.push(summary); save();

    const invalidEvidence = runInvalidEvidenceFixture(store, config);
    run.cases.push(invalidEvidence); save();

    const feedback = store.find("feedback", config.score_feedback_id);
    guideCount = store.data.guides.length;
    beforeAttempts = evaluation.snapshot().attempts.length;
    const scoreStudio = new Studio(store, evaluation.scoped("learning-proof:score-no-change"), () => {}, () => {});
    scoreStudio.reviewGuide("scene", feedback.id, { intentionalReReview: true }); await scoreStudio.pending; save();
    summary = summarizeCase(store, "score-no-change", feedback, guideCount,
      evaluation.snapshot().attempts.length - beforeAttempts);
    run.cases.push(summary); save();

    const outcomesMatch = () => {
      const expected = new Map([
        ["confirmed-addition", "add"], ["same-source-repeat", "no-change-no-request"],
        ["covered-duplicate", "covered"], ["invalid-evidence", "rejected"], ["score-no-change", "completed_no_change"],
      ]);
      return run.cases.length === expected.size && run.cases.every((item: any) => item.outcome === expected.get(item.id) && !item.error);
    };
    run.status = "completed";
    run.finished_at = new Date().toISOString();
    run.source_manifest_sha256_after = hash(fs.readFileSync(sourceFile));
    run.source_unchanged = run.source_manifest_sha256_after === prepared.source_manifest_sha256;
    run.copied_library_sha256_after = hash(fs.readFileSync(copyManifestPath));
    run.request_accounting = summarizeEvaluationCalls(evaluation.snapshot());
    run.expectations_passed = outcomesMatch() && run.source_unchanged &&
      run.request_accounting.text_calls <= config.budget.text_calls && run.request_accounting.image_calls === 0;
    save();
    return run;
  } catch (error) {
    run.status = "failed";
    run.error = String((error as Error).message || error).replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]");
    run.finished_at = new Date().toISOString();
    run.source_manifest_sha256_after = hash(fs.readFileSync(sourceFile));
    run.source_unchanged = run.source_manifest_sha256_after === prepared.source_manifest_sha256;
    run.request_accounting = summarizeEvaluationCalls(evaluation.snapshot());
    save();
    throw error;
  } finally { store.close(); }
}

export async function main({ app, safeStorage, nativeImage }: any) {
  const args = process.argv.slice(2);
  const configIndex = args.indexOf("--config");
  const configFile = path.resolve(configIndex >= 0 ? args[configIndex + 1] : "tools/learning-proof.config.json");
  const configBytes = fs.readFileSync(configFile);
  const config = JSON.parse(configBytes.toString()) as ProofConfig;
  validateLearningProofConfig(config);
  const { profile, libraryRoot, sourceFile } = loadProfileSettings(app);
  const outputRoot = resolveOutputDirectory(profile, config.output_directory);
  assertEvaluationOutput(libraryRoot, outputRoot);

  if (args.includes("--prepare")) {
    if (fs.existsSync(outputRoot)) throw Error(`Learning-proof output already exists: ${outputRoot}`);
    const sourceBytes = fs.readFileSync(sourceFile);
    const sourceRoot = libraryRoot;
    const preparedLibraryRoot = path.join(outputRoot, "prepared", "library");
    const fixture = prepareFixtureLibrary(sourceBytes, sourceRoot, preparedLibraryRoot, config);
    const dryRun = await runOfflineCases(sourceBytes, sourceRoot, path.join(outputRoot, "dry-run"), config);
    writeJson(path.join(outputRoot, "dry-run", "report.json"), dryRun);
    const dryRunBytes = fs.readFileSync(path.join(outputRoot, "dry-run", "report.json"));
    const sourceAfter = fs.readFileSync(sourceFile);
    if (hash(sourceAfter) !== fixture.source_manifest_sha256) throw Error("The source library changed during learning-proof preparation.");
    const prepared = { version: 1, created_at: new Date().toISOString(), config_sha256: hash(configBytes),
      source_library_root: sourceRoot, source_manifest_sha256: fixture.source_manifest_sha256,
      source_manifest_bytes: fixture.source_manifest_bytes, copied_library_sha256: fixture.copied_library_sha256,
      copied_library_bytes: fixture.copied_library_bytes, source_guide: fixture.source_guide, withheld_guide: fixture.withheld_guide,
      confirmed_addition: fixture.confirmed_addition, score_feedback: fixture.score_feedback, copied_images: fixture.copied_images,
      offline_dry_run_status: dryRun.status, offline_dry_run_sha256: hash(dryRunBytes),
      cap: config.budget, accounting: config.accounting };
    fs.mkdirSync(outputRoot, { recursive: true });
    fs.copyFileSync(configFile, path.join(outputRoot, "config.json"));
    writeJson(path.join(outputRoot, "prepared.json"), prepared);
    process.stdout.write(JSON.stringify({ event: "learning_proof_prepared", output: outputRoot, source_manifest_sha256: fixture.source_manifest_sha256,
      source_unchanged: true, dry_run: { paid_attempts: dryRun.paid_attempts, stubbed_provider_requests: dryRun.stubbed_provider_requests,
        maximum_possible_calls: dryRun.maximum_possible_calls, cap: dryRun.cap,
        cases: dryRun.cases.map((item: any) => ({ id: item.id, outcome: item.outcome, provider_calls: item.provider_calls })) } }) + "\n");
    return;
  }
  if (args.includes("--run-paid")) {
    const result = await runPaidCases(app, safeStorage, nativeImage, config, configBytes, outputRoot);
    process.stdout.write(JSON.stringify({ event: "learning_proof_finished", output: outputRoot, status: result.status,
      paid_calls: result.paid_calls, cases: result.cases }) + "\n");
    return;
  }
  throw Error("Choose --prepare for the offline dry run or --run-paid for the configured single live proof.");
}
