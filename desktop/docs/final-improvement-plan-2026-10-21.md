# Final improvement plan for learning and art direction

Date: 21 October 2026, America/Sao_Paulo.

## Assignment boundaries for the next coding agents

**Assign exactly one work-order ID per agent/chat.** The ten priorities below are strategic context, not ten tasks for one coding agent. Use the [single-task contract and ordered index](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md), then give the next agent only the selected card plus that contract. You can also say **Continue the next work order**: the [saved-progress workflow](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/NEXT.md) resumes unfinished work or selects one ready card. Without an ID or delegated continuation request, clarify the assignment before edits.

Each of the 25 work orders defines one deliverable, prerequisites, allowed scope, exclusions, checks, a paid-call ceiling and a stop point. A prerequisite is an artifact to consume, not permission to implement it. After the selected work and required desktop/portable packaging, the agent reports results and stops. It must not take another item automatically.

| Roadmap priority | Separately assignable work orders | Boundary |
| --- | --- | --- |
| 1 · Paid execution | [RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md), [RUN-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-02-usage-availability-proof.md) | Launcher implementation and usage-availability proof are independent tasks. |
| 2 · Rule citations | [RULE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-01-frozen-rule-resolver.md), [RULE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RULE-02-preference-review-ids.md) | Pure resolver first; preference-review wiring later. |
| 3 · Score learning | [LEARN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-01-atomic-score-delta.md), [LEARN-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/LEARN-02-score-delta-integration.md), [EVAL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/EVAL-01-learning-proof-preparation.md), [EVAL-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/EVAL-02-learning-proof-run.md) | Pure merge, integration, offline proof preparation and capped live execution are four separate assignments. |
| 4 · Correction fidelity | [IMG-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-01-locator-evidence-audit.md), [IMG-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-02-crop-bounds-treatment.md), [IMG-03](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/IMG-03-correction-proof-run.md) | Saved-evidence investigation, one treatment and capped validation are separate. |
| 5 · Guide meaning | [GUIDE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/GUIDE-01-scoped-guide-candidate.md), [GUIDE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/GUIDE-02-selected-guide-application.md) | Candidate preparation stops before selected guide application; relevant human review is a gate. |
| 6 · Highlight costs | [HIL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/HIL-01-eligible-low-detail-rollout.md), [HIL-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/HIL-02-coverage-gap-fixtures.md) | One validated eligibility rollout or one uncovered-class fixture set, never both. |
| 7 · Stable cache prefix | [CACHE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CACHE-01-stable-prefix-experiment.md), [CACHE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CACHE-02-varied-prefix-measurement.md) | Opt-in payload implementation stops before varied-request measurement. |
| 8 · Controls | [CTRL-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CTRL-01-optional-coarse-strength.md), [CTRL-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/CTRL-02-common-advanced-presentation.md) | Coarse adjustment and common/advanced presentation are separate UI tasks. |
| 9 · Storage | [STORE-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/STORE-01-copied-library-recovery-proof.md), [STORE-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/STORE-02-selected-library-migration.md) | Fresh-copy recovery proof stops before one explicitly selected library migration. |
| 10 · Assets | [ASSET-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/ASSET-01-explicit-tile-alternative.md), [ASSET-02](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/ASSET-02-style-anchor-spec.md), [ASSET-03](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/ASSET-03-prop-sprite-spec.md), [ASSET-04](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/ASSET-04-godot-export-spec.md) | One existing-workflow action, or one specification. Specification cards do not authorize implementation. |

Start with [RUN-01](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/RUN-01-paid-launcher.md) alone. Human review can proceed alongside the backend work in separate assignments. Rollout, guide application and migration cards remain gated by their own evidence and exact artifact/library selection. Unassigned future changes, such as conditional checking or control merging, must receive a new bounded card before implementation.

## Decision

Prioritize reliable feedback learning and faithful image corrections before broader cost optimization, control consolidation or asset-export expansion. The follow-up is directionally useful, especially its delta-learning and rule-ID proposals, but it understates the successful reference-addition test and overstates several conclusions about caching, savings and visual validation.

