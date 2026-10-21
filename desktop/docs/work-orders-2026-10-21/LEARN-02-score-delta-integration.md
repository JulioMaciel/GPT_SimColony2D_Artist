# LEARN-02 — Use score deltas in the existing learn action

Priority: P0 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[RULE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-02-preference-review-ids.md), [LEARN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-01-atomic-score-delta.md). Requires both completed contracts.

## One deliverable

The existing score-learn action requests deltas and commits them through the validated merge helper.

## Allowed scope

- Replace the complete learned-section output request with the versioned delta contract. Supply eligible score rules separately from explicit guide context.
- Integrate LEARN-01 into the current persistence transaction without redesigning the job system.
- Preserve selected parent-chain evidence, explicit learning, signatures, cancellation, restart recovery, no-change behavior and idempotency. Keep historical full-section records readable and old retries frozen.

Start in [prompts.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/prompts.ts), [learning.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/learning.ts), [studio.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/studio.ts), [types.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/types.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Reworking rule resolution, adding a new learning UI, rebuilding persistence infrastructure and changing guide style.
- Paid learning proofs, image generation and unrelated bug fixes.

## Acceptance and validation

- Integration coverage demonstrates successful delta commit, atomic rejection and no-change behavior.
- Cancel/restart and repeated-save checks retain current request/version guarantees. The original graveyard response with nine unsupported copied rules is not accepted as a valid new delta.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop after the integrated learn action passes its focused compatibility checks. Do not prepare or execute the paid evaluation.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
