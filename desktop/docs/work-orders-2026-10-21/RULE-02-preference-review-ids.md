# RULE-02 — Wire rule IDs into preference review

Priority: P0 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[RULE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-01-frozen-rule-resolver.md). Requires the completed frozen resolver; no live validation in this card.

## One deliverable

A versioned preference-review request/response contract that cites rule IDs and resolves them in the application.

## Allowed scope

- Send separate frozen editable and protected collections. Parse a cited ID for covered, conflicting and replacement decisions; derive text and origin through RULE-01.
- Keep score inference unable to replace explicit preferences. Keep protected policy immutable and require the actual human replacement statement for eligible reference/highlight replacements.
- Read historical quote-based records without rewriting them. Preserve original frozen retry payloads; reject commit against a changed guide.

Start in [rules.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/rules.ts), [types.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/types.ts), [studio.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/studio.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Score-delta design or application, broad prompt refactoring, historical evidence rewrites and UI redesign.
- Paid retests and automatic guide promotion.

## Acceptance and validation

- Replay the saved duplicate-citation failure offline and resolve the sentence to the correct origin.
- Covered repetition adds no guide version. Unknown IDs, protected replacement and stale commits fail; historical records and retries still load.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop after the new preference-review path and compatibility checks pass. Do not implement LEARN-01 or start a live run.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
