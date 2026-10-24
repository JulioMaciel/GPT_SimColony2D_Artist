# Cathedral Close 30: diagnostic evaluation and implementation plan

Date: 2026-10-22

Status: proposed implementation; no application changes made by this document.

## Purpose and scope

Make highlighted corrections retain their meaning, receive focused image edits, and produce useful verification without unnecessary cost or delay. Use the Cathedral V1/V2 pair as a regression case, while keeping the solution applicable to other scenes.

This plan evaluates [V2 Post-mortem — Desecrated Cathedral Close · 30](../../V2%20Post-mortem%20%E2%80%94%20Desecrated%20Cathedral%20Close%20%C2%B7%2030.md). Its recommendations are proposals to evaluate, not instructions authorizing implementation, paid generations, or changes to existing artwork. This task produces the plan only and does not select or execute the existing work-order queue.

The evaluation uses the report, saved local request/response records, clean parent/result PNGs, the Region 02 locator, and the current source. Existing uncommitted application changes were present before this review and must be preserved.

## Evaluation of the diagnosis

The report gives a credible and useful explanation of why this refinement disappointed: many simultaneous requests, a potentially altered interpretation of Region 02, competing wall-view requirements, repeated scene references, and expensive verification. The available evidence supports prioritizing those problems. It does not isolate the contribution of each cause, so causal explanations remain hypotheses unless demonstrated separately.

| Report finding | Evidence checked and confidence | Planning implication |
| --- | --- | --- |
| Three notes competed with 18 slider requests. | Confirmed in the frozen V2 request. The checklist contains 21 requested outcomes. | Separate correction work from unrelated style changes; keep deferred requests visible. |
| Region 02 was interpreted as the chapel's left/right walls. | The saved interpretation uses that wording. The locator spans the chapel wall on its left and garden enclosure on its right, which supports the report's reading. The intended comparison still requires the user's confirmation. | Preserve source and reference identities explicitly instead of resolving relative language silently. |
| Window removal succeeded; the other two notes failed. | Both saved assessments mark window removal satisfied and wall-face exposure unmet. Region 02 has a disputed verdict, reconciled as uncertain. Visual inspection supports substantial window removal, but does not settle the user's wall-matching criterion. | Treat Region 02 as unresolved and retain the report's concern; do not declare it successful from one check. |
| Most time went to checking. | Saved times align with approximately 48 seconds from image start to saved response, then 73 and roughly 95 seconds for the two checks. Their output counts are 4,810 and 6,710 tokens, including 4,327 reasoning tokens combined. | Reduce checklist scope before changing execution policy. Distinguish provider duration from complete application latency. |
| The two checks disagreed on nine items. | Confirmed in the saved review: Region 02 and eight control requests. | Preserve disagreement as uncertainty and improve the next action presented to the user. |
| No automatic repair followed `needs_changes`. | Confirmed. The saved stop reason is `review_required`; current logic stops when assessments disagree or remaining defects lack the required evidence. This explains the stop without disproving the report's criticism that checking did not deliver a useful correction. | Improve the review-to-repair workflow; do not introduce unconditional repairs. |
| Nine images included four full-scene versions. | Confirmed reference roles: parent, wall target, master style, three tinted locators, and three clean crops. Image-tool input image tokens rose from 896 in V1 to 9,203 in V2. Other request differences also exist. | Test fewer locator images while retaining clean whole-scene evidence. Do not attribute all token growth or edit failure to duplication alone. |
| Saturation increased by about 23% and brightness by about 15%. | Recalculation using mean PIL HSV channels gives +23.46% saturation and +14.63% value. This corroborates those measurements under that definition. Attribution specifically to sliders is plausible, not isolated experimentally. | Measure geometry and color changes separately in the regression comparison. |
| More than 98% of pixels changed by less than 40/255. | Reproduced as 98.40% using mean absolute RGB-channel difference per pixel; using maximum channel difference gives 97.47%. The report does not specify its metric. Neither metric alone measures correction success. | Define the calculation and report local structural outcomes alongside it. |
| The left perimeter wall was pixel-identical. | Exact equality was not reproduced for a sampled wall strip. The report's precise comparison area/method is unavailable, so this review cannot settle that statement. Similar geometry and literal pixel equality must be measured separately. | Preserve this as an unverified observation, not grounds to dismiss the diagnosis. |
| Both opposing wall faces conflict with the camera. | Current prompts combine a mostly top-down orthographic map, one consistent sprite perspective, and opposing exposed faces for both cardinal axes. This is a real ambiguity. Ordinary opaque walls under a single oblique projection differ from an intentionally stylized split-face sprite. | Agree on the visual convention before requiring generation and checks to enforce it. Do not assume the intended art direction is invalid. |

