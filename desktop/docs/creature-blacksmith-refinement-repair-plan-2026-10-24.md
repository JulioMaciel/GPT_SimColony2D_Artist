# Creature Workspace: blacksmith refinement repair plan

Created: 2026-10-24. Last progress update: 2026-10-24.

Artwork: **Human blacksmith · female**, Creature Workspace · N / E / S.

**Overall status: IN PROGRESS. Evaluation complete; implementation 6 of 8 steps complete.**

## Goal and scope

Make a requested creature correction produce visible improvement without repeating ineffective generations, suppressing relevant selected controls, or paying for detail checks that lack detail evidence. Preserve the creature's identity, three-view alignment, unrelated artwork, and immutable version history.

This document is the requested planning deliverable and implementation checkpoint. It is a standalone plan, not an addition to or claim against the existing work-order queue. Existing uncommitted application changes were inspected and preserved when implementation began. On 2026-10-24, one budget-limited CRE-08 live run was completed against an isolated temporary copy; the original artwork library and profile remain untouched. The model checks found the requested boundary unmet, and the separate human A/B judgment is pending in the isolated Reviews workspace.

## Progress dashboard

Progress counts completed checklist items, not estimated effort. A checked item needs recorded evidence. A step becomes DONE only after its acceptance criteria and applicable checks pass and the required package succeeds after the last workspace edit. Dependencies describe delivery order; they are not claims that work has begun.

| ID | Repair step | Priority | Status | Checklist progress | Dependencies | Next action |
| --- | --- | --- | --- | --- | --- | --- |
| CRE-01 | Freeze an offline regression case | P0 | DONE | 4/4 | None | CRE-02 is the next repair step. |
| CRE-02 | Stop retries on no improvement or regression | P0 | DONE | 5/5 | CRE-01 | CRE-03 is the next repair step. |
| CRE-03 | Restore meaningful comparison close-ups | P0 | DONE | 5/5 | CRE-01 | CRE-04 is the next repair step. |
| CRE-04 | Preserve and expose selected control intent | P0 | DONE | 5/5 | CRE-01 | CRE-05 is the next repair step. |
| CRE-05 | Add a targeted creature repair strategy | P1 | DONE | 5/5 | CRE-02, CRE-03, CRE-04 | CRE-06 is the next repair step. |
| CRE-06 | Verify the correction and preservation efficiently | P1 | DONE | 5/5 | CRE-02, CRE-03, CRE-04, CRE-05 | CRE-07 is the next repair step. |
| CRE-07 | Show actionable progress and actual effort | P1 | DONE | 4/4 | CRE-02 through CRE-06 | Implement a per-version correction and effort summary; verify historical and restart-safe display. |
| CRE-08 | Validate, package, and record rollout evidence | P1 | READY FOR VALIDATION | 5/6 | CRE-01 through CRE-07 | Record the user's A/B verdict in the isolated Reviews case; decide whether any further live run is authorized. |

Status vocabulary:

- **NOT STARTED:** no implementation work recorded.
- **IN PROGRESS:** an owner is working; the checkpoint states the exact next action.
- **BLOCKED:** name the concrete missing input or failing prerequisite and how to resolve it.
- **READY FOR VALIDATION:** implementation exists; specified checks or visual evidence remain.
- **DONE:** acceptance criteria, required checks, and packaging passed with evidence.

For every update, change both the dashboard and the affected step's progress record. Record the owner, date, completed checklist items, actual check results, remaining work, and package receipt. Do not mark a fix complete because its proposal was written or because an image merely changed.

## Completed evaluation and baseline

Evaluation status: **DONE**. Existing images, frozen requests, draft targets, review outcomes, timestamps, and relevant source paths were inspected. This is diagnostic evidence, not implementation or user acceptance of the artwork.

Original comment:

> make it less evident the separation between the torso and arm region

| Version | Operation | Saved outcome |
| --- | --- | --- |
| V1 | Initial generation | Original strong torso/shoulder boundaries. |
| V2 | Requested edit | Both checks unmet; detail assessment described heavier outlines. |
| V3 | Automatic redraw 1 | Both checks unmet; visible change recorded without successful softening. |
| V4 | Automatic redraw 2 | Both checks unmet; overview described more strongly outlined separation. |
| V5 | Automatic redraw 3 | Both checks unmet and unchanged; stopped as `stalled`. |

Confirmed measurements for V2 through V5:

- Four image requests and eight visual assessments; 344 seconds from V2 request creation to V5 import, 10:07:40–10:13:24 on 24 October 2026 in America/Sao_Paulo.
- 34,587 recorded mainline generation tokens and 40,908 assessment tokens. Image-model usage is separately recorded as 12,818 tokens; do not equate token counts across models with dollar cost. Cost estimates are unavailable.
- All four provider PNGs are 1536 × 1024; saved parent versions are 768 × 512. Every correction review has zero matching comparison crops.
- Selected texture 15→5, ornament 25→20, interior lines −5→−10, and accent colors 5→10 were saved as deferred controls in every refinement. All five versions retained the same effective targets.
- All versions remain candidates; no accepted revision is recorded.

Source inspection explains the missing crops and control deferrals. The stop logic also permits repeated attempts when checks report `changed`, including adverse changes. The contribution of preservation wording and parent-image anchoring to generation failure is a supported hypothesis, not an isolated causal experiment.

## CRE-01 — Freeze an offline regression case

**Status: DONE · Progress: 4/4 · Owner: Codex chat `01a16e25-5e6c-7db1-8d91-e95515b008b7` · Date: 2026-10-24**

Dependencies: none. Priority: P0.

- [x] Extract minimal fixtures for the V1→V5 chain: original comment, interpreted instruction, selected/effective/deferred controls, strategies, review outcomes, dimensions, timestamps, and usage. Preserve source IDs and hashes.
- [x] Use synthetic PNGs for dimension/crop tests and minimal copied metadata for logic tests. Keep the full private library and profile out of fixtures; no artwork bytes were copied.
- [x] Add baseline assertions reproducing the four ineffective refinements, eight checks, absent crops, and four deferred controls. Distinguish observed defects from proposed behavior.
- [x] Record exact fixture/test paths and the baseline results in this step's evidence field.

Acceptance: an offline case reproduces the historical failure without provider calls or modifications to the original library. It can detect each planned behavioral change independently.

Likely files: `desktop/tests/creatures.test.ts`, `desktop/tests/corrections.test.ts`, `desktop/tests/studio.test.ts`, and a focused fixture directory under `desktop/tests/fixtures/`.

