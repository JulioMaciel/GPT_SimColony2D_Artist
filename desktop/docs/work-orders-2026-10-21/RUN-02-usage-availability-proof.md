# RUN-02 — Preserve missing image-tool usage as unknown

Priority: P0 · Type: Offline validation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Ready for assignment; independent of RUN-01 and not a blocker while billing data is unavailable.

## One deliverable

A bounded usage-availability regression proof using sanitized saved response shapes.

## Allowed scope

- Use sanitized representative envelopes to verify separately: response usage present, image-tool usage present, and image-tool usage absent.
- Report which fields the existing parser and ledger retain. Change a parser only if a fixture demonstrates an actual missed field; otherwise add the focused proof and report no parser repair needed.
- Keep historical response totals separate from unknown image-tool or billing totals. Record an external billing-data follow-up only if needed.

Start in [provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/provider.ts), [evaluation-provider.test.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tests/evaluation-provider.test.ts), [evaluation-provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/evaluation-provider.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Searching indefinitely for absent fields, estimating missing charges as zero, changing price tables or buying new calls.
- Launcher work, ledger redesign and production migrations.

## Acceptance and validation

- A fixture with tool usage retains it; an otherwise valid fixture without it records unavailable rather than zero.
- Sanitized evidence contains no credentials or full private request content. The report distinguishes response tokens from complete billed usage.

Paid-call budget: **0 image calls; 0 text calls.**

Evidence note: All 45 completed pilot image envelopes were already inspected and lacked image-tool token fields. The provider already captures usage when supplied.

## Stop and handoff

Stop after the availability proof and report. Missing billing evidence is a recorded limit, not permission to enlarge this task.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
