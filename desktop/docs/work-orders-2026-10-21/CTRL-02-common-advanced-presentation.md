# CTRL-02 — Group controls into common and advanced views

Priority: P2 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Requires a concrete common-control list in the assignment or an existing approved list. If absent, propose one and stop before implementing a guessed product choice.

## One deliverable

One presentation change that makes the selected common controls easier to find while retaining every control.

## Allowed scope

- Implement the selected common/advanced grouping with discoverable access to all existing controls.
- Preserve labels, numeric semantics, saved values, parent-relative behavior and existing per-control handlers.
- Keep navigation and keyboard access usable across the two groups.

Start in [App.tsx](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/renderer/App.tsx), [CreatureControls.tsx](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/renderer/CreatureControls.tsx), [style.css](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/renderer/style.css). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Coarse strength actions, control merging/removal, renaming semantics and draft migrations.
- Choosing an arbitrary target count or claiming overlapping labels prove equivalent controls.

## Acceptance and validation

- Affected interface checks can reach all controls by mouse and keyboard; hidden/advanced values persist and reset correctly.
- Reopening existing drafts preserves every target and inherited state.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop after presentation and focused UI verification. Control consolidation needs a later versioned mapping specification.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