Evidence: fixture `desktop/tests/fixtures/blacksmith-torso-boundary/repair-case.json`; assertions `desktop/tests/blacksmith-repair-baseline.test.ts`. The fixture preserves source record IDs, revision and provider-PNG hashes, V1→V5 parent links, original and interpreted correction text, selected/effective/deferred control values, generation strategies, timestamps, review summaries, crop counts, and token totals. It contains no artwork or profile data. Four focused offline tests passed: four refinement jobs remain unmet across eight overview/detail assessments; all four have zero comparison crops; changed outcomes were recorded for V2–V4 and V5 was unchanged/stalled; all four selected style changes stayed deferred at the original effective targets. A synthetic 768×512 parent and 1536×1024 result reproduced the missing-crop baseline in the app review path; the temporary test library was removed. Recorded usage matches 34,587 mainline generation tokens, 12,818 image-model tokens, and 40,908 assessment tokens. No external provider calls were made. The unpacked Windows package succeeded at 2026-10-24 10:47:43 -03:00 with exit code 0; its receipt is saved outside the workspace.

Checkpoint record:

```text
Date and owner: 2026-10-24 · Codex chat 01a16e25-5e6c-7db1-8d91-e95515b008b7
Step ID: CRE-01
Status and completed checklist count: DONE · 4/4
Completed work and evidence: Minimal V1–V5 metadata fixture and four offline baseline assertions; see desktop/tests/fixtures/blacksmith-torso-boundary/repair-case.json and desktop/tests/blacksmith-repair-baseline.test.ts.
Files changed: those two files and this plan.
Checks run and actual results: npm.cmd exec -- tsx --test tests/blacksmith-repair-baseline.test.ts (from desktop/) · PASS, 4/4 tests.
Provider calls and usage, if any: none.
Remaining issue or concrete blocker: none for CRE-01.
Exact next action: begin CRE-02, following the plan's retry compatibility and decision-table review.
Package command, completion time, exit result, and external receipt path: npm.cmd run package from desktop/ completed 2026-10-24 10:47:43 -03:00, exit 0; receipt C:\Users\User\AppData\Local\Temp\codex-cre01-package-01a16e25-5e6c-7db1-8d91-e95515b008b7.log. The receipt also retains the earlier failed attempt and its corrected cause.
```

## CRE-02 — Stop retries on no improvement or regression

**Status: DONE · Progress: 5/5 · Owner: Codex chat `01a16e2e-0121-7453-bb46-afc8fba34dd2` · Date: 2026-10-24**

Dependencies: CRE-01. Priority: P0.

- [x] Add a versioned, outcome-specific progress field such as `improved`, `unchanged`, `regressed`, or `uncertain`, separate from completion status and generic pixel/visual change. Require concise evidence about the requested property.
- [x] Stop automatic follow-ups when independent valid checks agree that the requested correction did not improve or regressed. Do not require a failed whole-sheet redraw before this stop can apply. An unmet but improved correction may continue within the existing cap.
- [x] Preserve conservative behavior for mixed outcomes, disagreements, missing locations, failed checks, cancellation, and exhausted attempt limits. Mixed improvement and regression must not silently count as useful progress.
- [x] Keep historical assessments unchanged. A legacy `changed` flag alone cannot establish improvement; require a new assessment or explicit continuation instead of inventing a favorable progress value. Preserve restart/retry recovery without duplicate requests.
- [x] Add focused tests for regression, no improvement, partial improvement, already-satisfied outcomes, mixed corrections, uncertain evidence, and legacy records.

Acceptance: a new-policy equivalent of V2 or V4 that confirms stronger unwanted boundaries stops before another automatic generation. A visibly improved but incomplete correction remains eligible within the cap. Historical V1–V5 records remain readable and unchanged.

Likely files: `desktop/src/shared/types.ts`, `desktop/src/shared/corrections.ts`, `desktop/src/main/corrections.ts`, `desktop/src/main/creature-prompts.ts`, `desktop/src/main/studio.ts`, and their focused tests.

Evidence: added `CorrectionProgressV1` (`improved`, `unchanged`, `regressed`, `uncertain`) with concise property-specific evidence to each correction assessment and reconciled result. New prompts and parsed responses require this field; historical records remain readable and unchanged, and legacy `visible_change` values are never converted into progress. Two valid checks that agree on no improvement or regression stop the automatic chain before another image, including after the first edit; consistent improvement may continue up to the existing three-attempt cap. Conflicting pass outcomes, mixed directions across corrections, missing progress or locations, and uncertain evidence stop for review. A one-pass conditional review can continue only when it reports improvement. The review UI now offers a text-only recheck for legacy evidence and explains no-improvement and regression stops. Focused tests covered progress parsing, legacy compatibility, already-satisfied requests, partial improvement, pass disagreements, mixed corrections, missing locations, failed checks, cancellation, restart recovery, and the attempt cap.

Files changed for CRE-02: `desktop/src/shared/types.ts`, `desktop/src/shared/corrections.ts`, `desktop/src/main/corrections.ts`, `desktop/src/main/studio.ts`, `desktop/src/main/prompts.ts`, `desktop/src/main/creature-prompts.ts`, `desktop/src/renderer/App.tsx`, `desktop/tests/corrections.test.ts`, `desktop/tests/studio.test.ts`, and this plan. Check results: `npm.cmd exec -- tsx --test tests/corrections.test.ts tests/studio.test.ts` from `desktop/` · PASS, 89/89; `git diff --check` · PASS. Provider calls and usage: none; tests used mocked providers. Remaining work in CRE-02: none. Next action: begin CRE-03 after preserving this completed evidence.

Packaging record: the first `npm.cmd run package` attempt stopped in `tsc --noEmit` on TS18048 at `desktop/tests/corrections.test.ts:183` because the test did not narrow an optional review. The assertion now uses optional chaining. First-attempt log: `C:\Users\User\AppData\Local\Temp\codex-cre02-package-01a16e2e-0121-7453-bb46-afc8fba34dd2.log`. Final `npm.cmd run package` retry from `desktop/`; its completion time and exit result are recorded in `C:\Users\User\AppData\Local\Temp\codex-cre02-package-final-01a16e2e-0121-7453-bb46-afc8fba34dd2.log`.

## CRE-03 — Restore meaningful comparison close-ups

**Status: DONE · Progress: 5/5 · Owner: Codex chat owner token `dcdc398f-88a3-4d28-a8f7-edcc20753b96` · Date: 2026-10-24**

Dependencies: CRE-01. Priority: P0.

- [x] Define one deterministic comparison canvas for creature reviews. For this workflow, normalize generated output to the saved sheet dimensions using the same resize behavior as import, while retaining the untouched provider PNG.
- [x] Build parent/result crops from equivalent coordinates on that canvas. Record original dimensions, comparison dimensions, transforms, image hashes, and crop bounds; never describe a resized crop as native provider pixels.
- [x] Inspect corresponding regions in N/E/S when the correction applies across views. Validate inherited bounds against the current parent; moved or uncertain features require a recorded localization fallback, not a false alignment claim.
- [x] Give the detail pass real additional crop evidence. If it is unavailable, record why and label the check accurately. Preserve valid whole-sheet evidence and existing failure/uncertainty behavior.
- [x] Test 768×512 parents with 1536×1024 results, equal-size images, edge bounds, transparent output, moved features, missing crops, malformed images, and unsupported aspect changes.

