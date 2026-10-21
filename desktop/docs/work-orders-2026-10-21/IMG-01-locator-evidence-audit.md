# IMG-01 — Trace the saved wall and rock reference roles

Priority: P1 · Type: Offline investigation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Ready for assignment using retained evidence.

## One deliverable

One evidence map tracing clean parents, crops, locators and construction references for the saved failures.

## Allowed scope

- Trace the saved three wall and four rock jobs through the request builder where evidence is available.
- Identify which image served as the actual clean parent, each locator/crop role, reference ordering and whole-scene matching scope.
- Inspect the thin amber rectangle case and the unchanged child that closed a door. Mark a suspected locator leak as suspected unless causation is demonstrated.
- Recommend one precise clean-crop/bounds insertion point and fixtures for IMG-02.

Start in [studio.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/studio.ts), [prompts.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/prompts.ts), [provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/provider.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Production code changes, guide changes, prompt rewrites and new model calls.
- Treating a satisfied crop as proof that the whole scene is correct.

## Acceptance and validation

- The map cites retained artifacts and distinguishes observed facts from unavailable tool evidence.
- It explains whether the clean parent and matching-instance scope were preserved and supplies a reproducible fixture list.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the evidence map and one bounded recommendation. Do not implement the treatment.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
