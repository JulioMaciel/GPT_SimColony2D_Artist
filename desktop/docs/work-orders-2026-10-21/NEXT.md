# Continue one work order

In this project, send a new agent:

> Continue the next work order.

Or invoke the installed skill:

> Use $simcolony-next-task to continue one work order and leave a handoff.

The agent reads saved progress, resumes unfinished work first, or claims the first ready card in priority order. It completes that one card, records what changed and the exact remaining steps, packages the desktop app and portable executable, then stops. It does not execute the backlog.

## Shared records

### Art-review workflow

The user selected [REVIEW-01](REVIEW-01-in-app-human-reviews.md) to review images and interpretation pairs inside the desktop app. Read [the workspace/import guide](../in-app-art-reviews.md). Use the app's **Reviews** entry and saved explicit judgments for art review; preserve the user's earlier decisions and rejected camera sample. Historical comparisons still need their actual evidence imported and reviewed. A completed tool implementation does not pass the separate rollout gates.

### Latest human decisions — 22 October, round 2

Read [the latest submitted choices](human-input-2026-10-22-133200Z.md) and [their exact snapshot](human-input-2026-10-22-133200Z.json) before asking for inputs again. The chest reference crop, darker-lid correction, first-sprite layout and current project library as guide destination are selected. The proposed catacombs chest is explicitly rejected for its incorrect camera angle; a replacement parent/target is still needed. Guide comparison judgments and a successful storage recovery proof remain missing. These choices do not fully release a pending gate or assign a new card.

### Queue records

- [progress.json](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/progress.json): authoritative task status, current owner, dependencies, explicit gates and latest checkpoint.
- [Initial handoff](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/handoffs/setup-2026-10-21.md): where this planning session stopped.
- The handoffs folder contains later Markdown records. The command reports the latest paths; do not rely on filenames or chat recency.
- [Work-order contract and index](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md): task scopes and review gates.
- [Installed skill](C:/Users/User/.codex/skills/simcolony-next-task/SKILL.md): repeatable agent instructions. Root AGENTS.md also points here, so the plain-language request works even if a skill selector has not refreshed.

Task-card planning labels are publication snapshots. The command and progress record, together with matching package receipts, determine current status.

## Read-only common commands

From the project root:

```powershell
node desktop/tools/work-order.mjs next
node desktop/tools/work-order.mjs status
node desktop/tools/work-order.mjs help
```

From desktop/, the same next-task lookup is available as `npm.cmd run work:next`. It shows the work to do; it does not launch an agent or make provider calls.

## Agent lifecycle

1. Read the command's selected card, latest global handoff and card-specific handoff. Verify prerequisite artifacts and outcomes.
2. Claim it with `node desktop/tools/work-order.mjs start --owner CHAT_TOKEN`. Use a unique token per chat; retain it in that chat for updates. To choose a particular ready card, add `--id RULE-01`.
3. Save concrete progress with `checkpoint --owner CHAT_TOKEN --summary "Observed state" --next "First remaining action" --next "Second remaining action"`.
4. Finish the same task with the command below. Repeat --check, --file and --next as needed. Use actual outcomes rather than planned checks.

```powershell
node desktop/tools/work-order.mjs finish --owner CHAT_TOKEN --result complete --summary "One deliverable finished" --check "Focused checks: passed; include the actual command/artifact" --file desktop/tools/changed-file.mjs --text-calls 0 --image-calls 0
```

Use result `paused` for unfinished work and `blocked` for a concrete missing input/failure; both require at least one exact --next step. This project status is a work-order checkpoint, not a Codex goal-status tool. A blocked card does not unlock its dependents. A paused card is resumed before a fresh pending card. The owner must report unmet acceptance rather than label it complete.

Paid counts are cumulative for the same card, including prior paused sessions and unknown attempts. Read the saved counts/ledger, add the current attempts, and pass the actual totals. The command refuses to reduce previously recorded counts. A cap overrun must be retained as blocked with its actual counts, never hidden as a success.

Every finish writes a Markdown handoff and progress before running `npm.cmd run package` from desktop/. The command may take several minutes; run it with a resumable terminal session and keep the user informed. Do not interrupt a healthy package merely because the terminal yields.

Build logs/receipts are stored in `~/.codex/work-order-receipts/<checkout-id>/`, outside the workspace. The handoff lists exact paths. Matching successful receipts make the requested outcome effective. A missing, failed or mismatched receipt prevents completion; `next` requests packaging recovery first. This ordering satisfies the requirement to rebuild after the last workspace edit without an endless status-write/build cycle.

## Interrupted or blocked agents

- If the prior agent finished as paused, the next agent receives its checkpoint and remaining steps.
- If it was interrupted while still claimed, another chat sees the owner and last checkpoint. It must not assume the agent stopped. Once the user confirms it stopped, claim the same task with a new owner and --takeover; do not start another task.
- If a final build failed or was interrupted, inspect its log, run `node desktop/tools/work-order.mjs package`, report the result and stop that invocation. If source repair is needed within the selected card, explicitly resume that same ID with `start --owner CHAT_TOKEN --id ID` before edits; a different owner also needs an authorized --takeover. Preserve the failed evidence and do not move to a new card.
- A crashed command may leave an external mutation lock. `unlock` removes it only if its recorded process no longer exists. A live process lock must remain.
- To release a genuine external gate after receiving the input, record it in a real file and use `unblock --id ID --evidence PATH --summary "Supplied choice or resolved blocker"`. Readiness still requires completed dependencies and the card's acceptance gates. If only gate/progress files are edited, the required package still applies.

## Initialization and limits

The original queue contained 25 task records; ASSET-04 was later discarded at the user's request and is excluded from active selection. The remaining cards were pending at setup; progress.json is authoritative for their current status. Tasks requiring unprovided human review, a selected library, a control list or an asset specification have an explicit hold. Dependency completion does not clear those holds.

Completion means the selected card's deliverable and checks passed, including a recorded final build. A validation card may complete with an honest failed experiment report; that report does not approve the tested feature for rollout.

Claims are serialized for this local checkout. There is no automatic takeover, timeout-based reassignment or background agent scheduler. Different clones/worktrees do not share a lock. Keep one active coding agent for this queue.

Skill format/discovery was checked against [official OpenAI documentation](https://developers.openai.com/codex/skills/); the project command and AGENTS.md route also work without relying on automatic discovery.