Acceptance: the historical 2× size difference no longer suppresses all comparison crops. Parent and result crops cover the same scene area at a declared comparison scale. Invalid transforms fail explicitly rather than creating misleading evidence.

Likely files: `desktop/src/main/studio.ts`, `desktop/src/main/library.ts`, `desktop/src/main/regions.ts`, shared evidence types, and image-runtime/integration tests.

Evidence: the comparison canvas uses the saved Parent dimensions, and both comparison and creature import now share the same `LibraryStore.resizeImage` wrapper and codec behavior. Result aspect ratios must match before resizing; invalid or unsupported transforms produce explicit crop-unavailable evidence. Comparison records preserve provider-PNG and normalized-image hashes, original and canvas dimensions, transforms and per-crop bounds. Local creature annotations produce corresponding N/E/S cell crops; inherited positions and cross-view projections are labeled as localization fallbacks, with the clean whole sheets retained for relocation. Detail prompts receive the actual crop pairs and explicitly distinguish comparison-scale pixels from native provider pixels. Missing crop support, aspect changes, malformed images, and crop failures are recorded; malformed output is not sent as whole-sheet visual evidence. Offline checks passed: `npm.cmd exec -- tsx --test tests/studio.test.ts tests/creatures.test.ts tests/blacksmith-repair-baseline.test.ts` from `desktop/` · PASS, 90/90; focused reruns after the compile fixes passed 4/4 CRE-01 baseline tests and 4/4 comparison tests; `git diff --check` · PASS. The synthetic 2× baseline now receives three N/E/S crop pairs. Tests used isolated temporary libraries and mocked providers; no provider calls or edits to the persistent artwork/profile were made. The unpacked Windows package passed; the first attempt exposed two TypeScript errors which were corrected before the successful retry. The required post-checkpoint package is recorded in the final response's external receipt. No remaining CRE-03 work.

Checkpoint record:

```text
Date and owner: 2026-10-24 · Codex chat owner token dcdc398f-88a3-4d28-a8f7-edcc20753b96
Step ID: CRE-03
Status and completed checklist count: DONE · 5/5
Completed work and evidence: Deterministic saved-Parent comparison canvas; shared import/comparison resize wrapper; N/E/S creature crops; recorded transforms, hashes, dimensions, bounds, and localization fallbacks; accurate detail evidence status. Offline studio, creature, and frozen blacksmith regression checks passed 90/90.
Files changed: desktop/src/main/studio.ts, desktop/src/main/library.ts, desktop/src/main/regions.ts, desktop/src/shared/types.ts, desktop/tests/studio.test.ts, desktop/tests/creatures.test.ts, desktop/tests/blacksmith-repair-baseline.test.ts, and this plan.
Checks run and actual results: npm.cmd exec -- tsx --test tests/studio.test.ts tests/creatures.test.ts tests/blacksmith-repair-baseline.test.ts · PASS, 90/90; git diff --check · PASS.
Provider calls and usage, if any: none; test providers were mocked.
Remaining issue or concrete blocker: none for CRE-03.
Exact next action: begin CRE-04 after preserving this completed evidence.
Package command, completion time, exit result, and external receipt path: npm.cmd run package from desktop/; first attempt failed in TypeScript checking with errors at desktop/src/main/studio.ts:1465 and desktop/tests/studio.test.ts:244; corrected and retried successfully at 2026-10-24 11:21:15 -03:00, exit 0, receipt C:\Users\User\AppData\Local\Temp\codex-cre03-package-retry-dcdc398f-88a3-4d28-a8f7-edcc20753b96.log. Required post-checkpoint package receipt: C:\Users\User\AppData\Local\Temp\codex-cre03-package-final-dcdc398f-88a3-4d28-a8f7-edcc20753b96.log.
```

## CRE-04 — Preserve and expose selected control intent

**Status: DONE · Progress: 5/5 · Owner: Codex chat owner token `e2345a2c-563a-4835-a215-6ae80bbcdbc4` · Date: 2026-10-24**

Dependencies: CRE-01. Priority: P0.

- [x] Represent selected, submitted, and deferred control values separately. Before Generate, show which changes will run and why any remain pending. Preserve the distinction in frozen jobs and exports.
- [x] Replace the wall-only relationship rule with an explicit correction/control association. For this case, surface Interior-line emphasis as directly relevant; do not automatically equate a localized note with a sheet-wide slider change.
- [x] Let the user include a selected supporting control individually and retain the existing include-all choice. Keep unrelated texture, ornament, and accent trials pending unless included; never invent new slider values.
- [x] Persist the inclusion choice and deferred values across drafts, version selection, automatic continuation, branching, and restart. Never launch an extra style generation simply because deferred values exist.
- [x] Test the four historical changes, individual inclusion, include-all, explicitly deferred choices, and later application without repeated accumulation of a previous adjustment.

Acceptance: the pre-submit summary and frozen effective targets agree. Interior lines −5→−10 can accompany this correction without also requiring all other style changes. Deferred values remain accessible and are excluded from success grading until submitted.

Likely files: `desktop/src/main/studio.ts`, `desktop/src/main/control-outcomes.ts`, `desktop/src/renderer/App.tsx`, `desktop/src/renderer/CreatureControls.tsx`, draft/job types, and focused UI/integration tests.

Evidence: Added versioned `control_intent` snapshots with the full selected targets, user overrides, frozen submit/defer choices, correction associations, and submitted/deferred values. Refinement shows a pre-submit per-control summary and saves choices in drafts and initial drafts. Interior-line emphasis is directly associated with the torso/arm separation but stays pending until explicitly included; texture, ornament, and accent changes remain pending by default. The existing locally scoped wall-control association still runs when its matching wall correction is included. Automatic continuation carries the saved disposition instead of turning pending values into requests. Revision export sidecars include the selected, submitted, deferred, and association evidence. Offline checks passed: `npm.cmd exec -- tsc --noEmit` · PASS; `npm.cmd exec -- tsx --test tests/control-intent.test.ts tests/blacksmith-repair-baseline.test.ts tests/studio.test.ts tests/creatures.test.ts tests/corrections.test.ts` from `desktop/` · PASS, 107/107; `git diff --check` · PASS. The unpacked Windows package succeeded with exit code 0 and produced `build/win-unpacked`. Tests used isolated libraries and mocked providers; no provider calls or persistent library/profile changes were made. Remaining: none.

Checkpoint record:

