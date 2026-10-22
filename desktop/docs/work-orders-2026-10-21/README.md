# Single-task work orders — 21 October 2026

These 25 active briefs include the [prioritized plan](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/final-improvement-plan-2026-10-21.md) and the later user-selected in-app review tool as separately assignable pieces. They are a backlog, not a request to execute the backlog. Every active card was **not started** when published; use [saved progress and continuation commands](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/NEXT.md) for current status. The analysis and earlier test results do not count as completion of future implementation.

ASSET-04 has been discarded at the user's request: no Godot integration is wanted for now. Its historical brief remains in the folder and is marked retired; it is excluded from the active index and queue.

## Assignment contract

Assign **exactly one ID to one agent/chat**. Give the agent this contract and that card, or say **Continue the next work order** to delegate selection of one ready card through the saved-progress command. The strategic plan supplies context only. Outside this continuation workflow, if a prompt contains no selected ID or asks for several IDs as one assignment, ask the owner to choose one before making changes; read-only inspection can continue.

- Implement or validate only the selected card's one deliverable. Do not take the next card, implement a prerequisite, combine experimental treatments, promote a default or fix unrelated findings as extra work.
- Check readiness first. Dependencies mean completed artifacts to consume, not more tasks to do. If an artifact, human judgment, selected destination or product decision is missing, report the exact missing input and stop dependent edits. Do not invent a rating or choice.
- Preserve existing uncommitted work and immutable historical evidence. Restrict adjacent helpers/tests to what the selected deliverable actually needs. Record unrelated defects as separate follow-ups.
- Fix regressions introduced by the selected work. Report pre-existing or out-of-scope failures with evidence rather than absorbing the whole program into the task. An unmet required check keeps this card incomplete.
- Preparation, offline investigation, implementation, paid validation and production application are separate cards. A zero-call card may not spend on live tests. Paid-call caps apply to the entire selected assignment, counting every attempted request, check, localization and follow-up; unknown sends remain reserved/unknown.
- The user has authorized paid evaluation in this conversation. The caps are scope limits, not a request for repeated payment permission. Do not retry ambiguous paid sends automatically or exceed a selected cap to obtain a pass.
- A gated rollout/migration card requires the exact candidate or library and its stated evidence. Selecting an earlier preparation card does not authorize the later application.
- After any workspace edit, including documentation, rebuild the app and Windows portable executable with npm.cmd run package from desktop/. Wait for completion and report any failure. This comes from the workspace AGENTS.md.
- After the selected checks and required packaging, hand off results and STOP. Suggesting a next ID does not authorize executing it.

## Suggested first assignment

Assign [RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md) alone. Then assign the rule resolver, preference-review wiring, pure score-delta helper and score integration as separate tasks before the separately prepared live proof. RUN-02 is an independent availability proof; unavailable billing fields must not block those repairs.

Copyable handoff prompt:

> Complete RUN-01 only. Read C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md and its RUN-01 card. Follow the one-task scope, exclusions, zero-call budget and stop point. Preserve existing changes. Run focused checks and the required desktop/portable packaging. Report the result and stop; do not start another work order.

Replace RUN-01 and the card path with the one selected ID for later assignments. A downstream card's readiness may still depend on human judgments or explicit artifact selection; the index alone does not make it ready.

## Ordered work-order index

Priority order is preserved within the roadmap. Independent investigations and human review may proceed in separate assignments, but one agent must never treat this table as its own task list. Read each card's readiness field before assigning it.

