# EVAL-02 — Run the prepared learning proof once

Priority: P0 · Type: Capped paid validation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[EVAL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/EVAL-01-learning-proof-preparation.md). Requires the frozen prepared configuration and all referenced implementation artifacts.

## One deliverable

One retained live learning-proof result report, including failures and limits.

## Allowed scope

- Execute the EVAL-01 configuration against its isolated copy, with the maintained launcher and existing reservation ledger.
- Retain actual requests, responses, reservations, errors, versions and usage availability. Compare supported addition, duplicate, rejection and no-change outcomes with the offline expectations.
- Verify the source library remains unchanged. Keep the failed historical run alongside the new run rather than replacing it.

Start in [evaluation-provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/evaluation-provider.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Editing application source or fixtures during the run, generating images, changing defaults and promoting guides.
- Automatic retries, extra experiments and rerunning until green.

## Acceptance and validation

- Account for every attempt and every gate call within the cap. Unknown sends remain unknown and are not silently resubmitted.
- Report observed behavior per case, actual usage/latency and the exact remaining failure. Do not interpret an invalid response as successful learning.

Paid-call budget: **At most 16 text calls and 0 image calls for the entire assignment, including checks, gates, failures and follow-ups. The cap is a ceiling, not a target.**

## Stop and handoff

Stop at completion, an uninterpretable blocking failure or budget exhaustion. Report findings for a new repair assignment; do not fix and rerun here.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