```text
Date and owner: 2026-10-24 · Codex chat owner token e2345a2c-563a-4835-a215-6ae80bbcdbc4
Step ID: CRE-04
Status and completed checklist count: DONE · 5/5
Completed work and evidence: Versioned control intent; pre-submit per-control summary; explicit direct/suggested/unrelated correction associations; individual inclusion and include-all choices; persisted draft, version, automatic continuation, branch, and restart state; revision export sidecar evidence. The blacksmith fixture confirms only the explicitly included controls run and all four selected values remain recorded.
Files changed: desktop/src/shared/control-associations.ts, desktop/src/shared/types.ts, desktop/src/shared/wall-target.ts, desktop/src/main/studio.ts, desktop/src/main/library.ts, desktop/src/main/main.ts, desktop/src/renderer/App.tsx, desktop/src/renderer/style.css, desktop/tests/control-intent.test.ts, and this plan.
Checks run and actual results: npm.cmd exec -- tsc --noEmit · PASS; npm.cmd exec -- tsx --test tests/control-intent.test.ts tests/blacksmith-repair-baseline.test.ts tests/studio.test.ts tests/creatures.test.ts tests/corrections.test.ts · PASS, 107/107; git diff --check · PASS.
Provider calls and usage, if any: none; tests used mocked providers.
Remaining issue or concrete blocker: none for CRE-04.
Exact next action: begin CRE-05 after preserving this completed evidence.
Package command, completion time, exit result, and external receipt path: first required run `npm.cmd run package` from `desktop/` completed 2026-10-24 11:56:10 -03:00, exit 0; receipt `C:\Users\User\AppData\Local\Temp\codex-cre04-package-01-e2345a2c-563a-4835-a215-6ae80bbcdbc4.log`. The checkpoint update requires a final post-update package run; its receipt is `C:\Users\User\AppData\Local\Temp\codex-cre04-package-final-e2345a2c-563a-4835-a215-6ae80bbcdbc4.log`.
```

## CRE-05 — Add a targeted creature repair strategy

**Status: DONE · Progress: 5/5 · Owner: Codex chat owner token `7dabb7eb-8760-4d06-a730-ab516d69bc53` · Date: 2026-10-24**

Dependencies: CRE-02, CRE-03, CRE-04. Priority: P1.

- [x] Freeze a concise correction contract: target boundaries, applicable views, intended visible change, and preserved features. Retain the original comment. Permit changes to the targeted internal contour/tonal separation without freezing that defect through blanket preservation wording.
- [x] Reuse existing mask/provider infrastructure with creature-specific localization. Cover matching boundaries in every requested view; keep eyes, hair, straps, buckles, and unrelated silhouette areas outside the edit where feasible. Do not reuse wall-only prompts or assumptions.
- [x] Use one designated clean parent with current clean crops and bounds. Keep the master reference only in its style role. Version changed request behavior and preserve exact historical retry payloads.
- [x] Make targeted repair available for suitable localized corrections without an obligatory failed redraw. If mask coverage, alignment, or scope is uncertain, surface the unresolved location and an explicit next action rather than automatically spending on a broad redraw.
- [x] Verify mask/canvas alignment, multi-view coverage, transparent edges, cancellation, recovery, and changes outside the target. A provider mask is not a guarantee of unchanged exterior pixels; measure preservation and inspect seams.

Acceptance: a localized creature correction can produce a saved, replayable targeted request. The targeted boundary is allowed to change; unrelated identity and sheet alignment remain preservation criteria. A missing or invalid plan cannot silently become a whole-sheet redraw.

Likely files: `desktop/src/main/studio.ts`, `desktop/src/main/creature-prompts.ts`, `desktop/src/main/repaint.ts`, `desktop/src/main/provider.ts`, `desktop/src/shared/corrections.ts`, and mask/provider tests.

Evidence: Added versioned `CreatureRepairContractV1` and an opt-in targeted creature repair mode. The frozen contract retains the original comment and interpreted instruction, designated Parent revision/hash, target boundary, intended visible change, applicable N/E/S views (or an explicitly named subset), preservation criteria, and the exception that permits the requested internal boundary to change. One included correction is required, and the targeted mode cannot be combined with submitted sheet-wide sliders.

Creature localization uses a text-only request against the current clean Parent plus the original locator. It must return bounded regions for every frozen view, wholly inside the matching horizontal cell; broad, missing, cross-cell, or uncertain regions stop before an image request. It does not fall back to a whole-sheet redraw. The image request uses the cleared Parent canvas, clean Parent-scale crops from every located view, and style references only in their style roles. The old tinted locator is excluded from the image request. Mask, canvas, crop hashes and bounds are saved so an explicit retry after restart reuses the same plan and exact image payload. Targeted candidates stop after one image for review.

The app shows the mask regions, paired clean/result crops, pixel changes outside the mask, and changes in the mask-edge band. Offline verification used isolated libraries and mocked providers: uncertain coverage made zero image calls; cancellation left the request recoverable; a failed image retried after reopening without repeating localization; and an improved-but-unmet targeted result did not trigger another image. Tests also verified that transparent pixels outside the edit remain unchanged in the working canvas and checked the outside-mask measurement. No live provider call or edit to persistent artwork/profile data was made, so actual visual quality and seam judgment remain for CRE-08 validation.

Files changed for CRE-05: `desktop/src/shared/types.ts`, `desktop/src/shared/creature-repair.ts`, `desktop/src/main/repaint.ts`, `desktop/src/main/library.ts`, `desktop/src/main/main.ts`, `desktop/src/main/studio.ts`, `desktop/src/main/creature-prompts.ts`, `desktop/src/renderer/App.tsx`, `desktop/tests/creature-repair.test.ts`, `desktop/tests/repaint.test.ts`, and this plan. Checks: `npm.cmd exec -- tsc --noEmit` · PASS; `npm.cmd exec -- tsx --test tests/creature-repair.test.ts tests/repaint.test.ts tests/blacksmith-repair-baseline.test.ts tests/control-intent.test.ts tests/studio.test.ts tests/creatures.test.ts` from `desktop/` · PASS, 101/101; `git diff --check` · PASS. Provider calls and usage: none; test providers were mocked. Remaining for CRE-05: no implementation work. Live image quality and human seam/preservation review are deferred to CRE-08.

Acceptance: a saved, replayable targeted creature request permits the named internal boundary to change, checks the requested views, and preserves the listed identity/alignment criteria. Missing or invalid plans cannot become broad redraws.

Checkpoint record:

