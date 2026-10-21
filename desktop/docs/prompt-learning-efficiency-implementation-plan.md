# Prompt, learning and cost improvements — ordered coding plan

Date: 20 October 2026
Status: Phases 1–9 implemented; visual rollout and explicitly authorized live-library migration pending where recorded
Audience: Coding agents implementing this plan one phase at a time

## Objective

Make usage accounting trustworthy, reduce repeated prompt and learning work, and improve the connection between the user's controls and the generated image. Preserve immutable artwork history, explicit user preferences, correction evidence and the existing scene, creature, terrain, path and wall workflows.

This plan replaces the implementation sequence in [the original app review](../../App%20review%20-%20Learning,%20Controls,%20Cost%20%26%20Prompt%20Evaluation.md). It incorporates the subsequent code and data evaluation. Implement the numbered phases in order. Complete and commit each phase before starting the next. The future-work section is a separate backlog, not an instruction to implement additional features.

## Evidence and limits

These are observations from the active library on 20 October 2026, not permanent test expectations. Recompute the baseline in phase 1 without changing the source library.

| Observation | Baseline and interpretation |
| --- | --- |
| Canonical request ledger (recomputed in Phase 1) | The active 23.3 MB manifest has SHA-256 3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd. The ledger identifies 386 top-level attempts: 377 with response usage and 9 unavailable. Reported usage totals 3,381,863 input and 321,525 output tokens, including 161,992 cached-input tokens (4.8%) and 2,954,170 cache-write tokens. Reference discussions contain 141,328 cached-input tokens; image-generation responses contain no cache reads. A prior flat-field scan missed 280,995 input tokens stored under usage.response in 28 generation records. Image-tool usage is unavailable for 95 image-generation attempts and not applicable for 291 requests. 139 explicit historical estimates total $0.1407; none is marked complete. Image costs remain unavailable. |
| Score/practice reviews | The canonical ledger identifies 22 score-learning and 1 practice attempts. Eighteen have response usage totaling 378,807 tokens; five score-learning attempts have unavailable response usage. The earlier 12 run-record attempts (10 no-change and 2 failed) describe the newer-run subset; legacy owner-only records are separate attempts. Earlier feedback produced five guide versions and practice produced one. A no-change decision can be correct; repeated unnecessary reviews are the efficiency problem. |
| Correction checks | Across 28 current reviews and 72 assessed items: 23 satisfied, 41 unmet and 8 uncertain. These are model assessments, not independently verified human outcomes. Repeated items along a correction sequence are not independent samples. |
| Second-check value | The detail pass disputed 4 of 27 overview judgments of satisfied. Agreement on 64 of 72 items does not establish that the detail pass is unnecessary. |
| Conditional-check savings | Applying the proposed all-unmet condition retrospectively saves about 17.7% of check tokens. Retaining detail checks for wall targets reduces that estimate to about 7.9%. This does not measure the cost of extra redraws caused by false failures. |
| Guide comparison | The 12-image benchmark averaged 5.83/10 for the original guide and 4.83/10 for the consolidated guide. This small sample does not identify the cause or prove a general relationship between prompt length and quality. |
| Manifest | Approximately 23.3 MB. Save operations clone, validate, back up, rewrite and hash it. Measure latency before setting a storage target. |

The confirmed shading example is a useful regression case: a new scene with shading 15 against the default 40 was rewritten as requesting deeper shadows. It establishes a failure in that request, not that all numeric instructions are meaningless.

## Instructions for the implementing agent

1. Read the applicable `AGENTS.md`, inspect the working tree, and identify the first unfinished phase. Preserve unrelated edits. Do not reset, clean, stash, amend or overwrite another contributor's work.
2. Read the phase and its dependencies before editing. File names below identify entry points; follow actual callers, persistence and UI contracts as necessary.
3. Use temporary libraries and a mocked provider for automated checks. Read production data directly for analysis; do not open it through a store that can perform recovery or migration. Do not generate images, run billable reviews, rewrite the live guide or migrate the live library merely to complete a test.
4. Implement the entire phase, including its meaningful regression tests, compatibility handling and completion record. Avoid unrelated refactors and new dependencies unless needed for the phase.
5. Follow the validation and commit procedure below. Only then proceed to the next phase if the user's assignment includes it.
6. If a paid evaluation or a product decision is pending, record that fact precisely. Continue later independent offline work when dependencies permit. Do not count unperformed art validation as passed or enable an experiment whose rollout requires that evidence.

### Validation and one commit per phase

For every phase:

1. Run the relevant focused tests and `npm.cmd test` from `desktop/`. Run `npm.cmd run test:ui` for changes to UI, workflow, persistence or shared request behavior. Add `test:creatures`, `test:terrain`, `test:paths` and `test:walls` when those workflows are affected. These are this plan's validation requirements; `AGENTS.md` specifically requires packaging after every workspace change.
2. Update this document's phase record with the implementation, checks, measured results and remaining validation. Review the complete diff, including instruction and documentation edits.
3. **After the final workspace edit, run `npm.cmd run package` from `desktop/` and wait for success.** This rebuilds the desktop app and its Windows portable executable. Documentation-only edits also require packaging. Any subsequent edit requires another successful packaging run before the phase is finished.
4. Inspect the working tree and staged diff. Stage explicit paths belonging to this phase; avoid `git add .` and `git add -A`. Exclude API keys, production library data, personal artwork, temporary files and unrelated edits. Keep ignored executable/build outputs out of source commits unless repository policy explicitly tracks them.
5. Create one local commit with the phase's suggested message, adjusting the description to the final change. Include the updated completion record in that commit. Do not push, create a PR or amend earlier commits unless the user requests it.
6. Verify the commit contents and report the commit hash, validation, portable executable path, and any remaining unrelated changes. If tests or packaging fail, repair within scope and retry. If still blocked, report the failure and leave the phase incomplete; do not bypass checks or create a success commit.

Do not put a phase's own commit hash into its pre-commit completion record: that would require another edit and packaging run. Return the hash in the agent's final report; a later phase may record it if useful. If the user requests work on an already completed phase, make a new follow-up commit rather than rewriting history.

Suggested commit prefix: `phase-N:`. If a new branch is needed, use the repository's default `codex/` prefix. Work in the existing suitable branch unless the user's instructions require otherwise.

### Compatibility requirements throughout

- Freeze the effective prompt, developer instructions, controls, references and relevant policy versions for new jobs. Retrying an old job uses its frozen inputs, including legacy behavior; it does not silently acquire the newest composer or policy.
- Preserve the existing model choices, image settings, image hashes, correction limits, cancellations, source provenance and module-specific geometry rules unless a phase explicitly changes one of them.
- Keep old records readable. Treat missing measurements as unknown rather than zero. Never manufacture scores, Keep decisions, image usage or dollar costs.
- Respect current user authorization. This plan itself does not authorize billable calls or changes to the user's artistic preferences. Ordinary reversible implementation and mocked validation need no additional confirmation.