This document reconciles the follow-up with the measured evaluation and current source, then gives a roadmap with acceptance criteria. The linked work orders define executable assignment scope; their narrower boundaries take precedence over the broad roadmap sections. This plan does not itself select a guide promotion, production-default change or live-library migration. No paid API requests were made for this review.

## Corrections to the follow-up

| Follow-up statement or proposal | Evaluation against the evidence | Planning consequence |
| --- | --- | --- |
| Nothing has been learned and the guide never changed | One missing, historically confirmed water preference created one guide version in the isolated copy. Repeating the save created no version and made no extra request. Production stayed unchanged intentionally. The duplicate-source check later failed validation. | Preserve the demonstrated addition and repeat-save behavior. Fix the separate score-output and duplicate-citation failures. |
| Rate all 49 pairs before other work | The review contains 21 image pairs, 24 interpretation pairs and four disputed items: 49 items. Human judgments gate visual promotion, not backend contract repairs or launcher reliability. | Start a focused human review in parallel; do not make all implementation wait for all 49 items. |
| Conditional checking saves about 8.5 percent of check tokens | The 52,226 numerator includes input and output. Historical correction usage is 613,297 input plus 73,827 output, or 687,124 total. The comparable potential fraction is 7.60 percent. Input-only comparison is 46,413 divided by 613,297, or 7.57 percent. | Use matching denominators and distinguish counterfactual token avoidance from actual savings after redraws. Keep dual checks as the default. |
| All overview-unmet and detail-satisfied disputes would be affected by skipping | Four such items exist, but eligibility excludes wall targets and requires a complete all-unmet overview. The prepared review identifies three disputed items in one eligible review. | Review eligible disputes separately from ineligible wall cases; do not equate all disagreements with the conditional treatment. |
| Highlights are the largest historical bucket at 28 percent | Highlights account for 24.85 percent of recorded input tokens and 24.40 percent of recorded input plus output. Image-generation responses account for 30.33 percent of recorded response tokens, before missing image-tool usage. | Rank savings using a clearly named measurement. Neither bucket share establishes its share of the full bill. |
| Locate image-tool tokens and add a parser | The provider already reads image-generation tool usage and preserves sanitized envelopes. This review checked all 45 completed pilot image envelopes: none has tool usage or tool-level token fields. No missed field has been demonstrated. | Do one bounded schema audit, preserve unknowns, and investigate independent billing evidence if available. Do not make all progress depend on discovering data the response may omit. |
| The cache pilot proves little production reuse | It shows observed reuse under its execution conditions; it does not establish the hit rate on new production work. Near-total cache reads in one highlight arm reflect a warm evaluation. | Retain the measurements with that qualification. Establish reuse on varying valid requests and later production observations before estimating durable savings. |
| Move the guide into developer instructions | A prefix experiment is reasonable, but changing the message role can change authority. Current policy gives latest user corrections and scoped controls precedence over saved guide style. | Prefer testing stable guide and master-reference context at the beginning of user content. Do not elevate editable guide preferences into protected authority merely for caching. |
| Three guide conflicts require promotion after a decision | The quoted tensions exist, but low walls and readable faces can coexist; clean paths and slight contour variation may coexist; rare focal emblems may be a scoped exception. Earlier and later sources also have precedence. | Reconcile exact rule scope, source and precedence first. Seek a user style decision only for a remaining equally authoritative conflict. Promotion still needs coverage and visual checks. |
| Make every click jump a strength band and reduce to about 12 controls | Usability concerns are credible. However, numeric targets, one-unit steps, inheritance and parent-relative behavior are existing contracts; overlapping labels are not proof of identical behavior. | Add optional coarse adjustment and a simpler presentation first. Preserve fine controls and saved meanings until an evidence-based consolidation is ready. |
| Low-detail locators or bounds solve marker leakage | One inspected image has a possible amber locator outline. That is a concrete investigation case, not proof that low detail prevents leakage. | Trace roles and inputs, then test a treatment that preserves localization and matching-instance scope. |
| Tile routing and Godot export are immediate efficiency fixes | Existing asset workflows are useful, but a tile sheet is a different deliverable from a corrected whole scene. No measured saving or correction-quality improvement has been established for the proposed routing. | Offer an explicit alternative later; do not replace a requested scene correction automatically. |

