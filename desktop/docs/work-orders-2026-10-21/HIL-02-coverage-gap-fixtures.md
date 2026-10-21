# HIL-02 — Prepare fixtures for one uncovered highlight class

Priority: P2 · Type: Evaluation preparation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Requires the assignment to choose exactly one uncovered class, such as creatures or difficult matching instances, and identify suitable examples.

## One deliverable

One offline fixture set and review rubric for the selected uncovered class.

## Allowed scope

- Prepare only the selected class with frozen clean images, crop/locator roles, exact user feedback and expected locality/matching scope.
- Cover ambiguous feedback and required fallbacks in that class. Define review criteria without manufacturing human ratings.
- Produce a dry-run call schedule for a later separately assigned validation; do not run it.

Start in [highlight-benchmark.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/highlight-benchmark.ts), [highlight-benchmark.test.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tests/highlight-benchmark.test.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Preparing all classes, live requests, production prompt fixes and rollout.
- Treating scene-pilot success as evidence for creatures or combining targeted-guide reduction into this fixture set.

## Acceptance and validation

- Fixtures load offline and retain source identities. Cases exercise the declared gap and have observable criteria.
- The report identifies remaining coverage gaps and leaves the paid execution/default decision unassigned.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at one class's fixtures. A new class or live comparison requires a separate work order.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