## Sequence

| Phase | Deliverable | Main dependency |
| --- | --- | --- |
| 1 | Canonical usage ledger and reproducible baseline | None |
| 2 | Sanitized provider-response evidence and image-usage visibility | 1 |
| 3 | Stable prompt structure, preserved control authority and deduplication | 1–2 |
| 4 | Explicit score learning with bounded evidence | 1, 3 |
| 5 | Semantic control instructions with existing controls preserved | 3–4 |
| 6 | Lighter highlight analysis with full-scene scope preserved | 2–5 |
| 7 | Complete rule-review context and maintainable learned-rule rendering | 3–6 |
| 8 | Conditional correction-check experiment and replay report | 1–7; default remains dual-check pending evaluation |
| 9 | Measured storage improvement with recoverable migration | 1–8 implemented; experiment rollout is not a dependency |

## Phase 1 — Canonical usage ledger and baseline

**Entry points:** `src/shared/types.ts`, `src/renderer/App.tsx` (`UsageScreen`), provider usage records, and a new shared usage collector used by the UI and an offline reporting tool.

**Implement**

- Enumerate top-level requests for generation, highlight analysis, correction assessments, localization, score/practice learning, reusable-rule checks, historical guide proposals and reference discussions.
- Deduplicate by provider response ID. Prefer individual attempt/run records over owner summaries. Do not count copied parent snapshots, histories, references, revisions or embedded correction reviews as additional requests. Use a documented stable attempt identity for legacy records without a response ID; do not deduplicate genuinely separate attempts just because their prompts match.
- Keep response usage and tool usage as separately identified scopes. Do not add nested usage into response totals until the provider's accounting relationship is established. Preserve all returned token detail fields.
- Distinguish recorded zero from unavailable usage, failed calls with known usage from calls with unknown usage, and recorded totals from complete billing totals. Flag inconsistent duplicate records rather than silently summing or discarding conflicts.
- Produce a read-only JSON/Markdown baseline report containing source manifest hash, collection time, request counts, totals by category, cache reads/writes, coverage gaps and accounting method. Write reports to an explicit output folder outside the production library.

**Accept when**

- A fixture containing one response in a job, revision, parent snapshot and history counts it once; separate failed/retried responses count separately.
- Reference-learning cache hits appear in totals. Owner summaries do not double-count learning attempts. Unknown image costs remain unavailable.
- UI and offline report agree for the same fixture. The source manifest hash is unchanged after analysis. Historical totals are described, not hard-coded into assertions.

**Commit:** `phase-1: unify usage accounting and baseline reporting`

## Phase 2 — Preserve provider evidence and expose image usage

**Entry points:** `src/main/provider.ts`, `src/main/studio.ts` (`generateJob`, learning/check calls), `src/shared/types.ts`, and the usage UI.

**Implement**

- Preserve a sanitized response envelope: response ID/status, raw usage blocks, image-tool call IDs, tool metadata and revised prompt. Remove base64 image results and any request credentials or encoded image data. Retain the PNG through the existing image path.
- Persist billable response evidence before local parsing, image import or later validation can fail. Make an attempt's response evidence survive restart and keep retry explicit. Recording a provider error must not discard returned usage.
- Initially support and test `image_generation_call.usage`, which the parser already reads. Inspect actual sanitized evidence when available before adding other extraction paths. Empty `image_usage` alone does not prove a parser defect or that the missing amount can be reconstructed.
- Show response/mainline usage and image-tool usage with their availability and accounting scope. Include a dollar estimate only when both the measurement and applicable price source are established; otherwise keep cost unavailable.

**Accept when**

- Fixtures cover tool usage present, absent, unfamiliar, failed/incomplete response, and successful response followed by import failure.
- Sanitized files retain useful metadata and contain no base64 result or credential. One response is still one ledger request.
- Restart/retry preserves previous response evidence and does not silently rebill an already saved result. Existing response files remain readable.

**Commit:** `phase-2: retain sanitized provider evidence and image usage`

## Phase 3 — Stable prompt structure and fewer duplicates

**Entry points:** `src/main/prompts.ts`, `src/main/studio.ts` (`prepare`, `generateJob`, `checkGeneratedCorrections`), `src/main/direction-parameters.ts`, and provider request construction.

**Implement**

- Separate stable workflow policy and baseline style from dynamic scene content. Keep scope-specific guides and references outside the global prefix when they vary. Stable content may change when its guide/reference version changes; byte identity is required only for equal stable inputs.
- Establish explicit authority in the fixed developer policy: protected camera/grid/output constraints; latest explicit note and corrections; user-selected adjustable style properties within their allowed scope; saved explicit preferences; score-inferred preferences; baseline style. Preserve material-specific overrides of broader style controls. Resolve conflicts consistently in every composer.
- Place dynamic scene brief, effective controls, parent image, corrections and latest note in clearly labeled user content. Include each correction payload once. Final reminders refer to correction IDs rather than repeat the payload or note. Preserve reference roles and the parent/mask/edit ordering required by each workflow.
- Remove duplicated control-scope instructions only after the fixed policy delegates the appropriate authority to dynamic controls. A lower-priority user block cannot override contradictory developer rules by itself.
- For checks, share stable rules and the identical clean images before pass-specific instructions/crops. Use eligible message boundaries or supported explicit cache breakpoints. Reordering within one message alone is not proof of cacheability.
- Verify cache options against official documentation for the configured model before using them. Cache only useful reusable context, account for cache-write charges and expiry, and preserve compatible tool/settings/image detail. Do not promise a particular hit rate or token saving.
- Version/freeze the new request structure. Old retries remain compatible. Update intentional prompt snapshots with an explanation, alongside semantic regression assertions.

**Accept when**

- Different scene briefs/controls with the same stable inputs share an identical stable developer block, and changing a guide invalidates that identity.
- Correction payloads and latest note appear once; all requested outcomes and reference roles survive. Tests cover note/correction precedence, adjustable SVG/shading overrides and protected geometry.
- Mocked request capture covers scenes, creatures, terrain, paths, walls, redraw and masked edit. Old frozen retries reproduce their old effective request.
- The offline report shows actual character/estimated-token differences. A future live cache test records cache reads, writes, settings and elapsed time; it is pending until authorized.

**Commit:** `phase-3: stabilize prompt prefixes and remove repeated instructions`

## Phase 4 — Explicit score learning with bounded evidence

**Entry points:** `src/main/studio.ts` (`decide`, `reviewGuide`), `src/main/learning.ts`, `src/main/prompts.ts` (`learningPrompt`), bridge contracts and `src/renderer/App.tsx`.