Several building blocks already exist. [studio.ts](../src/main/studio.ts) and [provider.ts](../src/main/provider.ts) support masked repainting; the current automatic wall path reaches it after stalled reconstruction rather than on the first correction. A `clean-crop-bounds/v1` experiment exists, but requires one correction from the current parent in ordinary edit mode. A conditional checking experiment also exists; dual checks remain the default. Build on these paths rather than duplicating them.

Two recommendations need careful interpretation:

- A one-unit adjustment is not automatically negligible. Controls use absolute, unbounded units, and zero-to-one may activate an inherited option. Preserve explicit user choices; defer them transparently rather than silently dropping them.
- Scene relevance needs a control-specific definition. Water controls can be irrelevant when no water exists, while natural-boundary controls also affect non-water features. Unknown relevance must remain visible instead of being treated as absent.

## Intended refinement flow

1. Choose the corrections to apply and inspect their interpreted meaning.
2. Confirm ambiguous target/reference relationships or conflicting wall-view requirements.
3. See the small set of supporting control changes and the style changes deferred for later.
4. Generate from one designated parent with validated clean detail evidence, using a targeted repaint when appropriate.
5. Check exactly the submitted outcomes and show the next useful action.
6. Start a separate style refinement only when the user submits it. Do not spend on a second generation merely because controls were deferred.

## Step 1 — Establish a reproducible Cathedral regression case

Priority: P0. Dependency: none.

1. Capture a read-only inventory of the saved parent, V2, three comments, interpreted instructions, controls, reference roles, review results, usage, and timestamps. Record source hashes and measurement definitions.
2. Use a copied library or focused fixtures for tests. Do not modify or accept the original scene, run historical retries, or copy the entire private library into version control.
3. Record observable outcomes separately: window removal, chapel/garden wall consistency, exposed wall faces, color shift, and preservation of doors, tombs, paths, and unrelated vegetation.
4. Keep report statements with incomplete evidence marked as unverified or plausible. Record any later human clarification beside the original wording.

Relevant files: [studio.test.ts](../tests/studio.test.ts), [corrections.test.ts](../tests/corrections.test.ts), and the existing benchmark/report tools.

Acceptance: an offline baseline identifies the exact request and reproduces its 3 + 18 checklist, nine references, nine disagreements, and `review_required` stop. Visual outcomes are not converted into invented human ratings.

## Step 2 — Add an editable correction contract before submission

Priority: P0. Dependency: Step 1.

1. Extend each interpreted correction with explicit target identity, reference identity when comparing objects, location evidence, matching-instance scope, requested visible change, and preservation exceptions. Keep the original comment and clarifications alongside it.
2. In the existing Highlights/refinement UI, show the original wording and an editable interpretation together. For Region 02, present the proposed chapel-wall-to-garden-wall comparison for confirmation; do not pre-record that interpretation as the user's decision.
3. Require clarification only when identity, scope, or competing requirements remain unresolved. Let the final Generate action submit the reviewed contract, avoiding an extra confirmation for every clear note.
4. Record a revision/hash of the accepted contract. Editing comments, comparison roles, scope, or the parent invalidates the prior review state. Older unreviewed notes remain viewable and retain their original text.
5. Freeze the accepted contract in new jobs and include it in both generation and check prompts. A provider-returned `revised_prompt` is normally available after generation; the pre-generation review must show the app's intended instruction, not claim to preview the provider's exact future rewrite.

