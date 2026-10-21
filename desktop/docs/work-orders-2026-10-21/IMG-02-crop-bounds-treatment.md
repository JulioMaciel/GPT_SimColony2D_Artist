# IMG-02 — Add one opt-in clean-crop and bounds treatment

Priority: P1 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[IMG-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-01-locator-evidence-audit.md). Requires the completed evidence map and selected insertion point.

## One deliverable

One experimental localization treatment using a clean crop plus normalized bounds, with a defined locator fallback.

## Allowed scope

- Implement only the IMG-01 selected treatment behind an explicit experiment setting and frozen payload identity.
- Keep the clean parent and full-scene matching evidence intact. Validate crop/bounds provenance and use the documented fallback when clean evidence is missing or invalid.
- Preserve wall construction constraints, cancellations, failed-image retention and current automatic-follow-up limits.

Start in [studio.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/studio.ts), [prompts.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/prompts.ts), [types.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/types.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Low-detail locator experiments, score-learning changes, broad prompt rewrites and guide/default promotion.
- Increasing redraw limits, changing dual checks and spending on live validation.

## Acceptance and validation

- Focused request-building tests verify clean parent identity, normalized bounds, valid/invalid crop behavior and fallback.
- Old frozen retries retain their original payload; the experimental path is opt-in and preserves whole-scene evidence.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop when the single treatment and offline checks pass. Do not start IMG-03 or roll out the treatment.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
