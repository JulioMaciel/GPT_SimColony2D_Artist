# HIL-01 — Promote low-detail overview only for one validated eligibility class

Priority: P2 · Type: Gated implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Not ready until human review of the 12 overview/detail pairs establishes the selected eligible scene class and its fallback.

## One deliverable

A narrowly gated default change for the human-validated low-detail overview class.

## Allowed scope

- Use the already implemented low-detail treatment and recorded human judgments; do not rebuild the experiment.
- Enable it only for the explicitly validated scene class with a clean adequate bounded crop. Keep high detail for missing, invalid or inadequate crops.
- Retain analysis provenance and explicit fallback behavior. Report scope and unreviewed classes.

Start in [studio.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/studio.ts), [highlight-benchmark.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/highlight-benchmark.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Targeted-guide rollout, creature rollout, new paid experiments and conditional correction checks.
- Combining context reduction with detail reduction or treating unknown judgments as a pass.

## Acceptance and validation

- Eligibility and fallback tests match the reviewed cases. Explicit full-context requirements and unsupported classes retain current behavior.
- Human records cover intent, locality, qualifiers and matching instances; one clear loss blocks the affected class.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop after the one eligible class and its checks. Do not expand eligibility or promote another optimization.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