The original result remains: 159 regressions and five interface suites passed, while live calls exposed two learning-output failures. Seven completed highlighted image jobs still received needs-changes judgments. Passing request and parser checks is distinct from fulfilling the user's visual correction.

## Priority order

P0 means resolve before expanding paid validation. P1 means resolve before promoting affected visual behavior. P2 covers measured optimization and usability. P3 is a separate, lower-priority product or storage change.

| Order | Priority | Change | Main reason | Dependency |
| --- | --- | --- | --- | --- |
| 1 | P0 | Make paid execution interruption-safe and accounting explicit | One reserved image request has no saved result or known charge | None |
| 2 | P0 | Make rule citations resolve by application-owned IDs | A valid existing sentence was assigned the wrong origin by the model | 1 for live retest |
| 3 | P0 | Make score learning return validated deltas | The scored response copied nine unsupported rules into its replacement section | 2; 1 for live retest |
| 4 | P1 | Improve correction fidelity and investigate locator leakage | Wall and rock corrections remained unmet; a possible marker leaked | 1; preserve current check safeguards |
| 5 | P1 | Adjudicate visual evidence and reconcile guide meaning | Defaults and guide promotion still lack human evidence | Start in parallel with 1 through 4 |
| 6 | P2 | Validate lower-cost highlight interpretation selectively | Largest demonstrated per-call input reduction, with unresolved quality gates | Relevant decisions from 5 |
| 7 | P2 | Test a larger stable cache prefix without changing authority | Plausible saving, presently unmeasured on varied production-like work | 1; explicit frozen payload versioning |
| 8 | P2 | Simplify control interaction while preserving saved semantics | Too much adjustment effort and overlapping presentation | Direction evidence from 5 |
| 9 | P3 | Decide and perform copied-first storage migration | Manifest reduction is demonstrated; production performance benefits are not | Compatibility and recovery checks |
| 10 | P3 | Expand asset workflows and engine export | Useful future capability, not a repair for the measured learning failures | Separate deliverable and engine specification |

## 1 Make paid execution interruption-safe

Keep this first change small: repair the launcher and its status handling before spending on new proofs.

- Capture stdout and stderr independently. Routine Electron diagnostics must not terminate a healthy child process. Genuine nonzero exits, provider errors and interrupted sends must remain visible.
- Persist reservations before sending and finalize launcher outcomes after child exit. Preserve an interrupted or unknown result as unknown; never relabel it successful, free or safe to retry.
- Reuse hash-verified saved successes. Resubmission of the unresolved original wall request must remain a distinct intentional action; a new invocation must not silently bill it again.
- Retain per-attempt response usage, tool usage, availability, response IDs and scope. Count localization, checks, follow-ups and failed attempts against the same declared run budget.
- Finish a single audit of saved response schemas. If image-tool usage is absent, record that absence. Do not infer hidden image cost from response-token totals or turn missing fields into zero.

Acceptance: mocked diagnostic stderr does not interrupt a successful job; real child failure does fail the run; restart preserves an ambiguous send and prevents an automatic resend; ledger totals include every reserved attempt without counting copied history twice. Replay these cases offline before another paid request.

## 2 Resolve rule citations by ID

The follow-up's rule-ID proposal directly addresses the duplicate-source failure. Current editable rules already have catalog IDs, and protected rules already have IDs; extend those structures rather than creating a competing catalog.

