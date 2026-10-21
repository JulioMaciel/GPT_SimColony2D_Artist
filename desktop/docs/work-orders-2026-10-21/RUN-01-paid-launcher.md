# RUN-01 — Make one maintained paid-test launcher tolerate routine stderr

Priority: P0 · Type: Implementation · Planning status: not started.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Ready for assignment.

## One deliverable

One maintained launcher that records child completion reliably while keeping ambiguous paid attempts unresolved.

## Allowed scope

- Move the successful task-local launcher behavior into the maintained evaluation entry point. Capture stdout and stderr separately; routine Electron diagnostics must not terminate a healthy child.
- Use child exit status and explicit evaluation errors to decide success or failure. Preserve the existing reservation ledger and its no-resend behavior after an interrupted or unknown send.
- Add offline child-process fixtures for diagnostic stderr, genuine nonzero exit and interruption. Keep any ledger integration limited to the launcher boundary.

Start in [run-art-benchmark.mjs](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/run-art-benchmark.mjs), [evaluation-provider.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/tools/evaluation-provider.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Provider transport rewrites, a new accounting system, prompt changes and any other work order.
- Resubmitting the original unresolved wall request or running any paid proof.

## Acceptance and validation

- A fake child that writes routine stderr and exits zero succeeds; a child that exits nonzero fails and retains its diagnostics.
- Interrupt/restart leaves an ambiguous attempt unknown and does not automatically send it again. Existing evaluation-provider tests still pass.

Paid-call budget: **0 image calls; 0 text calls.**

Evidence note: The observed failure came from an external PowerShell wrapper using ErrorActionPreference Stop on Electron stderr. It did not establish an application provider defect.

## Stop and handoff

Stop when the launcher and its offline failure cases work. Do not start RUN-02 or EVAL-01.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
