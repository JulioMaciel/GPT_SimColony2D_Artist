# GUIDE-02 — Apply one explicitly selected guide candidate

Priority: P1 · Type: Gated rollout · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[GUIDE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/GUIDE-01-scoped-guide-candidate.md). Not ready until the assignment identifies the candidate and destination library, remaining style choices are resolved, and its relevant human visual review passes.

## One deliverable

One new guide version in the explicitly selected library, with preserved history and rollback evidence.

## Allowed scope

- Validate the exact selected candidate and destination against GUIDE-01 coverage and recorded human decisions.
- Use the existing guide-application path to create one version. Retain the prior version and record candidate/source identities.
- Verify the new active version and history after reopen; report any unresolved gate rather than choosing for the user.

Start in [apply-reviewed-guide.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/apply-reviewed-guide.ts), [library.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/library.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Preparing a different candidate, changing learning code, migrating storage or applying the candidate to other libraries.
- New paid comparisons and filling blank human ratings with model judgments.

## Acceptance and validation

- Candidate, destination and prior version are unambiguous; coverage and relevant review gates are recorded.
- Exactly one intended version is created; history and rollback remain available, and unrelated libraries are unchanged.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

If a required selection or judgment is missing, stop before a write and report the precise missing input. After application and verification, stop without taking the next work order.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