```text
Date and owner: 2026-10-24 · Codex chat owner token 7dabb7eb-8760-4d06-a730-ab516d69bc53
Step ID: CRE-05
Status and completed checklist count: DONE · 5/5
Completed work and evidence: Versioned blacksmith correction contract; N/E/S-aware creature localization and bounded mask plan; clean Parent crops and hash-checked canvas/mask; visible outside-mask and edge-band measurements; explicit no-fallback stops; restart-safe retries and review-only follow-up. See desktop/src/shared/creature-repair.ts, desktop/src/main/repaint.ts, desktop/src/main/studio.ts, and desktop/tests/creature-repair.test.ts.
Files changed: desktop/src/shared/types.ts, desktop/src/shared/creature-repair.ts, desktop/src/main/repaint.ts, desktop/src/main/library.ts, desktop/src/main/main.ts, desktop/src/main/studio.ts, desktop/src/main/creature-prompts.ts, desktop/src/renderer/App.tsx, desktop/tests/creature-repair.test.ts, desktop/tests/repaint.test.ts, and this plan.
Checks run and actual results: npm.cmd exec -- tsc --noEmit · PASS; npm.cmd exec -- tsx --test tests/creature-repair.test.ts tests/repaint.test.ts tests/blacksmith-repair-baseline.test.ts tests/control-intent.test.ts tests/studio.test.ts tests/creatures.test.ts · PASS, 101/101; git diff --check · PASS.
Provider calls and usage, if any: none; tests used mocked providers.
Remaining issue or concrete blocker: no remaining CRE-05 implementation. Live provider output and human seam/preservation judgment remain for CRE-08.
Exact next action: begin CRE-06 by aligning the submitted contract and applied controls with the review checklist.
Package command, completion time, exit result, and external receipt path: npm.cmd run package from desktop/; the final post-checkpoint receipt records completion time and exit result at C:\Users\User\AppData\Local\Temp\codex-cre05-package-final-7dabb7eb-8760-4d06-a730-ab516d69bc53.log.
```

## CRE-06 — Verify the correction and preservation efficiently

**Status: DONE · Progress: 5/5 · Owner: Codex chat owner token b2391b29-13a8-4b7a-91c8-6632df0f8d06 · Date: 2026-10-24**

Dependencies: CRE-02 through CRE-05. Priority: P1.

- [x] Build the review checklist from the submitted correction contract and applied controls. Check all relevant views; omit deferred controls from the claimed result.
- [x] Assess progress toward reduced boundary prominence separately from completion. Preserve already-correct regions and distinguish targeted improvement from unrelated texture or hair changes. Pixel-difference magnitude alone is not success.
- [x] Add concise preservation and active feature-target checks to the existing review flow. Record pre-existing noncompliance separately from new regressions; do not turn this repair into an automatic loop for every inherited defect. Never declare the whole creature compliant from a passed boundary correction alone.
- [x] Keep overview/detail evidence complementary and their judgments independent. Reuse existing execution policies; measure any proposed conditional or parallel policy before changing defaults. Successful saved assessments survive cancellation or import failure without duplicate calls.
- [x] Test complete checklist parsing, per-view failure, disagreements, absent detail evidence, inherited defects, new regressions, and recovery. Record latency and usage by phase without inventing missing prices.

Acceptance: the final verdict identifies exactly what improved, what remains unmet, and whether unrelated features regressed. Review work supplies useful evidence without adding a third routine checking call or grading unsubmitted style trials.

Likely files: `desktop/src/main/creature-prompts.ts`, `desktop/src/main/corrections.ts`, `desktop/src/main/studio.ts`, shared review types, and evaluation/integration tests.

Evidence: the frozen creature review contract now requires a complete per-view boundary result with completion separate from progress, exact preserved-feature checks against Parent, and exact active-target checks for submitted controls only. The parser enforces every requested view, rejects omitted/duplicate controls and unsupported close-up claims, and downgrades detail judgments without a paired crop to uncertain. Independent assessment results reconcile per view; preserved, inherited, regressed, and uncertain outcomes remain separate. Preservation issues stop automatic follow-ups for human review without generating repairs for inherited defects. The UI shows the scoped evidence and per-pass elapsed time and token usage, and states that this does not certify the whole creature. Existing dual/conditional/parallel call policies remain unchanged; no third check was added. The blacksmith recovery test simulated a provider retry followed by an import failure and restart: both assessments, usage, latency, and view evidence survived, with no repeated image or review calls.

Files changed: desktop/src/shared/types.ts, desktop/src/shared/corrections.ts, desktop/src/main/corrections.ts, desktop/src/main/creature-prompts.ts, desktop/src/main/studio.ts, desktop/src/renderer/App.tsx, desktop/tests/creature-review.test.ts, desktop/tests/creature-repair.test.ts, and this plan.

Checks: npm.cmd exec -- tsc --noEmit · PASS; npm.cmd exec -- tsx --test tests/creature-review.test.ts tests/creature-repair.test.ts tests/corrections.test.ts tests/blacksmith-repair-baseline.test.ts tests/studio.test.ts from desktop/ · PASS, 107/107; git diff --check · PASS. The unpacked Windows package succeeded with exit code 0 at 2026-10-24 13:03:08 -03:00 and produced build/win-unpacked; receipt: C:\Users\User\AppData\Local\Temp\codex-cre06-package-pre-final-20261024.log. Tests used temporary libraries and mocked providers; no live provider calls or persistent artwork/profile edits were made. No remaining CRE-06 implementation work. Exact next action: begin CRE-07.

Checkpoint record:

~~~text
Date and owner: 2026-10-24 · Codex chat owner token b2391b29-13a8-4b7a-91c8-6632df0f8d06
Step ID: CRE-06
Status and completed checklist count: DONE · 5/5
Completed work and evidence: Versioned per-view boundary/progress, preservation, and submitted-control checklist; independent overview/detail reconciliation; absent-detail uncertainty; human-review stop for inherited defects and regressions; per-pass latency and usage; recovery after an import failure without duplicate calls.
Files changed: desktop/src/shared/types.ts, desktop/src/shared/corrections.ts, desktop/src/main/corrections.ts, desktop/src/main/creature-prompts.ts, desktop/src/main/studio.ts, desktop/src/renderer/App.tsx, desktop/tests/creature-review.test.ts, desktop/tests/creature-repair.test.ts, and this plan.
Checks run and actual results: tsc --noEmit · PASS; focused CRE-06/correction/studio test command · PASS, 107/107; git diff --check · PASS.
Provider calls and usage, if any: none; all test providers were mocked.
Remaining issue or concrete blocker: none for CRE-06.
Exact next action: begin CRE-07.
Package command, completion time, exit result, and external receipt path: npm.cmd run package from desktop/ completed 2026-10-24 13:03:08 -03:00, exit 0; receipt C:\Users\User\AppData\Local\Temp\codex-cre06-package-pre-final-20261024.log. A final package run follows this checkpoint edit.
~~~

## CRE-07 — Show actionable progress and actual effort

**Status: DONE · Progress: 4/4 · Owner: Codex chat owner token `7b85eab7-781f-4e2d-8b3c-af4a9988afba` · Date: 2026-10-24**

Dependencies: CRE-02 through CRE-06. Priority: P1.

- [x] Show each version's requested change, submitted controls, observed progress, completion verdict, and manual/automatic origin together. Keep selected draft values visibly distinct from the effective values used for that image.
- [x] Explain why the chain stopped: no improvement, regression, uncertainty, failure, cancellation, or limit. Offer a relevant next action such as editing the correction, reviewing locations, or applying a pending control; do not suggest an unchanged retry as the default repair.
- [x] Show image-request count, review-call count, generation/review/total durations, and available usage. Label missing cost data as unavailable and avoid combining incompatible model-token categories into a price estimate.
- [x] Verify version switching, restart, pending controls, and old job displays. Use actual historical records and synthetic new-policy results without altering the original artwork's status.

