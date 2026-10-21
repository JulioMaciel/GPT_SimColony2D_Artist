# ASSET-03 — Specify one prop-sprite deliverable

Priority: P3 · Type: Specification only · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Requires one selected prop category/use case; deferred product work.

## One deliverable

One prop-sprite specification with observable export acceptance.

## Allowed scope

- Specify one asset category, projection, dimensions, transparency, padding, pivot and permitted views/variants.
- Specify style/material reference roles, export format and an observable acceptance rubric.
- Propose one narrow first implementation slice; leave other categories and asset-system design out.

Start in [types.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/types.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Building the sprite system, image generation, animation, style anchors and engine export.

## Acceptance and validation

- A reviewer can determine whether one exported sprite meets the spec without guessing geometry, scale or transparency.
- Unknown product choices are named and the follow-on implementation boundary is explicit.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the specification. A new work order must select the implementation slice.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