Relevant files: [types.ts](../src/shared/types.ts), [App.tsx](../src/renderer/App.tsx), [studio.ts](../src/main/studio.ts), [prompts.ts](../src/main/prompts.ts), and the existing main/preload command boundary as needed.

Acceptance: the user can correct the Region 02 identities before generation; ambiguous comparisons cannot silently become a different task. Preview/edit creates no image request. Frozen retries retain their submitted interpretation.

## Step 3 — Separate correction edits from style edits

Priority: P0. Dependency: Step 2.

1. Add a versioned refinement plan with correction, style, and explicitly selected combined modes. Default to a correction-focused proposal when highlighted corrections are included; show the resulting scope before submission.
2. Partition requested controls into applied, deferred, and currently inapplicable, with a short reason for each. Keep original baselines and unresolved outcomes. Do not change global defaults or discard a selected value.
3. Use conservative applicability rules based on available scene evidence. Do not add a paid classifier solely to remove water instructions. Let users override an uncertain classification.
4. Include only accepted supporting controls in correction generation. Handle wall height and face exposure together when they materially affect the correction; expose a conflict instead of arbitrarily choosing one.
5. Pass the same applied-control set to prompt composition, carried-control instructions, strategy selection, and the verification checklist. Filtering `control_requests` alone is insufficient because `compose()` also derives instructions from targets.
6. Persist requested targets separately from controls applied in this job. Preserve deferred values and their original baselines across restart and branching, without claiming they were implemented or rebasing them onto a result that never requested them.
7. Offer a subsequent style edit from the selected correction result. Opening that proposal creates no paid request; generating it requires submission.

Relevant files: [control-outcomes.ts](../src/main/control-outcomes.ts), [direction-parameters.ts](../src/main/direction-parameters.ts), [prompts.ts](../src/main/prompts.ts), [studio.ts](../src/main/studio.ts), [types.ts](../src/shared/types.ts), and [App.tsx](../src/renderer/App.tsx).

Acceptance: the Cathedral correction payload contains its chosen notes and supporting wall controls, while saturation, warmth, and other deferred style directions are absent from both generation and grading. One-unit changes survive deferral. No new water is introduced merely to satisfy a water control.

## Step 4 — Resolve the wall projection contract

Priority: P0. Dependency: Step 2; required before revised wall generation or validation.

1. Prepare small comparison examples of a consistent single-camera wall treatment and the existing opposing-face sprite convention. Review the intended appearance at gameplay size and at corners and door openings.
2. Record the chosen convention as an explicit, versioned scene/wall target. Decide how it interacts with the protected camera policy rather than weakening that policy implicitly.
3. Align generation instructions, construction reference, control descriptions, localization prompts, and checker feature names with that one convention. If both conventions remain supported, select exactly one per request.
4. Define measurable wall criteria: visible planes by orientation, apparent height in world-cell terms, cap width, material/block scale, corners, occlusion, and clear door gaps. A dark outline alone must not satisfy a requested masonry plane.
5. Handle existing opposing-face jobs as historical contracts. A new convention is a new refinement, not a silent change to an old retry. Keep scene and tile workflows explicit about their conventions.

Relevant files: [wall-target.ts](../src/shared/wall-target.ts), [prompts.ts](../src/main/prompts.ts), [walls.ts](../src/main/walls.ts), [repaint.ts](../src/main/repaint.ts), [geometry-controls.md](geometry-controls.md), the construction reference assets, and their focused tests.

Acceptance: no new request asks for a wall construction that contradicts its selected projection convention. Generation and both checks use the same target; the intended convention is confirmed before rollout.

## Step 5 — Generalize clean crops and bounds to multiple corrections

Priority: P1. Dependencies: Steps 2–4.

1. Extend the existing opt-in crop/bounds treatment from one current correction to multiple corrections. Validate each crop independently against the designated parent's hash, dimensions, bounds, and reproduced crop bytes.
2. For ordinary edits, retain one clean parent, the required master/approved construction targets, and clean detail crops with correction IDs and normalized bounds. Omit a tinted full-scene locator only where validated localization replaces it.
3. Keep archived locators for provenance. If a crop is invalid, record the fallback reason and retain the established fallback for that correction. An invalid crop must not remove the full parent or silently remove another correction's evidence.
4. Treat inherited positions as approximate when geometry moved. Resolve the current subject, request clarification, or use the documented fallback rather than claiming old coordinates are registered matches.
5. Preserve image-wide matching scope when the note requests it. Crops locate examples; they do not restrict a scene-wide correction to one rectangle.
6. Freeze the ordered references, captions, hashes, bounds, and treatment policy. Include those identities in new payload versions while preserving legacy retries unchanged.