- Present editable rules and protected rules as separate labeled collections, each with a namespaced ID, text and applicable module. Include the frozen guide version and protected-policy version or hash.
- Return a cited rule ID for covered, conflict or supported replacement decisions. The application resolves text and origin from the frozen catalog; the model does not invent either.
- Reject unknown IDs, inactive rules, wrong-module references, ambiguous IDs and stale guide versions. A text revision may create a new text-derived ID; retain the old-to-new lineage.
- Keep the existing restrictions: score inference cannot replace explicit preferences; protected policy cannot be replaced; explicit reference or highlight replacement still requires the actual human statement supporting the change.
- Preserve older reviews, quoted citations and frozen retry inputs. Introduce a versioned response contract and a reader for historical records instead of rewriting old evidence.

Acceptance: replay the exact pool/grid sentence from the failed duplicate check and resolve it to its editable origin. Unknown or protected replacement targets fail closed. Changing the guide during a review prevents committing a stale proposal. Repeated covered feedback adds no guide version.

## 3 Return score-learning deltas and merge them in the application

Use operations such as add, revise and withdraw a score contribution. Do not ask the model to re-emit the complete learned section.

- Supply the current score-inferred rules with IDs separately from reference, highlight and baseline guide rules. State which operations are allowed for each provenance.
- Require supporting supplied revision IDs and specific user or visual evidence for every addition, revision or withdrawal. A score alone must not establish which trait caused preference.
- Limit revision and withdrawal to eligible score contributions. If a rule also has explicit or other-source contributors, removing a score contribution must preserve the surviving rule and provenance.
- Apply validated operations atomically against the frozen base guide version. Keep unchanged rules in application memory; let the application render the resulting guide.
- Preserve the selected parent chain, explicit learn action, evidence signatures, cancellation, restart recovery, no-change handling, idempotency and immutable history.
- Reject unsupported changes rather than salvaging a partly invalid response into an unreviewed update.

Acceptance: a supported rock-texture delta can be applied without copying unrelated guide rules. Unsupported evidence, unrelated sibling images, duplicate operations, stale IDs and attempts to remove explicit preferences are rejected. An unchanged re-review adds no request or version where current idempotency applies.

After offline tests, use a small isolated live configuration capped at 16 text calls and zero image calls, counting every gate call. Cover supported addition, covered duplicate, invalid evidence and no-change behavior. Repeating the existing historical case is a new measured run; retain the failed original rather than replacing it with a later success.

## 4 Improve correction fidelity and isolate locator leakage

Do not treat lower token usage as progress while the image still misses its requested change.

- Use the saved wall and rock cases as fixed regression evidence. Trace the original request, model/tool instructions where retained, clean parent, locator, clean crop and positive construction reference through the request builder.
- Confirm that a locator is never substituted for the clean parent and that old locators cannot restore an earlier scene. Preserve the full scene for matching-instance checks.
- Test clean crops plus normalized region bounds as one treatment, with a locator fallback where needed. Low-detail locators are a separate treatment, not a presumed fix.
- Keep two-face wall features, narrow caps, corners, door gaps and matching-instance coverage explicit. An outline or shadow cannot count as a side face.
- Check unrelated content against the actual parent. The unchanged child that closed a door is a redraw-regression example, not evidence of a shading-control effect.
- Preserve stalled-sequence stopping, failed-image retention, cancellation and explicit retries. Do not increase automatic redraw limits to chase a favorable checker result.

Acceptance: locate the requested target without reproducing marker color or shape; fulfill required wall/rock edits across the declared scope; preserve doors and unrelated elements. Ambiguous checker output remains uncertain, and a satisfied local crop cannot certify the entire scene.

Begin with a dedicated cap of four image calls and twelve text calls, with automatic image follow-ups disabled. Budget any localization within those limits. A whole-sequence experiment requires its own precomputed budget and should wait until the smaller proof is interpretable.

## 5 Review existing evidence and reconcile guide meaning

Start this work in parallel; do not make it a blocker for priorities 1 through 3.

Review in this order:

1. The three disputed correction items in the one replay-eligible review, then the remaining disputed item. Record whether the visible correction is satisfied, unmet or uncertain.
2. The twelve overview-detail interpretation pairs. Judge target identification, explicit locality, matching instances outside the crop and ambiguous-feedback handling.
3. The five complete guide-comparison pairs and the parent/control pairs. Rate style separately from visible direction and unrelated-content changes.
4. The targeted-guide and historical prompt pairs for retained requirements and failure patterns.

