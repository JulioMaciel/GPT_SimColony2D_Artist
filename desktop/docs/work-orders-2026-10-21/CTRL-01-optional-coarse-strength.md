# CTRL-01 — Add optional coarse strength adjustment beside fine control

Priority: P2 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Ready for assignment using the existing control-specific bands; this does not establish visual calibration.

## One deliverable

One coarse-adjustment interaction that preserves existing numeric and inherited meanings.

## Allowed scope

- Add an optional coarse action using existing control-specific slight/clear/pronounced semantics while retaining one-unit adjustment.
- Preserve saved targets, negative values, Current/inherit reset, categorical exclusions and parent-relative behavior.
- Make the one interaction usable by mouse and keyboard; label instruction strength without claiming measured image percentages.

Start in [WeightControl.tsx](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/renderer/WeightControl.tsx), [control-semantics.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/control-semantics.ts), [style.css](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/renderer/style.css). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Common/advanced layout, renaming or merging controls, changing stored mappings and new image comparisons.
- Applying a single arbitrary numeric band to every control.

## Acceptance and validation

- Focused UI checks cover coarse and fine actions, keyboard access, negative targets, inherited reset and existing draft values.
- No saved target changes merely by opening a drawing. Do not claim visual fidelity from UI or wording checks alone.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the coarse interaction. Leave layout and semantic consolidation untouched.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
