# RULE-01 — Add a frozen rule-ID resolver

Priority: P0 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Ready for assignment.

## One deliverable

One pure frozen-catalog resolver that returns application-owned rule text, origin and eligibility from a cited ID.

## Allowed scope

- Reuse the existing editable GuideRule IDs and protected-policy IDs. Add namespaces, module scope and frozen guide/policy identity where needed; avoid a competing rule catalog.
- Resolve only active IDs from the frozen catalog. Reject unknown, ambiguous, wrong-module and stale identities; preserve lineage when text-derived IDs change.
- Represent eligible score contributions separately from explicit/manual/reference/highlight contributors so later operations cannot erase protected provenance.

Start in [rules.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/rules.ts), [types.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/types.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Changing preference-review prompts or wiring a new response contract.
- Score delta application, provider requests, guide promotion and UI work.

## Acceptance and validation

- The historically misattributed pool/grid sentence resolves to its editable origin.
- Unknown, inactive, wrong-module, ambiguous and stale citations fail closed; protected rules cannot become editable replacement targets.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the resolver API and focused unit coverage. Leave all prompt and application wiring to RULE-02.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