The whole queue has 49 items. Partial judgments are useful; they do not silently complete the unreviewed gates. Model preferences and agent observations must remain separate from human ratings.

Build a scoped guide candidate with source coverage:

- Clean SVG-like paths and organic contour variation may be compatible; apply the current precedence of explicit preferences over baseline style before treating this as an unresolved choice.
- Low-profile walls and readable side faces are compatible requirements unless a specific requested geometry makes them conflict. Do not weaken protected wall construction to satisfy a style adjective.
- A ban on purposeless decorative props may allow a deliberate, scoped focal emblem. Confirm the intended exception instead of replacing one blanket rule with another.

Acceptance: retain all active rule sources, qualifiers and protected constraints; explain each actual semantic change; preserve history as a new version. Resolve any remaining equally authoritative style choice with the user before promotion. The 774-character increase is a coverage result, not a demonstrated optimization.

## 6 Introduce cheaper highlight interpretation only where validated

The measured reductions were 22.90 percent of input for low-detail overviews and 7.20 percent for targeted guide context. These are per-call response measurements, not whole-application or dollar savings.

- Use the existing human review first. Separate overview detail from guide-context reduction; do not combine treatments before validating each.
- Preserve high detail when a clean bounded crop is missing, invalid or inadequate. Explicit guide references retain full context.
- Treat full-context fallbacks as controls, not successful reductions. Preserve image and guide provenance in the saved analysis.
- Add representative new cases only for coverage gaps, especially creatures and difficult matching-instance scenes. Do not extrapolate the current scene pilot to those cases.
- Promote only the validated eligibility class, retain a clear fallback and stop promotion for a clear loss of intent or scope.

Acceptance: no clear loss of required intent, qualifiers, locality or matching-instance coverage in the reviewed eligible cases. Unknown judgments remain pending. Report total calls, fallback counts, actual tokens and latency separately; missing image cost remains unavailable.

Keep dual correction checking by default. A conditional-check change requires the eligible disputes to be adjudicated and a separate whole-sequence comparison counting extra redraws and localization, not just omitted detail tokens.

## 7 Test stable context ordering without elevating guide authority

The current guide and master reference occur after changing user text. Testing a more stable prefix is sensible, but the 0.63-percent historical input reduction does not predict the benefit of a new ordering.

- Freeze a new payload version with protected policy first, then stable editable guide/reference context, followed by dynamic controls, corrections, note, brief and parent evidence as appropriate.
- Prefer stable user-role context. Preserve the current precedence of latest user corrections and scoped controls over saved guide preferences. Do not move editable rules into protected authority simply to improve reuse.
- Verify the endpoint's supported cache settings before adding or relocating breakpoints. Current support for one configured breakpoint does not prove support for an arbitrary second one.
- Freeze guide/reference hashes, image details, ordered roles and cache settings. A guide or master-reference change must invalidate the relevant stable identity.
- Compare different valid requests sharing the same guide/master context, not only duplicate submissions. Record observed first-use and reuse behavior; do not label a request cold unless that can be established.
- Use later real production jobs as observation with the existing request ledger; do not mutate production artwork solely to warm a benchmark cache.

Acceptance: all request-authority and reference-role checks pass; old frozen retries still use their original payload; actual input, output, cache-read/write and latency figures are reported. Claim a dollar reduction only when the necessary billing measurements and applicable pricing are established.

## 8 Make controls easier to use before removing them

- Keep existing numeric targets, one-unit buttons, signed offsets, Current/inherit behavior, categorical choices and parent-relative semantics compatible.
- Add optional slight, clear and pronounced shortcuts or coarse adjustment alongside fine control. Explain that these are provisional instruction bands, not measured visual percentages.
- Present a smaller common set with the remaining controls available in an advanced view. Audit actual scope overlap before merging any controls; do not target an arbitrary count.
- Avoid treating texture and ground geometry, shading and light direction, or path cleanliness and organic contour variation as interchangeable.
- If controls are later merged, provide a versioned mapping for saved drafts and old requests, plus an explicit conflict rule. Old frozen jobs must remain reproducible.

