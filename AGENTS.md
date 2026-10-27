# Workspace instructions

After every change anywhere in this workspace, including documentation, tests, and instruction files, rebuild the desktop app and its unpacked Windows application before finishing the task, except for workshop-only work described below.

For changes requiring a rebuild, run `npm.cmd run package` from `desktop/`. This command rebuilds the app into `build/win-unpacked/`; it does not create a portable executable. Wait for it to finish successfully; report any packaging failure clearly.

This app is used locally from `Start Studio.cmd` in the repository root. Normal launch must not compile or package. Persistent artwork and generation history in `data/library/` are versioned with Git; PNG files use Git LFS. The portable UI and generation preferences in `data/profile/settings.json` are versioned too. Keep the encrypted API key and all other profile files local and ignored. Never delete or overwrite `data/` when rebuilding. `desktop/dist/` and `build/` are replaceable build output. Historical references to mandatory portable packaging are superseded by this unpacked-only workflow.

## Art-direction workshop exception

Do not build, rebuild or package the app for work limited to the `simcolony-art-direction` workshop: interviews, read-only inspection, preview illustrations, maintaining `desktop/docs/art-direction-workshop.md`, or maintaining the workshop skill and its workflow instructions. Unrelated pre-existing app changes do not trigger a rebuild during workshop-only work. When the user requests actual implementation that changes app code, runtime guides/assets or other build inputs, the normal packaging requirement applies unless the user instructs otherwise.

## Continue one scoped work order

When the user says "Continue the next work order" or invokes `$simcolony-next-task`, read `C:/Users/User/.codex/skills/simcolony-next-task/SKILL.md` and `desktop/docs/work-orders-2026-10-21/NEXT.md`. From this checkout's root run `node desktop/tools/work-order.mjs next`. This request authorizes selecting exactly one ready card, or resuming the unfinished selected card; it does not authorize executing the queue.

Read the returned checkpoint and handoff, claim that one task with a unique chat owner token, and preserve other work. Save exact remaining steps with the checkpoint command. Never take over another active owner without the user's instruction that the prior agent stopped. Finish through the handoff command, which writes progress before the required packaging and records its result outside the workspace. Report the result and stop after one card. If no task is ready, report the concrete missing input.