**Implement**

- Remove automatic score review from an ordinary scored Keep. Add an explicit **Learn from scores** action for an eligible kept revision. Preserve the deliberate practice-completion review and explicit retries. Automatic batching is future work, not a second mechanism in this phase.
- Follow `parent_id` from the selected kept revision to construct the ordered evidence chain. Handle missing parents/cycles without inventing evidence. Keep relevant scores, original comments, decisions, frozen requests and check outcomes; exclude unrelated sibling images by default.
- Preserve the learning prompt's caution that scores cannot identify which simultaneous change caused improvement. Do not reinterpret omitted siblings as rejected evidence or turn a Keep into approval of every feature.
- Send history JSON once. Image captions contain only iteration/revision identity and role. Freeze the chosen evidence set and guide version in the learning attempt.
- Recognize an already completed review of the same evidence/guide signature so an unchanged action does not silently spend again. Make intentional re-review or failed-attempt retry explicit. A new evidence set or relevant guide change can be reviewed normally.

**Accept when**

- Keep performs no provider request; the explicit action performs the expected request and displays its state/result.
- A branched-history fixture sends the selected chain in correct order, with captions free of repeated history. Practice behavior remains intact.
- Cancellation, failure, restart and deliberate retry preserve evidence and usage. No-change remains a successful outcome without a guide revision.

**Commit:** `phase-4: make score learning explicit and bound its evidence`

## Phase 5 — Semantic control instructions

**Entry points:** `src/shared/art.ts`, `src/shared/direction-parameters.ts`, `src/main/direction-parameters.ts`, scene/creature/tile composers, `annotationPrompt`, and control UI descriptions where needed.

**Implement**

- Preserve all existing controls, saved numeric values, one-unit interactions, hover examples and legacy frozen requests. Improve their prompt translation before changing the UI or clamping historical values.
- Add a shared semantic description for each applicable control: affected property, less/more wording, baseline/inherit behavior and interaction scope. Compile direction explicitly instead of relying on a raw number and a two-ended description.
- Distinguish absolute treatment from change relative to the parent. Shading 15 against default 40 means flatter than the base style; changing a parent from 10 to 15 means slightly deeper than that parent while still below the default. Unchanged values do not request another cumulative change.
- For new scenes, omit default controls only when their meaning is established in the baseline. For refinements, omit unchanged controls only when parent preservation establishes their treatment. Emit changes needed to explain an override or its withdrawal. Optional zero means Current/inherit; it does not promise to undo an earlier image change.
- Keep numeric values in saved/UI records. The image-facing control instructions use semantic direction and, where justified, a documented per-control strength mapping. Do not impose one arbitrary universal conversion or silently merge distinct controls. Treat strength thresholds as provisional until art testing.
- Keep scene-only controls out of creature requests and geometry controls subordinate to required construction planes. Update highlight suggestions to use the same semantic contract while returning valid saved numeric targets.

**Accept when**

- Tests cover new shading 40→15, refinement 40→15 and 10→15, unchanged treatment, signed optional controls, inheritance, large/negative legacy values and material-specific overrides.
- Captured requests express the intended direction without contradictory baseline adjectives. Raw control numbers are absent from the image-facing control section; legitimate dimensions, correction IDs and grid metadata remain allowed elsewhere.
- Persistence, hover examples and all affected modules pass regression checks. A paired image benchmark is prepared to measure direction and style separately; wording tests alone do not establish visual reliability.

**Commit:** `phase-5: translate art controls into explicit semantic directions`

## Phase 6 — Lighter highlight analysis

**Entry points:** `src/main/prompts.ts` (`annotationPrompt`), `src/main/studio.ts` (`analyzeAnnotation` path), `src/main/provider.ts` (`inputImage`), crop utilities and creature highlight handling.

**Implement**

- Separate interpreting the correction from reviewing a reusable rule. Let the latter perform the existing full-guide novelty/conflict review; avoid sending the full guide twice when interpretation does not need it.
- Retain the policy, protected constraints and targeted style context needed to understand the user's words. If an explicit comment refers to a guide rule, include that rule/context or use the existing full-context path rather than guessing.
- Add a validated image-detail parameter with the current default preserved for unrelated callers. Prepare a bounded clean crop and locator information alongside full-scene context. Lower-detail overview is an experimental option until matching-instance coverage is checked.
- Preserve scene-wide matching scope, original comments, clarifications, ambiguous/local requests and inherited-location uncertainty. A crop must never silently turn a scene-wide edit into a local edit.

**Accept when**

- Fixtures cover boundary/invalid polygons, small features, matching instances outside the crop, local edits, unclear feedback and references to existing guide rules.
- Crop dimensions/detail and context selection are recorded for review. Reduced-context requests still retain the full-scene instruction and original user evidence.
- Tests cover rule review after interpretation, safe fallback and cancellation/retry. The report separates measured text reduction from pending visual interpretation quality.

**Commit:** `phase-6: reduce highlight context while preserving correction scope`

## Phase 7 — Complete rule review and maintainable learned rules

**Entry points:** `src/main/rules.ts`, `src/main/studio.ts` (`reviewPreferences`), `src/shared/art.ts` (`mergeLearning`, `withoutLearning`), `src/main/prompts.ts` (`generationGuide`), and guide records/UI.

**Implement in two steps within this phase**

1. Extend the existing review with complete, scope-appropriate protected-rule context. Its current decisions already include add, covered, local, replace, conflict and uncertain. Allow the parser to validate a conflict citation from either protected policy or the editable guide, with explicit origin. Replacement can target only an eligible editable rule; protected policy is never silently replaced. Preserve qualifiers and existing explicit-confirmation requirements.
2. Introduce a source-aware representation/rendering path for learned rules, reusing the current rule catalog where possible. Group active learned preferences by topic with one learned heading, while retaining source IDs, scope, confidence, replacements and superseded history. An updated highlight must replace only its own contribution; unchanged sources must survive. Read legacy per-source marker blocks and preserve all frozen guide snapshots.

**Boundaries and acceptance**

- Do not automatically resolve artistic tension by choosing a preference for the user. Distinguish adjustable style language from genuinely protected geometry/output rules. SVG-like style versus hand-inked variation needs precedence or explicit replacement; low walls with readable faces and functional props with emblems are not inherently contradictory.
- Tests cover protected conflicts, compatible scoped rules, explicit supported replacement, inferred preferences attempting replacement, duplicate proposals and removal/re-review of one source among several.
- Produce a candidate consolidated guide/rendering and a before/after rule-coverage report. Exact duplicates may be removed deterministically; semantic condensation, added style anchors and changes of artistic preference remain separate experiments.
- Keep the existing live guide effective until a proposed semantic rewrite has been reviewed and validated. Do not globally rewrite historical guide text or weaken the rule-evidence checks to make the guide shorter.
- A named rollback path restores the prior rendering/version for new requests; frozen jobs remain unchanged.