| Order | ID | Priority | Kind | Single deliverable scope | Earlier code artifacts |
| --- | --- | --- | --- | --- | --- |
| 1 | [RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md) | P0 | Implementation | Make one maintained paid-test launcher tolerate routine stderr | None |
| 2 | [RUN-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-02-usage-availability-proof.md) | P0 | Offline validation | Preserve missing image-tool usage as unknown | None |
| 3 | [RULE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-01-frozen-rule-resolver.md) | P0 | Implementation | Add a frozen rule-ID resolver | None |
| 4 | [RULE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-02-preference-review-ids.md) | P0 | Implementation | Wire rule IDs into preference review | [RULE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-01-frozen-rule-resolver.md) |
| 5 | [LEARN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-01-atomic-score-delta.md) | P0 | Implementation | Validate and merge score deltas in a pure helper | [RULE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-01-frozen-rule-resolver.md) |
| 6 | [LEARN-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-02-score-delta-integration.md) | P0 | Implementation | Use score deltas in the existing learn action | [RULE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-02-preference-review-ids.md), [LEARN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-01-atomic-score-delta.md) |
| 7 | [EVAL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/EVAL-01-learning-proof-preparation.md) | P0 | Evaluation preparation | Prepare one focused learning-proof runner offline | [RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md), [RULE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-02-preference-review-ids.md), [LEARN-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-02-score-delta-integration.md) |
| 8 | [EVAL-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/EVAL-02-learning-proof-run.md) | P0 | Capped paid validation | Run the prepared learning proof once | [EVAL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/EVAL-01-learning-proof-preparation.md) |
| 9 | [IMG-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-01-locator-evidence-audit.md) | P1 | Offline investigation | Trace the saved wall and rock reference roles | None |
| 10 | [IMG-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-02-crop-bounds-treatment.md) | P1 | Implementation | Add one opt-in clean-crop and bounds treatment | [IMG-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-01-locator-evidence-audit.md) |
| 11 | [IMG-03](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-03-correction-proof-run.md) | P1 | Capped paid validation | Run a small correction-fidelity comparison | [RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md), [IMG-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-02-crop-bounds-treatment.md) |
| 12 | [GUIDE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/GUIDE-01-scoped-guide-candidate.md) | P1 | Candidate preparation | Prepare one guide candidate with source coverage | None |
| 13 | [GUIDE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/GUIDE-02-selected-guide-application.md) | P1 | Gated rollout | Apply one explicitly selected guide candidate | [GUIDE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/GUIDE-01-scoped-guide-candidate.md) |
| 14 | [HIL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/HIL-01-eligible-low-detail-rollout.md) | P2 | Gated implementation | Promote low-detail overview only for one validated eligibility class | None |
| 15 | [HIL-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/HIL-02-coverage-gap-fixtures.md) | P2 | Evaluation preparation | Prepare fixtures for one uncovered highlight class | None |
| 16 | [CACHE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CACHE-01-stable-prefix-experiment.md) | P2 | Implementation | Add one opt-in stable-prefix payload version | None |
| 17 | [CACHE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CACHE-02-varied-prefix-measurement.md) | P2 | Capped paid validation | Measure stable-prefix reuse on varying valid requests | [RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md), [CACHE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CACHE-01-stable-prefix-experiment.md) |
| 18 | [CTRL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CTRL-01-optional-coarse-strength.md) | P2 | Implementation | Add optional coarse strength adjustment beside fine control | None |
| 19 | [CTRL-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CTRL-02-common-advanced-presentation.md) | P2 | Implementation | Group controls into common and advanced views | None |
| 20 | [STORE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/STORE-01-copied-library-recovery-proof.md) | P3 | Offline validation | Validate external-payload storage on a fresh library copy | None |
| 21 | [STORE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/STORE-02-selected-library-migration.md) | P3 | Gated migration | Migrate one explicitly selected library | [STORE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/STORE-01-copied-library-recovery-proof.md) |
| 22 | [ASSET-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/ASSET-01-explicit-tile-alternative.md) | P3 | Implementation | Offer the existing tile workflow as an explicit alternative | None |
| 23 | [ASSET-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/ASSET-02-style-anchor-spec.md) | P3 | Specification only | Specify one style-anchor experiment | None |
| 24 | [ASSET-03](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/ASSET-03-prop-sprite-spec.md) | P3 | Specification only | Specify one prop-sprite deliverable | None |
| 25 | [REVIEW-01](REVIEW-01-in-app-human-reviews.md) | User selected | Implementation | Human image/interpretation review inside the app, with exact evidence and saved judgments | Existing viewer and library versions |

## Human review and selection gates

Human review is separate from coding and can start while RUN/RULE/LEARN work proceeds. Agents may prepare evidence and record judgments explicitly supplied by the human; they must keep their own observations separate.

**Review location:** the user prefers visual comparisons, art judgments and refinement inside the desktop app. Use [the Reviews workspace and import contract](../in-app-art-reviews.md), introduced by REVIEW-01. Prepare review evidence for import when needed; keep original requests, actual images and source identities intact. External forms or chat ratings are not the default art-review workflow. The new tool does not supply any missing historical ratings or release GUIDE-02/HIL-01 holds by itself.

**Latest supplied decisions:** [illustrated form, round 2 — 22 October](human-input-2026-10-22-133200Z.md), with [the exact submission](human-input-2026-10-22-133200Z.json), supplements [the first form](human-input-2026-10-22-021850Z.md). The single-chest reference crop, darker-lid correction, first-sprite layout and current project library as guide destination are confirmed. The proposed catacombs chest is rejected as a valid sample because of its camera angle; a replacement parent/target is missing. No comparison ratings or safety waiver were supplied, so GUIDE-02/HIL-01/STORE-02 remain held. Do not re-ask the confirmed selections or infer approval of the rejected image.

| Gate | Evidence or decision needed | What it unlocks |
| --- | --- | --- |
| H1a | Judge the three disputed items in the one replay-eligible review, then the fourth disputed item. | Informs any future conditional-check decision; no conditional rollout card is assigned here. |
| H1b | Judge the 12 overview/detail interpretation pairs for target, locality, qualifiers, matching instances and ambiguity. Select the eligible class and fallback. | HIL-01, only for the validated class. |
| H1c | Judge the five complete guide-comparison pairs plus relevant parent/control evidence; resolve remaining guide choices after GUIDE-01 applies existing precedence. | GUIDE-02 for the exact selected candidate and library. |
| H2 | Select one uncovered class/examples, the common-control list, or the specific asset use case/version when assigning the relevant card. | HIL-02, CTRL-02 and the applicable ASSET specification. |
| H3 | Identify one library and successful current-state copy/recovery proof. | STORE-02 for that library only. |

The [combined review queue](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/unified-review/review.html>) has 49 items: 21 image pairs, 24 interpretation pairs and four disputes. It is not 49 pairs. Relevant judgments gate the affected rollout; completing every item is not a prerequisite for backend repairs.

## Intentionally unassigned follow-ons

Targeted-guide default promotion, conditional whole-sequence checking, control merging with saved-value migration, new paid coverage runs, cache-prefix promotion and repairs discovered during validation need their own future bounded cards. Specification-only ASSET cards stop before implementation. Do not infer an assignment for these from the strategic roadmap.

## Required completion record

Record the selected ID and status, the exact delivered artifact, changed files, focused/integration/interface outcomes as applicable, required package outcome, paid-call counts and usage availability when relevant, and unresolved findings. Use the [continuation workflow](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/NEXT.md) to save checkpoints and a Markdown handoff before final packaging. Progress plus matching build receipts is authoritative. Preserve failed evidence. Do not claim a pending human gate passed.