Acceptance: both fine and coarse adjustment are usable by mouse and keyboard; inherited resets and negative targets still work; older drawings and drafts preserve their meanings. Paired image review includes unchanged siblings and clean parents. Wording direction alone does not count as visual validation.

## 9 Treat storage migration as a separate controlled change

The copied manifest shrank from 23,330,341 to 11,571,856 bytes. The 381 external payload files retain 8,918,860 bytes of content. This is a 50.4-percent manifest reduction, not the same reduction in all library storage.

- Recheck compatibility on a fresh copy of the selected live library, retain a manifest backup and verify every external payload hash.
- Exercise reopen, learning history, frozen retry data, exports and recovery, including corrupt/missing payloads.
- Measure representative open/save times and memory across repetitions before making performance claims.
- Apply to production only as an explicit migration selection after recovery and copy validation. Keep rollback artifacts.

Acceptance: no lost evidence or images, no backup fallback mistaken for successful reopen, and a verified rollback path. A near-one-megabyte manifest and lower memory are not promised.

## 10 Expand asset workflows after the measured failures are addressed

- Offer tiled walls/paths as an explicit alternative when they match the user's desired deliverable. A seamless texture, a tile sheet and a corrected whole scene must retain their distinct provenance and export behavior.
- Evaluate style-anchor references separately; adding reference images can also add context and cost.
- Define prop-sprite scope and acceptance criteria before implementing it.
- Specify the target Godot version and terrain mode before TileSet export. Use cardinal connection masks as input, then verify corners, junctions, terrain transitions and reimport in the engine; the masks alone do not establish a correct engine resource.

Acceptance: exported assets work in the intended project, preserve material/style and connections, and do not replace a requested scene correction without the user's choice. This remains a separate product milestone, not a prerequisite for reliable feedback learning.

## Roadmap sequence, not a batch assignment

- First dependency chain: launcher, rule resolution, preference-review wiring, score-delta helper, score integration, offline learning-proof preparation, then capped proof execution. Assign each linked work order separately; no agent receives this chain as one implementation task.
- Next roadmap area: correction evidence, one opt-in treatment and its validation, followed by relevant guide decisions and validated highlight savings. Each remains a separate assignment.
- Later roadmap areas: cache-prefix implementation and measurement, then separate control-usability changes.
- Independent lower-priority areas: copy validation before selected storage migration, and one asset action or specification at a time.

For each implemented change, run focused tests for its risks. Run the integrated regression and affected interface suites before release. Every workspace edit, including documentation, requires the desktop and Windows portable build through npm.cmd run package from desktop; wait for success and retain the result. Paid tests need frozen inputs, explicit call caps and preserved failed attempts. Do not retry automatically to obtain a passing run.

Production visual defaults remain full-guide/high-detail highlights and dual correction checks until their own acceptance gates pass. Backend fixes need no fabricated human ratings. Guide promotion, storage migration and new asset routing are separate decisions.

## Evidence

- [Evaluation follow-up](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/evaluation-followup-2026-10-21.md)
- [Measured token and learning evaluation](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/token-usage-feedback-learning-evaluation-2026-10-21.md)
- [Consolidated paid measurements](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/evaluation-summary.json>)
- [Reference-addition and failed duplicate evidence](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/reference-growth-diagnostic.json>)
- [Combined review queue](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/unified-review/review.html>)
- [Existing rule catalogs and origin validation](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/rules.ts)
- [Score-learning validation](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/learning.ts)
- [Generation prompt and precedence](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/prompts.ts)
- [Provider evidence and usage parsing](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/main/provider.ts)
- [Current control bands](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/control-semantics.ts)

The production manifest matched SHA-256 3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd in the measured review. This planning task changes only the new plan and its work-order documents; the two source documents and application behavior are preserved. Work-order status is initially not started; the roadmap and earlier evaluation results do not imply that any future implementation has been completed.