**Commit:** `phase-7: review full rule context and preserve learned-rule provenance`

## Phase 8 — Conditional correction-check experiment

**Entry points:** `src/main/studio.ts` (`checkGeneratedCorrections`), `src/main/corrections.ts`, `src/shared/corrections.ts`, shared review records and the check-result UI.

**Implement**

- First produce an offline counterfactual report from saved paired assessments. Calculate skipped detail calls/tokens, disagreement cases, affected wall targets and the unavailable downstream redraw cost. Include archived review attempts without double-counting their current aliases.
- Add an explicitly selected experimental policy, frozen per job. Keep the existing two-pass policy as the normal default. Support conditional mode in isolated evaluation without introducing a broad configuration framework.
- In conditional mode, skip detail only after a complete, successfully parsed overview marks every required correction unmet, with no wall/required-feature target. Satisfied, uncertain, superseded, malformed or missing items do not qualify for skipping.
- Represent a deliberately skipped pass and its reason separately from a failed, interrupted or missing assessment. A single all-unmet overview may yield needs-changes, but cannot certify satisfied or stand in for two independent observations.
- Retain existing two-pass evidence requirements for a stalled stop. Do not loosen stall detection solely to accommodate the skipped pass. Preserve maximum automatic attempts, existing progress rules, cancellation and restart behavior. Saved legacy reviews remain interpretable.

**Accept when**

- Replay totals are reproducible and include the four overview-unmet/detail-satisfied cases as potential false failures, not ground truth.
- Tests cover every eligibility branch, mixed corrections, feature targets, partial failure, recheck/restart, single-pass display, stall behavior and frozen-policy retries.
- A paid pilot, when authorized, measures total tokens and dollars where available across both checks and follow-up generations, human-reviewed false passes/failures, correction completion and latency.
- Default rollout remains pending until that pilot establishes a useful tradeoff. Do not advertise 45% savings or mark the skipped pass as a second agreeing checker.

**Commit:** `phase-8: add correction-check replay and an isolated conditional policy`

## Phase 9 — Profile and externalize large frozen records

**Entry points:** `src/main/library.ts` (`commit`, validation, recovery, job/revision export), record types, callers reading frozen content and library-copy support.

**Implement**

- Measure manifest size by field/category, representative save latency, loading time and memory in an isolated copy. Identify repeated snapshots as well as long text. Set a measured target; do not promise a 1 MB manifest from text extraction alone.
- Move selected immutable prompt/review/history payloads into versioned files under their owning job or record folder. Keep bounded metadata, relative paths and content hashes in the manifest. Reuse existing frozen files where their contents match the required record.
- Resolve payloads through an explicit loader compatible with old inline records. Update retry, learning, comparison, export, library copy and UI access together. Avoid rehydrating every payload into the manifest on the next save.
- Stage and verify payload files before atomically switching the manifest to reference them. Keep the original manifest/backup recoverable. Preserve locking, external-change detection and validation. A failure before manifest replacement must leave the previous library usable.
- Bound file access to the selected library and verify hashes. Missing, corrupt or escaping paths produce an actionable error without inventing replacement content or issuing a paid request. Do not delete old payloads as part of migration.
- Test and provide a reversible migration on a copied library first. Live migration is a separate explicitly selected action after the report and recovery checks are available.

**Accept when**

- Legacy and migrated fixtures support retry/export/history/learning and library copying with identical effective prompts, evidence and image hashes.
- Failure injection covers interrupted payload writes, interrupted manifest replacement, missing/corrupt payloads, competing writes and backup recovery.
- The before/after report shows measured size/latency/memory and remaining costs. Recovery preserves data across all tested interruption points.

**Commit:** `phase-9: externalize frozen payloads with verified recovery`

## Art evaluation and rollout decisions

Prepare evaluation tools and frozen inputs without billable calls. Use the existing [art benchmark workflow](art-benchmark.md), adapting it to vary one condition at a time; its current guide-only comparison does not automatically validate controls, highlight interpretation or check policies.

When the user authorizes a bounded live evaluation, record the exact image/text call budget, models, settings, reference hashes, prompt/policy versions and stop conditions. Do not silently rerun ambiguous billed attempts. Keep the production library unchanged and report its before/after hash.

- **Prompt cleanup:** Compare style, correction coverage, reference-role preservation, cache reads/writes and total token usage. Shorter rewritten text is not proof that requirements survived.
- **Control translation:** Compare flatter/stronger shading and other selected directional changes using matched scene inputs and repeated samples. Collect actual human direction/style judgments separately from model assessments. Preserve uncertainty caused by image variability.
- **Guide rendering:** Inspect source/rule coverage first; then compare style against the current approved guide. No required output length such as 3.5k characters overrides correction or style requirements.
- **Highlight analysis:** Use small features and image-wide matching cases to check that a lower-detail overview or reduced guide context does not lose relevant instances or intent.
- **Conditional checks:** Evaluate whole-sequence cost and correctness. One avoided text check followed by an unnecessary image request may increase cost.

A small benchmark is descriptive evidence. Define the specific acceptance decision before running it; do not invent a statistical guarantee or promote an experiment just because code tests pass. Record default changes and pending rollout separately from implementation completion.

