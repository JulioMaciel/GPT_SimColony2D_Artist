# LEARN-01 — Validate and merge score deltas in a pure helper

Priority: P0 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[RULE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-01-frozen-rule-resolver.md). Requires the completed resolver and its frozen identity contract.

## One deliverable

One atomic validator/merge helper for add, revise and withdraw operations on score contributions.

## Allowed scope

- Validate all operations against a supplied frozen base and supplied revision/user evidence before applying any operation.
- Restrict revision/withdrawal to eligible score contributions. Preserve explicit and shared contributors when a score contribution is removed.
- Require specific evidence for every change; reject duplicate/conflicting operations, unrelated siblings, unsupported evidence and stale targets. Render unchanged rules from application state.

Start in [learning.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/learning.ts), [types.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/types.ts), [learning.test.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tests/learning.test.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Provider or prompt wiring, learn-button behavior, job persistence and historical format migration.
- Guide semantic rewrites and live requests.

## Acceptance and validation

- A supported rock-texture addition merges without copying unrelated rules.
- One invalid operation rejects the whole batch. Withdrawal preserves surviving explicit contributors. No-op input leaves the guide unchanged.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the validated helper and its focused tests. Do not wire the application path.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