Acceptance: a user can tell which settings actually ran, whether the requested correction improved, and why another image will or will not be generated. No progress indicator equates a new version number with a successful repair.

Likely files: `desktop/src/renderer/App.tsx`, `desktop/src/renderer/CreatureStudio.tsx`, review/usage presentation helpers, and focused UI checks.

Evidence: the selected version now shows its saved request and interpreted instruction, manual or automatic origin, review verdict, recorded progress, and the controls selected versus the values actually used. Deferred choices remain labeled and link back to the refinement controls. Stop reasons include no improvement, regression, uncertainty or review, check and generation failures, cancellation, and the image cap; the summary gives a relevant follow-up and avoids recommending an unchanged retry after confirmed no progress. The effort summary counts image attempts and distinct review calls, adds measured call durations, separates generation response, image-tool, and review-response token usage, and displays unavailable cost or timing as unavailable. It does not infer progress from the version number. The frozen blacksmith V2 fixture reports its saved one image request, two review calls, token scopes, no recorded progress or durations, and unavailable cost without modifying the library. The UI smoke case covers selected/effective deferred controls, switching versions, old jobs, and restart; reopened V3 summary made zero provider requests. All UI providers were mocked and data was isolated; no live calls, artwork changes, or profile edits were made. Next action: begin CRE-08; live visual judgment remains there.

Checkpoint record:

```text
Date and owner: 2026-10-24 · Codex chat owner token 7b85eab7-781f-4e2d-8b3c-af4a9988afba
Step ID: CRE-07
Status and completed checklist count: DONE · 4/4
Completed work and evidence: Selected-version correction summary reports request, origin, progress, verdict, selected versus effective controls, stop reason, next action, call timings, and scoped usage. Deferred controls link to the refinement panel. Frozen blacksmith V2 evidence reports 1 image request, 2 review calls, 7,673 generation-response tokens, 3,105 image-tool tokens, 10,189 review-response tokens, no saved progress or durations, and unavailable cost. UI smoke verifies new mocked progress, deferrals, version switching, legacy display, restart persistence, and no request on reopening.
Files changed: desktop/src/renderer/CorrectionProgressSummary.tsx, desktop/src/shared/correction-effort.ts, desktop/src/renderer/App.tsx, desktop/src/renderer/style.css, desktop/tests/correction-effort.test.ts, desktop/tools/smoke.mjs, and this plan.
Checks run and actual results: npm.cmd exec -- tsc --noEmit · PASS; npm.cmd exec -- tsx --test tests/correction-effort.test.ts · PASS, 4/4; npm.cmd run test:ui · PASS; git diff --check · PASS.
Provider calls and usage, if any: none.
Remaining issue or concrete blocker: none for CRE-07. Live visual validation and human assessment remain in CRE-08.
Exact next action: begin CRE-08 offline integration and rollout-evidence preparation.
Package command, completion time, exit result, and external receipt path: final post-checkpoint `npm.cmd run package` from desktop/ will be recorded externally at `C:\Users\User\AppData\Local\Temp\codex-cre07-package-final-7b85eab7-781f-4e2d-8b3c-af4a9988afba.log`.
```

## CRE-08 — Validate, package, and record rollout evidence

**Status: READY FOR VALIDATION · Progress: 5/6 · Owner: Codex chat owner token `35f74331-3e00-4248-9ff6-21ac83146d6e` · Date: 2026-10-24**

Dependencies: CRE-01 through CRE-07. Priority: P1.

- [x] Pass focused offline tests and relevant integration/UI checks using isolated data and simulated providers. Cover the blacksmith case, another localized creature correction, a deliberate sheet-wide style change, and existing wall behavior affected by shared code.
- [x] Prepare a reproducible live comparison specification using a fixed copied parent, one correction, declared control values, and explicit image/text-call caps. Change one strategy variable at a time where feasible. Record the authorized budget before any future paid run; this documentation task makes no such calls.
- [x] Execute the authorized frozen live run, record actual calls, timings, N/E/S outcomes, and unrelated drift, then present the Parent/result comparison in the in-app Reviews workflow. One candidate is preliminary evidence, not a general success-rate claim.
- [ ] Record the separate human A/B verdict in Reviews, including seam improvement, identity, alignment, garment construction, and unrelated drift. Keep the candidate unaccepted until the user decides whether to keep it.
- [x] Run `npm.cmd run package` from `desktop/` after the final workspace edit for every implementation slice, including documentation updates. Wait for successful output in `build/win-unpacked/`; verify `Start Studio.cmd` still launches without building. Preserve `data/library/` and `data/profile/` throughout.
- [x] Record the final delivered scope, test outputs, package result, visual-validation result, remaining limitations, and rollback method. Roll back code/policy defaults without deleting artwork, rewriting frozen requests, or removing historical versions.

Acceptance: offline behavior and packaging pass; live visual claims are supported by recorded evidence and separate human judgment. The live model checks currently report the correction unmet and uncertain, with measurable exterior drift. The separate human verdict remains outstanding, so retain READY FOR VALIDATION. Normal launch remains unpacked-only and does not compile.

### Prepared and executed live comparison specification

- **Frozen Parent:** copy revision V5 `a8eea6e76e504ed38ca80de651e4fae6` from `data/library/scenes/8cae4532754c489a891b51dda9e87f4c/versions/a8eea6e76e504ed38ca80de651e4fae6/image.png`; 768×512, SHA-256 `5079c8181c859b8c1060f1b0e5cd0e362a37870d5ed3ae7d972a50bf6fb473b6`. Run against a temporary library copy and leave `data/library/` and `data/profile/` untouched.
- **Single request:** use annotation `9ecf191a089848dfa751ea8acb360ea0`; retain the original comment “make it less evident the separation between the torso and arm region” and the frozen interpreted instruction recorded above. Evaluate north/back, east/profile, and south/front.
- **Controls:** begin from V5 effective values `texture 15`, `ornament 25`, `interior_lines -5`, and `accent_colors 5`. Keep the historically selected changes (`texture 5`, `ornament 20`, `interior_lines -10`, `accent_colors 10`) deferred and submit no style-wide control in this run. A later control trial must use a separate Parent copy and vary only that control.
- **Strategy and caps:** enable the targeted masked creature repair; allow at most 1 localization text request, 1 image request, and 2 independent review text requests (overview and detail), for a maximum of 3 text calls and 1 image call. Automatic image follow-ups and generation retries are capped at 0. Uncertain localization stops before an image request; a failed image stops for review.
- **Evidence:** save call counts, phase timings, available usage, localization regions, mask/crop hashes and bounds, N/E/S progress, preservation checks, and outside-mask/edge-band measurements. The detail check must receive the paired Parent/result crops at the declared 768×512 comparison scale. Route the candidate to Reviews for a separate human seam, identity, alignment, garment, and unrelated-drift judgment. One candidate is preliminary evidence only.
- **Budget authorization:** on 2026-10-24, the user authorized up to 150,000 reported usage tokens or US$1.00, whichever limit is reached first. The run used no retries or follow-up generations and stayed within the prepared call caps.

