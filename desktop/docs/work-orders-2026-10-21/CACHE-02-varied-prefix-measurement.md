# CACHE-02 — Measure stable-prefix reuse on varying valid requests

Priority: P2 · Type: Capped paid validation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

[RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md), [CACHE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CACHE-01-stable-prefix-experiment.md). Requires a frozen two-arm configuration and precomputed calls; no production mutation for cache warming.

## One deliverable

One controlled baseline/experimental usage report on distinct valid requests sharing stable context.

## Allowed scope

- Freeze two distinct valid briefs sharing guide/master context, two repetitions and two arms: at most eight image requests. Preserve the isolated-copy source hashes.
- Record observed first-use/reuse input, output, cache reads/writes, latency and usage availability. Include any checks/localization in the total cap.
- Preserve image review artifacts and failures; do not label an unproven request cold or extrapolate warm duplicate behavior to production hit rates.

Start in [art-benchmark.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/art-benchmark.ts), [evaluation-provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/evaluation-provider.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Changing CACHE-01 during the run, default promotion, synthetic production warm-up and a new pricing model.
- Automatic follow-ups, extra arms and resending unknown attempts.

## Acceptance and validation

- Actual calls fit the schedule and cap; different valid briefs are present rather than only exact duplicates.
- Report source/payload identities, per-arm totals and uncertainty. A dollar-saving claim requires complete relevant billing evidence.

Paid-call budget: **At most 8 image calls and 16 text calls for the entire assignment, including checks, localization, errors and follow-ups; automatic image follow-ups disabled.**

## Stop and handoff

Stop after the comparison and report. Promotion and any repair are separate work orders.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
