# STORE-01 — Validate external-payload storage on a fresh library copy

Priority: P3 · Type: Offline validation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Requires an identified source library and an isolated destination; source remains read-only.

## One deliverable

One fresh-copy compatibility/recovery and performance report.

## Allowed scope

- Copy the identified library and exercise the existing external-payload format, manifest backup and every payload hash.
- Verify reopen, learning history, frozen retries, exports and recovery on the copy. Inject missing/corrupt payload cases only into disposable copies.
- Measure representative open/save time and memory across repetitions if reporting performance. Separate manifest bytes from total storage.

Start in [library.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/library.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Production migration, broad storage redesign, deleting live files and unrelated workflow changes.
- Promising a one-megabyte manifest, lower memory or faster startup from manifest reduction alone.

## Acceptance and validation

- No lost images/evidence; backup fallback is identified rather than mistaken for successful primary reopen.
- The report records hash coverage, error/recovery outcomes, rollback procedure and measurement limits.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the copy proof. If code defects are found, report a bounded repair candidate; do not migrate production.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
