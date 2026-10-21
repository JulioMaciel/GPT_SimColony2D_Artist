# STORE-02 — Migrate one explicitly selected library

Priority: P3 · Type: Gated migration · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[STORE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/STORE-01-copied-library-recovery-proof.md). Not ready until the assignment identifies the exact destination library and a successful fresh-copy recovery proof for its current state.

## One deliverable

One verified library migration with preserved rollback artifacts.

## Allowed scope

- Confirm the selected library still matches the source state validated by STORE-01, or stop for a new copy proof.
- Use the existing migration path; retain manifest/payload backups and record before/after identities.
- Verify all payload hashes and reopen primary data, history and frozen retry evidence. Record the rollback location.

Start in [library.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/library.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Other libraries, backup cleanup/deletion, schema redesign and app workflow changes.
- Paid requests and performance claims beyond the measured copy proof.

## Acceptance and validation

- The primary migrated state reopens without silently falling back to backup; all retained evidence and images resolve.
- Before/after totals and rollback are documented; unrelated libraries are unchanged.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop after the selected migration and verification. Missing selection or stale proof blocks the write, not permission to expand scope.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
