# ASSET-01 — Offer the existing tile workflow as an explicit alternative

Priority: P3 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Ready only after the higher-priority learning/correction repairs have been addressed or the user explicitly selects this product work.

## One deliverable

One explicit UI action that opens the existing path/wall tile workflow without generating automatically.

## Allowed scope

- Offer a clearly labeled alternative to the existing tiled wall/path workflow when applicable.
- Carry only supported brief/material context into the chosen workflow and retain the original scene/deliverable identity.
- Use existing tile generation/export behavior and show what the alternative produces before the user submits it.

Start in [App.tsx](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/renderer/App.tsx). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Automatic scene-to-tile routing, new tile generation code, style anchors, prop sprites and Godot export.
- Generating assets during implementation or claiming measured cost/quality savings.

## Acceptance and validation

- The scene correction remains available and unchanged unless the user selects the alternative.
- The selected action opens the correct existing workflow with supported context; opening it creates no paid request.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the explicit alternative action and its affected UI checks.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