**Live call and usage record (2026-10-24, America/Sao_Paulo):**

- Isolated run root: `C:\Users\User\AppData\Local\Temp\codex-cre08-live-20261024-fe3b9c6b`. The temporary profile used a copy of the encrypted key and its local encryption context. No live call or generated file was written to the repository's `data/` folders.
- Frozen source: V5 `a8eea6e76e504ed38ca80de651e4fae6`; copied Parent SHA-256 remained `5079c8181c859b8c1060f1b0e5cd0e362a37870d5ed3ae7d972a50bf6fb473b6`, 768×512. The copied annotation preserved the original comment and interpreted instruction. Its temporary IDs are recorded in `seed-receipt.json` in the isolated run root.
- Run job: `f0dda03ec5dd4ef79e85921fc82815b3`; localization plan: `13d92a4dfa2f4b37877623bd4f8596e1`; result revision V2: `061b7240df0440878b8100b5c4c0a656`; result SHA-256 at saved 768×512 size: `390b06d1376faca1729a2e285cd68573d9f2ae89706f6426e08087b290c08965`.
- Calls: 1 localization request, 1 generation request with one image-generation tool call, and 2 sequential review requests. No retries. The four provider response IDs are localization `resp_0bc21f8699056286016adceda0dc9087d2ab8ed814b295c873`, generation `resp_0e7eebce3828e10d016adcedb6a46487d2867dbc94c71d1322`, overview `resp_0c4361791e744d13016adcedd7a4d887d297ed54da9d243887`, and detail `resp_00055704afa34129016adcee012d0487d294a905d20d1689fa`.
- Usage: localization 1,898 input / 1,794 output (3,692 total); generation response 8,171 input / 931 output (9,102 total) plus image-tool usage 2,228 input / 343 output (2,571 total); overview 4,461 input / 3,514 output (7,975 total); detail 5,944 input / 3,431 output (9,375 total). Combined: 30,144 text tokens plus 2,571 image-tool tokens, 32,715 reported usage tokens. The app had no provider-reported dollar estimate. A usage-based estimate is about **US$0.0332**, using standard GPT-6 Luna input/output and cache rates and GPT Image 2.5 text/image token rates; actual billing may vary slightly. See [OpenAI API pricing](https://developers.openai.com/api/docs/pricing) and the [image-generation cost guidance](https://developers.openai.com/api/docs/guides/image-generation).
- Timing from the app: 54 seconds for generation, 1 minute 18 seconds for both review calls, 2 minutes 12 seconds total call time. The locator response was saved at 14:39:27, image at 14:40:00, overview at 14:40:42, and detail at 14:41:19 (-03:00). The candidate imported at 14:41:20 (-03:00).
- Effective values stayed at V5: `texture 15`, `ornament 25`, `interior_lines -5`, `accent_colors 5`; the selected moves to `5`, `20`, `-10`, and `10` stayed deferred. No style-wide slider was submitted.
- Localization returned five narrow regions: NORTH `(82,289,12×40)` and `(193,289,12×40)`; EAST `(390,290,11×41)`; SOUTH `(696,270,12×60)` and `(559,287,12×43)`. The mask SHA-256 is `78cfb23210fb8bc8c3a43f98fd2e24dbd216aa5b4ca016ee12d9d40a8515bb34`; canvas SHA-256 is `6ce79e988f7a0237691b51a5d43ef88e7ad55c0d72920c13374a8a54877d2172`.
- Paired Parent/result detail crops were available for all three views at the specified 768×512 comparison scale. The result was resized from 1536×1024 by 0.5 on each axis. The measured preservation comparison reports 2,647 target pixels, 21,077 changed exterior pixels of 390,569 (5.40%), and 156 changed boundary-band pixels of 1,112 (14.03%).
- Per-view review outcome: NORTH, EAST, and SOUTH all remain **unmet**. In each view the overview check called progress **regressed** (darker/thicker seam emphasis) while the detail check called it **unchanged**; the reconciled outcome is **uncertain**, so the app stopped for human review. Both checks said outer silhouette and garment construction remained materially consistent. Both also reported broad rendering/background changes outside the requested regions, including a black-to-brown vignette. The pixel measurement above independently records the exterior drift.
- Human review is prepared in the isolated app's Reviews workspace: set `f08104f62aef432fbebd0a3490c516da`, case `a8a1e03a60394cd78cb4e89f303fdfbc-061b7240df0440878b8100b5c4c0a656`, V1 Parent against V2 result. It is **not answered**. The app is left open on that comparison in the isolated profile; recording the user's answer makes no API request.

**Offline evidence (2026-10-24):** focused unit/integration run from `desktop/` passed 135/135 tests across `blacksmith-repair-baseline`, `control-intent`, `correction-effort`, `corrections`, `creature-repair`, `creature-review`, `creatures`, `repaint`, `studio`, and `walls`. This includes the frozen blacksmith V1–V5 regression, a simulated lich south/front localized repair, a control-only sheet-wide texture request, and wall prompt/retry behavior. `npm.cmd run test:ui` passed with mocked providers, including correction progress, stop/review flows, and wall UI scenarios. `npm.cmd run test:walls` passed selection, generation/refinement, transparency, connection, export, and persistence checks with no live API calls. `git diff --check` passed. An additional `npm.cmd run test:creatures` attempt stops in its unchanged smoke script at line 81: it expects a coarse-strength shortcut for Silhouette simplicity, while the current creature UI has no `.weight-strength-shortcuts`; it stops before any repair validation. No provider calls or edits to persistent artwork/profile data were made.

**Rollout evidence:** the earlier `npm.cmd run package` from `desktop/` passed at 2026-10-24 14:19:17 -03:00, exit 0; receipt `C:\Users\User\AppData\Local\Temp\codex-cre08-package-post-launch-restore-20261024.log`. `Start Studio.cmd` launched the unpacked executable without running a build. The launcher check's one-byte newline change to tracked `data/profile/settings.json` was restored, and the original library, profile settings, and V5 image matched their baselines. The required post-documentation `npm.cmd run package` is recorded outside the repository at `C:\Users\User\AppData\Local\Temp\codex-cre08-package-final-20261024.log`; that receipt records its exact completion time and exit result.

**Visual result and limitation:** the one live candidate did not satisfy the correction in either review pass; overview and detail disagreed on progress, and the measurement found 5.40% exterior change. Keep V2 as an unaccepted candidate in the isolated library. Human seam, identity, alignment, garment, and drift judgment is pending in its unanswered Reviews comparison. The dedicated `npm.cmd run test:creatures` smoke still stops before repair flows because its unchanged shortcut assertion expects a `.weight-strength-shortcuts` element for Silhouette simplicity, which the current UI does not render.

**Rollback:** the targeted repair remains opt-in and no artwork or policy default was changed in CRE-08. If later visual evidence rejects the implementation, preserve a worktree patch/snapshot, restore the application source to the prior release baseline (current repository base `0c230f342fdf271548ab2e7554d1331723cfce43`), and rebuild the unpacked app. Leave `data/library/` and `data/profile/` intact; do not rewrite frozen requests or remove historical versions.

Checkpoint record:

```text
Date and owner: 2026-10-24 · Codex chat owner token 35f74331-3e00-4248-9ff6-21ac83146d6e
Step ID: CRE-08
Status and completed checklist count: READY FOR VALIDATION · 5/6
Completed work and evidence: Focused offline suite passed 135/135; UI and wall smoke checks passed; a simulated lich south/front repair covers a second localized creature; control-only style and wall behaviors passed. The capped live check completed on an exact V5 image copy. It used one localization request, one image request, and two independent checks, and recorded the per-view outcomes, paired crops, mask, and measured exterior drift. An unanswered Parent/result comparison is open in the isolated Reviews workspace.
Files changed in this slice: `desktop/docs/creature-blacksmith-refinement-repair-plan-2026-10-24.md`. The earlier CRE-08 test changes and CRE-01 through CRE-07 work were preserved.
Checks run and actual results: focused `tsx --test` suite · PASS, 135/135; `npm.cmd run test:ui` · PASS; `npm.cmd run test:walls` · PASS; `git diff --check` · PASS. `npm.cmd run test:creatures` · stopped at the stale shortcut assertion described above. Live overview/detail checks · unmet, with regressed/unchanged disagreement in N/E/S; see the measurements above.
Provider calls and usage, if any: 1 localization, 1 generation request with image tool, and 2 review calls; 32,715 reported text/image usage tokens; estimated US$0.0332; no retries. Full usage and response IDs are recorded above.
Remaining issue or concrete blocker: the separate human A/B judgment has not been entered. The temporary Reviews case remains unanswered; the V2 candidate is unaccepted. No additional provider request is included in the current authorization.
Exact next action: enter the human verdict in the open isolated Reviews case, then update this plan and rebuild. Seek a new budget/call authorization before any additional paid request.
Package command, completion time, exit result, and external receipt path: the required post-documentation `npm.cmd run package` from `desktop/` is recorded in `C:\Users\User\AppData\Local\Temp\codex-cre08-package-final-20261024.log`; the receipt records the exact completion time and exit result.
```

Checkpoint record:

```text
Date and owner: 2026-10-24 · Codex chat owner token 35f74331-3e00-4248-9ff6-21ac83146d6e
Step ID: CRE-08
Status and completed checklist count: IN PROGRESS · 2/5
Completed work and evidence: Offline validation passed 135/135 focused tests; UI smoke and wall smoke passed. A separate lich south/front localized-repair integration test covers a second creature. The control-only studio test covers a sheet-wide style request. Reproducible live specification is recorded above; no live calls were made.
Files changed in this slice: desktop/tests/creature-repair.test.ts, desktop/tests/walls.test.ts, desktop/tools/smoke.mjs, and this plan. Existing CRE-01 through CRE-07 edits were preserved.
Checks run and actual results: focused `tsx --test` command · PASS, 135/135; `npm.cmd run test:ui` · PASS; `npm.cmd run test:walls` · PASS; `git diff --check` · PASS. `npm.cmd run test:creatures` · stopped at the pre-existing stale shortcut assertion described above.
Provider calls and usage, if any: none.
Remaining issue or concrete blocker: package and Start Studio launch check remain; live calls require an approved budget and later human visual review.
Exact next action: run `npm.cmd run package` from `desktop/`, confirm `build/win-unpacked/`, then verify `Start Studio.cmd` launches the unpacked executable without starting a build.
Package command, completion time, exit result, and external receipt path: pending; save the final receipt outside the workspace.
```

## Evidence locations

Repository root: `C:/Users/User/Documents/GPT_SimColony2D_Artist`.

Scene ID: `8cae4532754c489a891b51dda9e87f4c`.

Annotation ID: `9ecf191a089848dfa751ea8acb360ea0`.

| Version | Revision ID | Job ID |
| --- | --- | --- |
| V1 | `d19ccdf2b1814e3fae93d118fbb607b8` | `b73e4f114ae04c1584da4ad39a68d587` |
| V2 | `378bfd6b14c1442a957529adab2d8bc6` | `d22e3c379bed4decb03d8ef443030854` |
| V3 | `798e57558c8a4c198f4bd800411322a9` | `14daab5c0db540c6a422faa57c61a5a5` |
| V4 | `7514650f94cc4f22888141a2fcadf88a` | `7fe0471584aa44729cb46aa9bf01aeb4` |
| V5 | `a8eea6e76e504ed38ca80de651e4fae6` | `9ec08bb9b30f4e70aa4e287abad1ef0e` |

Local source records are under `data/library/library.json`, `data/library/jobs/<job-id>/`, `data/library/scenes/<scene-id>/versions/<revision-id>/`, and `data/library/annotations/<annotation-id>/`. They are ignored runtime evidence, not portable public fixtures.

Relevant source anchors at the time of evaluation:

- `desktop/src/shared/corrections.ts`: strategy selection and `correctionsStalled`.
- `desktop/src/main/studio.ts`: control deferral in `prepare`, automatic continuation, checking before import, and equal-dimension crop gating.
- `desktop/src/main/library.ts`: creature resizing during `importResult`.
- `desktop/src/main/creature-prompts.ts`: correction interpretation, preservation wording, generation, and visual-review instructions.
- `desktop/src/renderer/App.tsx`: style-inclusion state and per-version result presentation.

## Checkpoint record for future updates

Copy this record under the affected step when work begins. Keep the dashboard synchronized.

```text
Date and owner:
Step ID:
Status and completed checklist count:
Completed work and evidence:
Files changed:
Checks run and actual results:
Provider calls and usage, if any:
Remaining issue or concrete blocker:
Exact next action:
Package command, completion time, exit result, and external receipt path:
```

Write progress before the final package run. Store package logs/receipts outside the repository so recording its result does not introduce another workspace edit after packaging. If packaging fails, report the failure and keep the step unfinished; if the document is then changed, rerun packaging after that change.

Initial checkpoint, 2026-10-24: diagnostic evaluation complete; this plan drafted; implementation 0/8 steps complete; no new provider calls. The next implementation action was CRE-01. Packaging of that documentation-only delivery is recorded separately by the delivering chat and its external receipt.
