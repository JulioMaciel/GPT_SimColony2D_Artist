# EVAL-01 — Prepare one focused learning-proof runner offline

Priority: P0 · Type: Evaluation preparation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md), [RULE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-02-preference-review-ids.md), [LEARN-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-02-score-delta-integration.md). Requires the completed implementations; preparation spends nothing.

## One deliverable

A maintained isolated learning-proof fixture set and dry-run configuration capped at 16 text calls.

## Allowed scope

- Freeze source manifest, guide, evidence and payload identities in a copied library. Use the existing EvaluationProvider budget/reservation behavior.
- Prepare supported addition, covered duplicate, invalid evidence and no-change cases, accounting for every gate request within 16 text calls and zero images.
- Choose a positive preference that is actually absent and historically confirmed. Do not reuse the inconclusive illumination omission while an equivalent lighting rule remains.
- Dry-run all case construction and budget checks without contacting the provider.

Start in [evaluation-provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/evaluation-provider.ts), [benchmark-preparation.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/benchmark-preparation.ts), [benchmark-preparation.test.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tests/benchmark-preparation.test.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Executing the paid run, changing production learning behavior and modifying the live library.
- Weakening the validator or revising fixtures merely to obtain a passing live result.

## Acceptance and validation

- The dry run identifies every possible call and fits the cap, including gate calls.
- The positive fixture proves absence from the frozen guide. Source and copy hashes are recorded; the production source is unchanged.

Paid-call budget: **0 image calls; 0 text calls. Produce a configuration whose later cap is 16 text calls.**

## Stop and handoff

Stop when the dry-run artifact is reviewable and runnable. EVAL-02 is a separate assignment.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