Relevant files: [studio.ts](../src/main/studio.ts), [regions.ts](../src/main/regions.ts), [types.ts](../src/shared/types.ts), and [studio.test.ts](../tests/studio.test.ts).

Acceptance: a fully valid Cathedral edit sends six images instead of nine: parent, wall target, master style, and three clean crops. This count is a payload target, not a guaranteed token or quality saving. Mixed valid/invalid and inherited cases retain correct provenance and scope.

## Step 6 — Make targeted wall repaint available earlier

Priority: P1. Dependencies: Steps 2–5.

1. Reuse the existing localization, alpha-mask, working-canvas, and `input_image_mask` path. Add an explicit targeted wall-edit choice when the accepted correction can be localized, rather than requiring a failed redraw first.
2. Show the planned wall strips and proposed footprint before the image edit. Permit adjustment or rejection of an uncertain plan; do not present model localization as certain geometry.
3. Cover every requested matching wall run, including corners and ends, while excluding protected door gaps and unrelated objects. If the selected convention needs extra projected space, resolve the footprint conflict instead of clipping the requested face inside an impossible strip.
4. Preserve the clean parent for history and comparison. Keep mask/canvas hashes, cancellation, crash recovery, and explicit retry behavior. Explain any extra text localization request before submission.
5. Do not promise exact preservation outside the mask solely because a mask was sent. Validate output dimensions and outside-region changes. If strict preservation is required, design local compositing of accepted edited regions and inspect seams, shadows, and occlusion separately.
6. Keep deterministic scene-wall composition from tile sprites as a later, separate deliverable. It needs wall layout/material mapping and occlusion rules; the existing tiled-wall workflow does not already provide a scene compositor. Offer that existing workflow as an explicit alternative when useful.

Relevant files: [repaint.ts](../src/main/repaint.ts), [studio.ts](../src/main/studio.ts), [provider.ts](../src/main/provider.ts), [App.tsx](../src/renderer/App.tsx), and [repaint.test.ts](../tests/repaint.test.ts).

Acceptance: a localized correction can reach a saved, replayable masked edit without an obligatory failed image first. Uncertain or excessive mask coverage stops for adjustment. Doors and unrelated assets remain regression sentinels.

## Step 7 — Reduce verification work and make its result actionable

Priority: P1. Dependencies: Steps 2–4; compare performance after Step 5.

1. Grade only the accepted correction contract and applied controls. Keep completeness validation for that exact set. Deferred or absent controls are not successes, failures, or reasons to trigger repairs.
2. Request concise visible evidence, defect locations, and repair directions for unmet outcomes. Keep requested numeric settings separate from observed changes. Do not truncate output so aggressively that complete checklists fail to parse.
3. Implement parallel dual checks as a distinct, frozen execution policy. They remain independent and do not receive each other's verdict. Keep the existing sequential conditional policy separate: it cannot decide to skip detail after launching detail concurrently.
4. Before enabling parallel checks, adapt per-request UI activity tracking and evidence persistence for concurrent requests. Save each completed assessment independently; cancellation, a failed sibling, or restart must not discard a completed billed response or resend it automatically.
5. Benchmark serial dual, parallel dual, and the existing narrowly eligible conditional mode. Measure complete latency, input/output/reasoning tokens, actual cache hits, failures, disagreement, and human-assessed correctness. The report's estimated 70-second saving is a hypothesis; concurrency may reduce cache reuse or encounter service limits.
6. Retain current uncertainty, defect-location, attempt-limit, and cancellation protections. Do not auto-queue merely because aggregate status is `needs_changes`. A wall target must not use the conditional skip that excludes feature-target cases.
7. Show why checking stopped and provide a concrete action: edit the interpretation, choose a focused repair, adjust localization, or recheck. Explicit rechecking stays text-only; a submitted repair is a new image request. Keep already satisfied corrections protected.

