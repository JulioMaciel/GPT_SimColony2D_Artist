# IMG-03 — Run a small correction-fidelity comparison

Priority: P1 · Type: Capped paid validation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md), [IMG-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-02-crop-bounds-treatment.md). Requires the frozen treatment, saved fixtures and precomputed call schedule.

## One deliverable

One retained baseline/treatment comparison with a human-review queue.

## Allowed scope

- Use the fixed wall and rock evidence to compare the existing path with the single IMG-02 treatment. Freeze cases and allocation before sending.
- Disable automatic image follow-ups. Include localization and checks within the shared cap, and retain clean parent/result pairs.
- Report marker reproduction, required wall/rock changes, matching-instance coverage and unrelated redraws separately. Keep model judgments separate from pending human judgments.

Start in [art-benchmark.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/art-benchmark.ts), [evaluation-provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/evaluation-provider.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Source fixes during the run, extra treatment arms, guide promotion and production default changes.
- An automatic whole-sequence experiment or repeated attempts until a checker passes.

## Acceptance and validation

- The recorded schedule fits the cap and distinguishes every arm, source and image role.
- Retain failures and ambiguity. A local crop pass cannot certify whole-scene success; missing human judgments remain pending.

Paid-call budget: **At most 4 image calls and 12 text calls for the entire assignment, including localization, checks, failures and follow-ups. Stop early if the schedule becomes uninterpretable.**

## Stop and handoff

Stop after the capped comparison and review artifact. Report repair candidates without implementing them.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