Official implementation references, to recheck when coding: [prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching), [image-generation tool and revised prompts](https://developers.openai.com/api/docs/guides/tools-image-generation). API details and availability can change; use supported options for the configured model.

## Separate future work

Remaining future work is separate from completion of this document's coding sequence:

- Replace numeric UI controls with named levels, remove/merge controls or migrate their values. First establish which axes users need and which mappings improve visual direction without losing distinct properties.
- Add scene style-anchor references. Compare them experimentally and preserve their explicit visual role instead of assuming a best-rated scene is an ideal general reference.
- Add unattended automatic score learning. A user-triggered batch of up to eight explicitly selected kept, scored scenes now runs sequentially and reuses the existing unchanged-evidence check.
- Expand production assets with prop-sprite extraction and Godot TileSet export. Existing local tile validation establishes dimensions, masks and connections; it does not validate all generated masonry planes or artistic consistency. Prototype and inspect assembled assets before changing whole-scene generation's purpose or disabling its correction workflows. A local combined terrain/path/wall layout preview is now available for inspecting existing assets together.

### Follow-up quick wins — 2026-10-21

- Added a local unified evaluation review builder for completed image comparisons, highlight interpretations and saved checker disagreements. It copies and hash-checks image evidence, preserves browser review progress, supports keyboard navigation and exports only after complete ratings and explicit human confirmation. It does not make model calls or edit the source library. See [art evaluation review and assets](art-evaluation-review-and-assets.md).
- Added the combined terrain/path/wall preview and the explicit sequential selected-score learning queue described above. Both are available from the Scenes workspace navigation. Score learning may make paid text requests only after the user starts the selected batch; failed requests are not retried by the queue.
- Godot TileSet export, automatic prop extraction and scene style anchors remain separate experiments. No whole-scene generation or correction workflow was changed.

## Phase completion record

For each completed phase, replace Planned with Implemented or Implemented / rollout pending, and add a short dated entry below the table. Include changed behavior, compatibility decisions, tests, packaging result/output path, measured results and pending experiments. Record a previous phase's commit hash only if useful; report the current phase's hash after committing.

| Phase | Status | Evidence / pending work |
| --- | --- | --- |
| 1 | Implemented | Shared canonical ledger and read-only report; 386 attempts, 377 recorded response scopes, 9 unknown; 104 tests and UI checks pass. See the dated completion record and report. |
| 2 | Implemented | Sanitized per-attempt provider evidence, image-tool usage, retry accounting and scoped usage display; 110 tests and UI checks pass. See the dated completion record. |
| 3 | Implemented / human visual review pending | Adjacent historical prompt versions completed 12 images and 8 checks with actual usage/cache evidence; no art-quality win established. See batch 2. |
| 4 | Implemented | Explicit score learning; live art-quality evaluation remains unperformed. See the dated completion record. |
| 5 | Implemented / human visual review pending | Initial 12-image shading pilot and 10-image parent/control pilot completed; direction/style ratings remain blank. See both evaluation batches. |
| 6 | Implemented / rollout pending | Full guide/high detail remain normal. Independent overview-detail and guide-context pilots completed 24 calls each; human coverage and creature evaluation remain pending. See both batches. |
| 7 | Implemented / rollout pending | Complete scoped protected-rule citations and source-aware consolidated learned preferences; no semantic rewrite or live-guide migration. See the dated completion record. |
| 8 | Implemented / rollout pending | Read-only replay and dispute packet prepared; dedicated whole-sequence pilot remains pending after human dispute review. Current paid batches use dual checks and zero redraws. |
| 9 | Implemented / live migration pending | Representative copied-library profile reduced manifest 50.4% and exposed/fixed learning-array reopen recovery. Live migration remains a separate selection. See batch 2. |

### Phase 1 — completed 20 October 2026

- Added a shared ledger for generation, highlight analysis, correction assessment, localization, score/practice learning, reusable-rule checks, historical guide proposals and reference discussions. It deduplicates by provider response ID, uses stable legacy attempt identities, excludes copied snapshots and owner aliases, retains numeric usage detail, and keeps response and image-tool scopes separate. Recorded zero, unavailable usage and not-applicable tool usage are distinct.
- The Studio Usage screen and the offline report use the same collector and summary functions. Run the report with an explicit source manifest and output folder outside the library: npm run usage:report -- --source <library.json> --out <folder>.
- Read-only baseline report: desktop/output/usage-baseline-2026-10-20/usage-baseline-2026-10-20T18-12-03-017Z.md and the adjacent JSON. It records the manifest hash above and verifies the source remained unchanged. Billing completeness is marked incomplete; 95 image-tool scopes are unavailable, and no image costs are inferred.
- Validation: npm.cmd test passed (104 tests); npm.cmd run test:ui passed; npm.cmd run build passed. npm.cmd run package succeeded and produced desktop/release/Stronghold-Art-Studio-Next.exe.
- Remaining coverage gap: 9 attempts have no response usage, including 5 failed attempts with unknown usage. The 139 saved USD estimates are all incomplete. No later phase, billable evaluation, guide rewrite or live-library migration was started.

### Phase 2 — completed 20 October 2026

- Added a sanitized Responses API envelope for each provider attempt. It keeps the response ID and status, HTTP status, raw response and image-tool usage blocks, image-tool call IDs and metadata, and revised prompt. Image result bytes, encoded image data and credential fields are removed. The provider callback saves the envelope before response interpretation; unreadable, failed and incomplete HTTP responses also leave a status record when the HTTP response is available.
- Studio requests attach each evidence file to its existing attempt record under `provider-responses/<request-category>/<owner-id>/<attempt-id>.json`. Generation also keeps the backward-compatible `jobs/<job-id>/response.json` metadata shape and writes the PNG to the existing generated-image path. Retries retain earlier response IDs and usage as separate ledger attempts. A saved generated PNG is reused after restart without another provider call.
- The image parser now reads `image_generation_call.usage` even if that tool call has no usable PNG. Unfamiliar usage fields remain intact; absent usage remains unavailable. No alternate image-usage extraction path or cost is inferred.
- The Usage screen labels main-model response usage and image-tool usage as separate scopes. It displays dollar estimates only when all requests in that period have a complete estimate; current image costs remain unavailable without an established price source.
- Validation: `npm.cmd test` passed (110 tests); `npm.cmd run test:ui` passed; `npm.cmd run package` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`. Regression coverage includes sanitized success and failure envelopes, missing and unfamiliar image-tool usage, usage retention through later validation failure, explicit retries, restart recovery and ledger deduplication.
- No billable API requests or production-library changes were made. No live sanitized response was available for inspection, so support remains limited to the already parsed `image_generation_call.usage` field pending real evidence.

### Phase 3 — completed 20 October 2026

- New requests freeze a versioned structure with a shared developer policy, dynamic user content, a stable-input SHA-256, and optional cache settings. The authority policy fixes precedence for protected geometry, explicit notes and corrections, scoped controls, saved explicit preferences, score-inferred preferences and baseline style. Scene, creature, terrain, path and wall composers keep their workflow rules and reference roles while putting changing scene content, controls and notes in user content. Correction payloads and the latest note appear once; final reminders point back to correction IDs.
- Correction checks send the same clean images and shared target references before a cache breakpoint, then append the pass-specific overview or detail instructions and crops. The provider serializes explicit cache options with a 30-minute TTL for eligible prefixes. This follows the configured `gpt-6-luna` model family's documented cache support; see the [Prompt Caching guide](https://developers.openai.com/api/docs/guides/prompt-caching) and [Responses API reference](https://developers.openai.com/api/reference/resources/responses/methods/create). No cache hit rate or savings are promised.
- Jobs without the v3 structure keep their old request path and frozen instructions. Retrying an old correction check reconstructs its legacy payload, including its prior reviewed-instruction behavior. Existing module compatibility fields remain where older readers use them.
- A representative default-controls text fixture measured 10,026 characters before (8,165 user-content and 1,861 developer-instruction characters) versus 9,854 after (4,733 user-content and 5,121 developer-policy characters). The text-only total fell by 172 characters (1.7%). The rough estimates `ceil(characters / 4)` are 2,507 and 2,464 tokens, respectively; they are not tokenizer counts and exclude images and request-wrapper overhead. In that fixture the correction payload and latest note each appeared twice before and once after. The cache's actual read/write usage and token savings remain unmeasured.
- Validation: `npm.cmd test` passed (112 tests); `npm.cmd run test:ui`, `test:creatures`, `test:terrain`, `test:paths` and `test:walls` passed; `npm.cmd run build` and `npm.cmd run package` succeeded. Packaging produced `desktop/release/Stronghold-Art-Studio-Next.exe`.
- No billable API requests, live image evaluations or production-library changes were made. A live cache-read/write and elapsed-time evaluation remains pending; the implementation does not claim that prompt length changes improve artwork quality.

### Phase 4 — completed 20 October 2026

- A scored Keep now saves the user's decision without starting a provider request. Kept, scored revisions expose a separate **Learn from scores** action with visible reviewing, completed, no-change and failed states. Failed attempts can be explicitly retried; completed reviews expose **Review scores again** for an intentional re-review. Practice completion continues to review scores as before.
- Scene learning now follows only the selected revision's `parent_id` chain, ordered root-to-selection. It excludes sibling images, reports missing parents and cycles without filling in missing evidence, verifies each saved image hash, and retains the chain's scores, original comments, decisions, frozen request, correction outcomes and image hashes. Captions identify only the iteration and revision; the history JSON is sent once in the prompt. The learning attempt freezes its evidence, chain warnings, guide ID/hash, prompt and evidence signature.
- Repeating an unchanged completed review does not issue another request. A changed evidence signature or guide version can be reviewed, and the UI marks intentional re-review and failed retry explicitly. Previous completed records without the new signature fields remain readable and are checked against their saved history.
- Validation: the focused learning suite passed (15 tests); `npm.cmd test` passed (116 tests); `npm.cmd run test:ui` and `npm.cmd run test:creatures` passed. Coverage includes Keep without a request, explicit learning, selected branches, missing/cyclic parents, no-change deduplication, deliberate re-review, changed evidence, failure, cancellation, restart recovery, usage preservation and practice completion.
- `npm.cmd run package` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`. The final documentation update is followed by the required final packaging run.
- No billable provider calls, live artwork evaluations or production-library changes were made. Live evaluation of whether learned preferences improve artwork remains pending; no quality claim is made from mocked checks.

### Phase 5 — implemented 20 October 2026; visual rollout pending

- Added a shared semantic dictionary for applicable scene and creature controls, their scope, baseline behavior and per-control strength thresholds. New and refinement prompts now state direction explicitly, distinguish the final treatment from the change relative to a parent, avoid cumulative instructions for unchanged values, and explain that withdrawing an optional setting returns it to Current/inherit without undoing pixels already in the parent image. Control instructions omit raw numeric weights. Provisional thresholds remain subject to paired art evaluation.
- Applied the shared compiler across scene, creature, terrain, path and wall prompts. Creature requests exclude scene-only controls; structural controls remain subordinate to required construction geometry. Highlight suggestions use the same semantics while requesting valid saved numeric targets. UI hover descriptions now explain less/more, Current/inherit and scope; numeric controls, saved values, single-unit adjustments and existing hover examples remain intact. Existing frozen prompts and retries keep their original instructions.
- Prepared `tools/art-benchmark-control-direction.config.json`: three fresh scene briefs, two repetitions and two matched shading targets (15 and 60) under the same guide, for 12 planned images. Its gallery and report rate visible shading direction separately from overall style fit and summarize aligned, tied, reversed and unrated pairs. The configuration prepares offline; live generation has not been run.
- Validation: `npm.cmd test` passed (123 tests); `node tools/check-art-benchmark.mjs` passed and recorded no human ratings. The app, creature, terrain, path and wall UI smoke checks passed. Coverage includes absolute shading 40→15, parent changes 40→15 and 10→15, inherited reset, signed parameters, large/negative legacy values, control scope, persistence and frozen requests, plus separate benchmark score import and paired summaries.
- Final package validation after this completion-record update: `npm.cmd run package` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`.
- No billable image calls, live visual evaluations or production-library changes were made. The provisional strength mapping and actual visual distinction between the paired shading targets remain unverified; wording tests do not establish image quality.

### Phase 6 — implemented 20 October 2026; lower-detail visual rollout pending

- Highlight interpretation now receives the authority policy, protected art constraints and up to four exact guide lines matched to the original comment and user clarifications (maximum 1,800 characters). An explicit mention of a guide, rule, preference or guideline selects the complete guide. The later reusable-rule check still receives the complete guide after interpretation returns a candidate, so novelty and conflict review remain separate. Original feedback and clarifications stay in the interpretation evidence.
- Added validated Responses API image detail values (`auto`, `low`, `high`, `original`) while preserving the existing `high` default for other callers, following the [official Responses API image input reference](https://developers.openai.com/api/reference/resources/responses/methods/create). When a bounded crop is available, highlight analysis sends the full scene and locator at `low` detail plus a clean source crop at `high` detail. If the selection is invalid, its padded crop exceeds 768 × 768 pixels, or cropping fails or is unavailable, it safely sends the full scene and locator at `high` detail without a crop.
- Full-scene matching remains required across the scene or every relevant creature view unless the user explicitly asks for a local edit. Prompts label crops as detail evidence only and direct the model to inspect matching instances outside the crop. Each run stores its prompt, guide version and hash, guide-context character counts, image dimensions and detail levels, crop rectangle and hash when present, and fallback reason.
- A repeatable guide-context fixture measured 152 characters in the full guide versus 58 in the selected passage: 94 fewer characters (61.8%). This measures guide text only, not total request tokens or cost. The `low`-detail overview and added crop may change image-token use; no provider usage or visual matching result was measured.
- Validation: focused highlight/provider checks passed; `npm.cmd test` passed (129 tests); `npm.cmd run test:ui` and `npm.cmd run test:creatures` passed. Coverage includes boundary, invalid and oversized locators, small close-ups, scene-wide and local instructions, explicit guide references, rule-review ordering, crop fallback, clarification and cancellation/retry.
- `npm.cmd run package` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`. The required package run after this completion-record update is performed before finishing.
- No billable provider requests or production-library changes were made. The lower-detail overview's ability to find small features and matching instances outside the crop remains pending visual evaluation; implementation and prompt tests do not establish that result.

### Phase 7 — implemented 20 October 2026; visual guide rollout pending

- Rule reviews now receive the complete editable guide and a scope-appropriate protected-policy set: global environment reviews include the fixed camera, exclusions and grid/footprint rules; creature reviews include the three-view layout, anatomy, equipment exclusions, identity, alignment and creature output constraints. Every covered/conflict/replacement citation names its origin (`editable_guide` or `protected_policy`) and is checked against an exact active rule. Replacement remains limited to an explicit user quote that targets an eligible editable style rule; protected geometry/output constraints and score-inferred proposals cannot be replaced. Adjustable art-style language is not automatically treated as protected.
- Learned preferences now render under one `## Learned preferences` heading, grouped by topic, with source IDs, scope and confidence in metadata. Identical rules render once while preserving every contributor. Re-reviewing a source updates only that source's contribution; other contributors survive. Legacy per-source marker blocks are read and consolidated when learning changes the guide, guide history remains immutable, and existing saved versions provide the rollback path for future requests. Frozen jobs retain their recorded inputs. Prompt rendering strips the metadata comments from scene and creature generation, score-learning and reference-learning context; the review UI labels protected-policy versus editable-guide citations.
- Added a read-only candidate renderer and before/after coverage report, run with `npm run rules:report -- --source <library.json> --out <folder-outside-library>`. The active-library report was written to `C:\Users\User\AppData\Local\Temp\stronghold-phase7-rule-report-2026-10-20`. It found 83 active rules before and after, 13 learned source contributions before and after, 0 lost contributions or rule texts, and 0 repeated learned lines before and after. The candidate adds 774 characters for source/scope/confidence metadata; this is a rendering/provenance consolidation, not semantic condensation. The source manifest SHA-256 remained `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd` and read-only verification passed.
- Validation: the focused rules and learning tests passed; `npm.cmd test` passed (132 tests); `npm.cmd run test:ui`, `test:creatures`, `test:terrain`, `test:paths` and `test:walls` passed; `npm.cmd run build` passed. Coverage includes exact citation origins, scoped protected rules, explicit editable replacements, inferred-replacement rejection, duplicate-source preservation, source-specific updates/removal, legacy marker conversion, metadata-free prompts and read-only report verification.
- Final package validation after this completion-record update: `npm.cmd run package` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`.
- No billable provider requests or production-library changes were made. No semantic guide rewrite or live guide migration was applied. Visual review of the candidate against the approved guide remains pending; exact duplicate handling and code tests do not establish that an artistic rewrite improves image quality.

- Revalidation on 20 October 2026: the focused rules and learning suite passed (24 tests), `npm.cmd test` passed (132 tests), and `npm.cmd run test:ui`, `test:creatures`, `test:terrain`, `test:paths` and `test:walls` passed using mocked providers and temporary test libraries. The portable package was rebuilt successfully at `desktop/release/Stronghold-Art-Studio-Next.exe`. This revalidation made no implementation changes and did not call a live provider or migrate the production library; visual review remains pending.

### Phase 8 — implemented 20 October 2026; rollout pending

- New jobs freeze a versioned correction-check policy (`dual` or `conditional`). Omission selects `dual`; the normal UI continues to use it. Isolated evaluations can explicitly select `conditional`, and automatic follow-up jobs inherit that frozen choice. Legacy jobs without the field retain the original two-pass behavior, including on retry and restart.
- Conditional mode skips detail only when the overview parsed a complete checklist and every frozen correction is `unmet`, with no wall construction or required-feature target. Mixed, satisfied, uncertain, superseded, missing, malformed or failed overview results still run detail. A skip is saved as a distinct `skipped_passes` record with its reason. Its review can request changes, but one overview cannot certify satisfaction or trigger a stalled stop; stall detection still requires the original two successful observations. The result UI says when detail was skipped and that no second check confirmed the result.
- Added `npm run corrections:replay -- --source <library.json> --out <folder-outside-library>`. The report reads the manifest directly, includes archived attempts, deduplicates their current aliases, verifies the source hash, and keeps missing usage and downstream redraw cost unavailable instead of treating them as zero.
- Active-library replay: `C:\Users\User\AppData\Local\Temp\stronghold-phase8-correction-replay-2026-10-20\correction-replay-2026-10-20T21-54-23-897Z.md` (JSON beside it). It counted 29 unique review attempts and 28 complete pairs. Five pairs would skip detail (5 calls; 46,413 input plus 5,813 output tokens, 52,226 total). There were 8 correction-level disagreements and 4 overview-unmet/detail-satisfied cases, reported as potential false failures rather than ground truth. Ten paired reviews had wall targets; five otherwise all-unmet wall reviews covering five targets remained excluded. Downstream redraw cost is unavailable because saved usage does not give a complete, causally linked cost. Source SHA-256 stayed `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd` and read-only verification passed.
- Validation: `npm.cmd test` passed (139 tests); `npm.cmd run test:ui`, `test:creatures`, `test:terrain`, `test:paths` and `test:walls` passed using mocked providers and temporary libraries. Focused coverage includes all eligibility branches, partial failure, feature-target exclusion, explicit skip display data, recheck/restart, frozen-policy retries and automatic children, legacy jobs, and unchanged stall requirements. The replay fixture verifies alias handling, incomplete token coverage and the four potential false failures.
- Final packaging after this completion-record update: `npm.cmd run package` from `desktop/` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`.
- No billable calls, artistic preference changes or production-library migrations were made. A paid pilot remains pending authorization; default rollout stays dual-check until a pilot evaluates whole-sequence tokens and costs, human-reviewed false passes and failures, correction completion and latency. The counterfactual report and mocked tests do not establish artwork quality or human outcomes.

### Phase 9 — implemented 20 October 2026; live migration pending

- Added versioned frozen-payload references with bounded relative paths, byte counts and SHA-256 verification. Large immutable prompt, review and learning-history fields are externalized into owner-scoped files; existing matching prompt files are reused. Legacy inline records remain readable and are left inline on load. Existing schema-4 libraries keep their storage format unless an explicit migration is selected; newly created libraries use the external-payload format. Retry, learning, export, comparison and copy paths resolve the same frozen content, and later saves do not inflate the manifest by rehydrating sidecars.
- Payloads are written and verified before the manifest is atomically replaced. The existing backup, optimistic-write check and recovery path remain active. Missing, corrupt or out-of-library references fail with actionable errors; interrupted writes and competing commits preserve the last valid manifest. Migration and guarded restoration are available for an isolated copy, and the profiling command creates a copied library plus a pre-migration manifest rather than opening the source through the store.
- Added `npm run frozen:report -- --source <library-folder> --out <new-folder-outside-source>`. On the synthetic 468 KB fixture, it found 355,177 bytes of eligible frozen fields and reduced the manifest from 467,917 to 113,351 bytes (75.8%); two sidecar files were written and hash-verified, with the original manifest retained for recovery. The source SHA-256 stayed `74534a785252725009567dbd25ac0e2ae716ee229c053c058b67e904ef89b87e`.
- In the same fixture, open time measured 7.52 ms before and 5.52 ms after. No-op save time after opening measured 16.82 ms before and 8.09 ms after reopening the migrated copy. Directional memory snapshots after no-op save were 78.5 → 86.9 MiB RSS, 13.4 → 18.7 MiB heap and 3.7 → 7.5 MiB external memory. These process snapshots varied with the environment and do not demonstrate a memory reduction; profile a representative real library before choosing any memory-related target.
- Validation: `npm.cmd test` passed (143 tests); the focused frozen-payload failure/recovery tests passed. `npm.cmd run test:ui`, `test:creatures`, `test:terrain`, `test:paths` and `test:walls` passed with mocked providers and temporary libraries. Coverage includes inline compatibility, retry/history/learning/export/copy equivalence, missing/corrupt/escaping references, interrupted payload and manifest writes, competing commits, backup recovery, reversible copied-library migration and source-hash verification.
- `npm.cmd run package` from `desktop/` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`. The package command is repeated after this record update as required by the workspace instructions.
- No billable requests, artistic preference changes or production-library migration were made. Synthetic profiling does not establish the production library's storage impact; its separate profile and any live migration remain pending explicit authorization.

### Art evaluation follow-up — 20 October 2026

- The user authorized implementation and paid calls after the read-only rollout evaluation. Added provider-boundary image/text budgets, durable call reservations and sanitized evidence, verified result reuse, failure/interruption stops, canonical accounting, isolated runtime profiles, migrated frozen-payload snapshot verification, and explicit per-arm guide preservation. Single-image comparisons freeze zero automatic follow-ups; production correction limits remain unchanged outside the isolated configuration.
- Corrected the Phase 6 rollout mismatch: ordinary highlights use full guide context and high-detail overviews, with independent versioned opt-ins for reduced context and low detail. Production and evaluation share the same request builder and crop/fallback behavior. Analysis runs record their chosen policy.
- Completed exactly 12 shading image calls and 24 highlight interpretation calls, with no failed paid attempts, optional model comparisons, learning calls or production-library migration. Both used frozen approved guide/input evidence and verified the production manifest hash unchanged. Human judgments remain blank. The shading pilot does not validate parent-relative controls or old/new wording; the highlight pilot varies overview detail only and has no live creature cases.
- Measured low-detail highlight inputs were 22.90% lower, but output tokens were higher and mean elapsed time was 15.25 versus 13.92 seconds. Visual matching-instance equivalence and dollar savings remain unestablished. The 12 generated images still lack image-tool usage. Guide coverage remains 83 rules and 13 contributions; its image-facing rendering is only seven characters shorter. Saved disputes include three potential false-failure items in one eligible review. Dual correction checks remain normal.
- See [the full evaluation report and artifact links](art-evaluation-rollout-2026-10-20.md) for budgets, frozen hashes, measurements, acceptance criteria, qualitative agent observations and pending decisions. Tests and gallery checks do not turn pending human judgments into passed art validation.
- Validation: `npm.cmd test` passed (151 tests); focused budget/highlight/benchmark checks and `test:ui`, `test:creatures`, `test:terrain`, `test:paths`, `test:walls` passed. Both live galleries passed UI/image loading, blank-rating, draft persistence and human-confirmation checks without recording human ratings.
- Final package validation after the follow-up's final workspace edit: `npm.cmd run package` succeeded and produced `desktop/release/Stronghold-Art-Studio-Next.exe`.

### Second evaluation batch — 20 October 2026

- Continued under the user's authorization with a declared cap of 22 image and 32 text calls. Completed exactly that count with zero failed paid attempts: two genuine shading parents plus eight matched unchanged/adjusted children; twelve adjacent pre/post Phase 3 images plus eight correction checks; and 24 full/targeted guide interpretations with identical high-detail images. No automatic redraws, optional model comparisons or learning calls were enabled. Frozen inputs, historical source hashes, correction IDs and ordered reference roles were retained; the production manifest hash remains unchanged.
- Extended the bounded runner with real setup-parent jobs, case-specific direction ordering, immutable Git composer capture, numeric-contract matching, explicit legacy instruction freezing, per-condition usage/cache/elapsed measurements and frozen text audits. Restored saved encrypted-key access for isolated Windows runtimes by copying only their required encrypted crypto context; the no-network access check displays no key.
- Targeted guide context used 7.20% fewer input tokens; two explicit guide references fell back to full context. Interpretation differences still need human review. Structured historical requests used 2.82% fewer input and 4.12% fewer total response tokens in this sample, but fresh-scene text grew and both versions received needs-changes on both full-scope rock corrections. These measurements do not establish a style or correctness win. All human ratings remain blank; normal full-guide/high-detail and dual-check defaults remain.
- Profiled a copy of the actual 23,330,341-byte library. The first diagnostic exposed validation incorrectly rejecting externalized learning arrays and recovering the inline backup. Fixed verified-array validation and added migration/reopen/save/wrong-shape regression coverage; the profiler now rejects fallback to the old format. The verified rerun externalized 381 fields and reduced the copied manifest to 11,571,856 bytes (50.4%). Memory snapshots increased; no memory or opening-speed claim is made. The production library was never migrated.
- See [batch 2's report, measurements, galleries and pending decisions](art-evaluation-batch-2-2026-10-20.md). Remaining work includes actual human direction/style/intent judgments, creature and broader control coverage, semantic-guide style review and a separately bounded whole-sequence conditional-check experiment. These are separate rollout gates, not passed implementation tests.
- Validation: `npm.cmd test` passed (155 tests); focused evaluation/storage checks and `test:ui`, `test:creatures`, `test:terrain`, `test:paths`, `test:walls` passed. All three galleries passed their UI/image checks without recording human judgments. Required final packaging runs after this final record update, producing `desktop/release/Stronghold-Art-Studio-Next.exe`; completion requires successful packaging and its actual result is reported in the task.

## Copyable assignment for a future coding agent

> Read `desktop/docs/prompt-learning-efficiency-implementation-plan.md` and the applicable `AGENTS.md`. Implement the first unfinished phase in the numbered sequence, respecting its compatibility requirements and acceptance checks. Keep unrelated work intact and use mocked providers and temporary libraries for validation. Update the phase record, run the required tests, then run `npm.cmd run package` from `desktop/` after the final edit and wait for success. Review and stage only this phase's files and make one local commit using its suggested message. Report the commit hash, changes, checks, executable path and any pending evaluation. Do not start later phases unless assigned to continue, and do not run billable requests, change artistic preferences or migrate the live library without the authorization described in the plan.