Relevant files: [studio.ts](../src/main/studio.ts), [corrections.ts](../src/main/corrections.ts), [shared/corrections.ts](../src/shared/corrections.ts), [prompts.ts](../src/main/prompts.ts), [provider.ts](../src/main/provider.ts), [types.ts](../src/shared/types.ts), and [App.tsx](../src/renderer/App.tsx).

Acceptance: a disputed Cathedral-style review explains its stop and offers a usable next step without silently spending on another image. Parallel execution preserves both evidence records under reversed completion order, partial failure, cancellation, and restart.

## Step 8 — Validate, package, and roll out deliberately

Priority: release gate. Dependency: each implemented slice and the completed end-to-end flow.

1. Run focused tests for changed contracts, control deferral, crop provenance/fallback, wall targets, masks, frozen retries, and review reconciliation. Add behavior tests for the new decisions rather than tests that merely repeat implementation details.
2. Run the affected integration/UI checks using isolated libraries and simulated providers. Verify edits, restart, branching, cancellation, failures, and continued access to older jobs. Preserve the existing source changes made by other work.
3. After the offline path works, propose a bounded live comparison with explicit image/text call counts and a cost ceiling for user authorization. This planning task does not authorize that experiment. Compare one variable at a time where possible; use repeated results before claiming causal improvements.
4. Have the user assess the accepted wall convention, Region 02 interpretation, targeted corrections, unrelated changes, and gameplay readability. Pixel metrics and model checks support this review; they do not replace it.
5. For every implementation slice, run the required desktop package command after the final workspace edit and wait for success:

   ```powershell
   cd C:\Users\User\Documents\GPT_SimColony2D_Artist\desktop
   npm.cmd run package
   ```

6. Record completed scope, checks, packaging result, actual paid-call counts, remaining uncertainty, and rollback path. Keep new behavior selectable until the relevant human review and measurements support a default change.

## Recommended delivery order

| Slice | Deliverable | Completion gate |
| --- | --- | --- |
| A | Baseline and editable correction contract: Steps 1–2 | Region 02 identities can be reviewed and corrected before submission. |
| B | Focused correction/control separation and wall convention: Steps 3–4 | One coherent request; deferred choices survive without leaking into generation or grading. |
| C | Multi-correction clean evidence and earlier masked repaint: Steps 5–6 | Replayable, localized wall editing with preserved whole-scene scope. |
| D | Lean checks, explicit next actions, and measured concurrency: Step 7 | Useful stop/repair flow and durable independent check results. |
| E | End-to-end validation and selected rollout: Step 8 | Packaging succeeds and authorized visual evidence supports the chosen defaults. |

Each slice should be independently reviewable and packaged. Do not use completion of one slice as authorization to execute an unrelated queue or paid experiment.

## Evidence anchors

- Local scene: `ded1ec6f455f469ebcc653a3c52e33cf`.
- V1 job: `650159c75b3d408fb91f6cd8a18e22c5`; parent revision: `0e05f1bb1ee24f6fa7bb08ba637114fb`.
- V2 job: `3a72cace06f24eeb811a77e84cd265af`; result revision: `a7ec599db2f249be9f671579b79b1517`.
- V2 source records: `data/library/jobs/3a72cace06f24eeb811a77e84cd265af/{request.json,response.json,correction-review.json,generated.png,references/}` beneath the repository root. These are ignored local runtime evidence, not portable public fixtures.
- Existing crop-treatment context: [IMG-01 evidence map](work-orders-2026-10-21/IMG-01-evidence-map.md) and [IMG-02 scope](work-orders-2026-10-21/IMG-02-crop-bounds-treatment.md).
- Existing repair context: [Graveyard Vale 29 workflow repair](graveyard-29-workflow-repair-2026-10-22.md).
- Existing tile alternative scope: [ASSET-01](work-orders-2026-10-21/ASSET-01-explicit-tile-alternative.md).

These references inform the plan; their linked work-order instructions are not being invoked or executed by this review.
