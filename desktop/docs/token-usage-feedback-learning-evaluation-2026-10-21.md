# Token usage and feedback learning evaluation

Date: 21 October 2026, America/Sao_Paulo.

This report evaluates the current Stronghold Art Studio working tree through regression tests, interface checks, historical accounting and storage reports, and paid API evaluations. It distinguishes successful execution, correct learning behavior, model judgments, and human preferences that remain unmeasured.

## Main findings

- All 159 regression tests passed with no failures, skipped tests or cancellations.
- All five interface suites passed after an unchanged scene-suite rerun and a correction to outdated creature-preview assertions.
- Paid requests reserved: 46 images and 76 text calls. Returned PNGs: 45, including 2 starting images. Interrupted requests with unknown billing: 1. Recorded provider failures: 0.
- Recorded response usage: 1,201,023 input tokens and 109,904 output tokens. Image-tool measurements are incomplete, so a complete dollar total is unavailable.
- Paid learning exposed unsupported-preference evidence and an incorrectly stated rule origin; validators blocked both updates. A highlight positive control was inconclusive. Passing the mocked regressions did not establish reliable live learning.
- Final production manifest verification: unchanged. Experiments did not promote generated artwork or alter production guides.
- Human visual ratings remain blank. Token reductions and completed model calls do not establish a visual quality win.

## Automated and offline checks

| Area | Result | Notes |
| --- | --- | --- |
| Regression tests | 159 passed | Usage deduplication, missing measurements, provider evidence, learning history, rule gates, retries, cancellation, corrections, frozen storage, controls and asset workflows |
| Scene interface | Passed on unchanged rerun | First attempt timed out on Generate refinement at smoke.mjs line 590; the complete rerun passed without modifying that test or product behavior |
| Creature interface | Passed after test correction | Updated expectations for accessible image-container labels and PNG eye previews; verified real loaded images |
| Terrain interface | Passed | Extraction, wrong-size recovery, repeat edges, export and persistence |
| Path interface | Passed | Transparency, cardinal connections, export and persistence |
| Wall interface | Passed | Wall geometry, transparency, matching ports, export and persistence |
| App build | Passed | TypeScript validation and production build |
| Windows portable packaging | Passed before report creation | The mandatory final rebuild follows this report |
| Review galleries | Passed | Five complete galleries and the partial eleven-image gallery; human ratings remain blank |
| Usage baseline | Passed | 386 historical request records, source hash verified |
| Rule coverage | Passed | 83 active rules and 13 learned-source contributions preserved |
| Conditional replay | Passed as analysis | 29 unique saved reviews; five potentially skippable detail calls |
| Copied storage profile | Passed | 381 verified payloads; migrated copy reopens and saves |
| Saved disagreement review | Passed as preparation | Four disputed items retained; three in one replay-eligible review |

The initial UI failures remain in the evidence. The scene timeout appears intermittent; a passing rerun does not prove it cannot recur. The creature fix changes the test harness to match the existing preview implementation. Unrelated uncommitted work was preserved.

## Paid execution and accounting

The combined announced ceiling was 46 image calls and 96 text calls. Each pilot reserves attempts before sending, saves sanitized evidence and usage, and retains successful responses with hashes. No failed or interrupted paid request was silently retried.

Configured models were gpt-6-luna for text and gpt-image-2.5-sunburst for images, with medium-quality PNG output requested at 1536 by 1024. The current prompt structure is version 3; the historical comparison explicitly freezes its earlier and later preparers. No seed control is available.

Highlight pilots ran serially first. The independent image pilots and supplemental learning checks later overlapped on separate library copies; each individual pilot still submitted its calls serially. Their timing is therefore descriptive and includes machine load, provider variability and cache effects.

| Evaluation | Image calls | Text calls | Input tokens | Output tokens | Cache reads | Cache writes | Unknown attempts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Highlight overview detail | 0 | 24 | 302,956 | 19,650 | 151,442 | 151,442 | 0 |
| Highlight guide context | 0 | 24 | 329,814 | 18,620 | 267,646 | 62,096 | 0 |
| Guide comparison and reference learning | 12 | 15 | 160,635 | 28,908 | 29,281 | 52,517 | 1 |
| Historical prompt structure | 12 | 8 | 156,640 | 16,416 | 35,341 | 55,401 | 0 |
| Fresh shading direction | 12 | 0 | 78,919 | 12,591 | 13,164 | 0 | 0 |
| Parent relative shading | 10 | 0 | 77,873 | 8,308 | 9,873 | 1,097 | 0 |
| Historical feedback learning | 0 | 5 | 94,186 | 5,411 | 0 | 94,171 | 0 |
| Total | 46 | 76 | 1,201,023 | 109,904 | 506,747 | 416,724 | 1 |

Cache reads and writes overlap input totals and must not be added as extra tokens. Missing usage is unavailable, not zero. Response usage is separate from image-generation tool usage; neither these records nor historical cost estimates constitute a complete invoice.

### Interrupted image request

The initial launcher used a PowerShell setting that treated an Electron network-service diagnostic as a terminating error. One original-guide wall request was reserved, but no response or PNG was preserved. Its possible charge remains unknown. I retained that journal, counted its reservation, and did not resubmit it.

An isolated continuation processed the other eleven already frozen jobs using a separate journal and an eleven-image limit. The incomplete first wall pair was excluded from blind comparison. The guide comparison is therefore incomplete and cannot be presented as a full twelve-image experiment. Continuation changes affect only the evaluation runner, not production code or prepared prompts.

## Highlight interpretation measurements

### Overview detail

Six cases repeat twice per condition: small props, matching instances, an explicitly local edit, ambiguous feedback, an explicit guide reference and two-sided walls. Synthetic instructions are labeled test scenarios and do not become user preferences.

| Condition | Calls | Input | Output | Cache reads | Cache writes | Mean seconds | Clarifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| high | 12 | 171,062 | 9,800 | 85,513 | 85,513 | 13.42 | 2 |
| low | 12 | 131,894 | 9,850 | 65,929 | 65,929 | 13.25 | 2 |

low reduced input tokens by 22.90% and total response tokens by 21.63% in this sample.

### Guide context

Six cases repeat twice per condition: small props, matching instances, an explicitly local edit, ambiguous feedback, an explicit guide reference and two-sided walls. Synthetic instructions are labeled test scenarios and do not become user preferences.

| Condition | Calls | Input | Output | Cache reads | Cache writes | Mean seconds | Clarifications |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| full | 12 | 171,062 | 8,701 | 171,026 | 0 | 11.25 | 2 |
| targeted | 12 | 158,752 | 9,919 | 96,620 | 62,096 | 12.42 | 2 |

targeted reduced input tokens by 7.20% and total response tokens by 6.17% in this sample.

Both overview conditions requested clarification in both ambiguous repetitions and retained matching-instance or explicitly local scope in their wording. A high-detail local response described a cluster instead of a single prop. Guide-context responses varied between a cluster, one vessel and two vessels while preserving the local restriction. These descriptions need comparison against the source crop; wording alone does not establish that all relevant instances were found.

Ten targeted-context calls reduced context; the two explicit-guide-reference calls retained the full guide and are fallback controls. Targeted context was slightly slower here. Neither reduced context nor low-detail overview is promoted to the production default.

## Feedback learning results

### Historical score and highlight checks

The supplemental evaluation runs the historical Catacombs and Graveyard scenarios plus withheld-rule, repeated-feedback and already-covered highlight scenarios through the current production Studio and bounded provider. It avoids rerunning the legacy unbounded paid comparison script.

| Scene | Actual saved score | Outcome | New guide versions | Assessment |
| --- | ---: | --- | ---: | --- |
| Catacombs | None | validated_rehearsal | 0 | Validated |
| Graveyard | 7/10 | failed | 0 | Failed |

Catacombs has no saved accepted score. An initial preflight incorrectly required one and stopped before any API call. The corrected run uses an unapplied rehearsal with no final choice or invented score; it returned no_change and validated.

Graveyard has a real saved 7/10 score. Its model returned ten learned-preference bullets but supplied evidence for only the changed rock-texture bullet. Nine other bullets were not eligible as unchanged managed score preferences and lacked evidence. The validator rejected the response with “The style review added a preference without supporting image evidence.” The guide remained unchanged. This exposes a prompt/output reliability issue while demonstrating that the validation safeguard held.

| Highlight scenario | New guide versions | Analysis | Learning | Expected positive control |
| --- | ---: | --- | --- | --- |
| withheld-rule | 0 | ready | completed_no_change | Not demonstrated |
| repeat-same-feedback | 0 | ready | completed_no_change | No-change check passed |
| already-covered | 0 | ready | completed_no_change | No-change check passed |

Repeated and already-covered feedback did not grow the guide. The withheld-rule case also returned no global proposal, so it did not exercise a live novelty gate or demonstrate addition. The fixture removes a specific no-glow sentence while retaining general even-illumination requirements; it is an inconclusive positive control, not sufficient evidence of underlearning.

### Confirmed reference expansion

The original growth fixture failed locally before learning calls because its current section reader ignores legacy paragraph preferences. The test harness now compares the exact saved source block, including the same source-session identity, against the confirmed proposal. No evidence requirement was relaxed.

Saved records show 1 new guide version on first save. The repeated-save assertions passed with 0 new versions and 0 extra requests.

The second source created 0 guide versions, but the check did not complete: The reusable preference check did not cite an exact current rule from its stated origin.

The first duplicate candidate correctly cited an existing editable preference. The second cited the exact pool/grid sentence but labeled it protected_policy; that sentence belongs to the editable guide. The origin validator rejected the response. The duplicate remains ready for explicit review, and no guide update was committed. Four paid gate requests are retained. This is a live gate-output reliability failure, not a successful duplicate test.

The growth suite therefore has no completed growth_checks record, and its later scored-learning stage was not reached. Historical scored learning was independently exercised by the supplemental Graveyard test described above. No failed paid response was automatically retried.

## Image and prompt comparisons

| Pilot | Candidate PNGs | Starting PNGs | Blind model comparisons | Correction-review outcomes |
| --- | ---: | ---: | ---: | --- |
| Guide comparison and reference learning | 11/12 | 0 | 5 | 3 needs_changes |
| Historical prompt structure | 12/12 | 0 | 0 | 4 needs_changes |
| Fresh shading direction | 12/12 | 0 | 0 | No highlighted corrections |
| Parent relative shading | 8/8 | 2 | 0 | No highlighted corrections |

The historical prompt comparison captures adjacent Git preparers and verifies matching numeric-control semantics, guides, targets, correction IDs and ordered reference hashes. Its usage includes production correction checks. The parent pilot generates genuine parents at shading 40 and 10, then compares unchanged children with children at 15. No historical parent is relabeled.

| Prompt treatment | Image calls | Text calls | Input | Output | Cache reads | Cache writes | Mean request seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| legacy | 6 | 4 | 78,566 | 8,054 | 17,285 | 43,927 | 27.90 |
| structured | 6 | 4 | 78,074 | 8,362 | 18,056 | 11,474 | 32.80 |

Structured requests used 0.63% fewer input tokens and 0.21% fewer total response tokens in this sample, including checks. Latency, cache warmth and image-dependent review output prevent assigning all differences to prompt cleanup.

Blind model pair preferences in the incomplete guide comparison: {"consolidated":3,"original":2}. These are model judgments, not user scores.

I inspected the first fresh-Marsh shading pair, the first 40-to-15 parent pair, and the first 10-to-15 parent pair with its clean starting image. The 40-to-15 adjustment looks flatter. The fresh pair also changes layout and vegetation. In the 10-parent pair, the unchanged child adds a closed door where the actual parent has an open frame; the adjusted child retains the opening. These are limited agent observations, not recorded human verdicts, and demonstrate unrelated redraw variability.

I also inspected both completed wall candidates in repetition two and their clean parent. The original-guide candidate appears to include a thin amber rectangular locator outline along the left wall, absent from the clean parent and consolidated candidate. This is a potential reference-marker leak to inspect alongside the failed wall correction, not evidence of a general guide advantage.

Both control galleries keep style fit and visible shading on independent blank human scales. No new candidate received an invented score or Keep decision. Two repetitions per case, no seed control, incomplete guide pairing and limited preview inspection preclude broad visual reliability or superiority claims.

## Historical accounting and offline findings

The unchanged production source contains 386 identified requests: 95 image generations, 93 highlight analyses, 58 correction assessments, 2 wall-localization requests, 22 score-learning requests, 1 practice-learning request, 29 reusable-rule checks, 4 historical guide proposals and 82 reference discussions. Recorded response totals are 3,381,863 input and 321,525 output tokens. Nine requests lack response usage and all 95 image requests lack image-tool usage. Historical estimates are preserved but cannot establish complete spend.

Rule rendering preserves all 83 active rules and all 13 learned-source contributions, with no lost rule texts. There are no exact duplicate lines to remove. The candidate grows from 9,889 to 10,663 characters, an increase of 774, so this source does not demonstrate guide shortening from consolidation.

Conditional replay includes 29 unique reviews and 28 complete overview/detail pairs. Five eligible detail calls account for 46,413 input plus 5,813 output tokens, or 52,226 recorded response tokens. Eight correction items disagree, including four overview-unmet/detail-satisfied items. One replay-eligible disputed review covers three items. Wall-construction targets retain detail checks. These observations cannot establish which checker was correct or whole-sequence redraw cost.

The copied storage profile externalized 381 payloads totaling 8,918,860 bytes. The manifest decreased from 23,330,341 to 11,571,856 bytes, a 50.4% reduction. Reopen and save retained the verified storage format and rollback data. Payload content remains elsewhere in the copied library; this is not a 50.4% reduction of all artwork storage. The production library was not migrated.

One-run open/reopen measurements were 337.48 and 320.49 ms; no-op saves were 518.15 and 309.98 ms. They do not establish durable speed or memory improvements.

## Considerations and recommended next work

1. Clarify the score-learning prompt contract. Explicitly identify the previous managed score-preference bullets the model may retain without new evidence, and distinguish them from reference, highlight and base-guide rules. Keep the evidence validator strict.
2. Improve rule-origin selection in gate outputs while keeping exact quote and origin validation strict. Replace the overlapping highlight positive control with a clearly absent, historically confirmed preference; verify that it actually exercises the novelty gate.
3. Retain normal full-guide, high-detail highlight behavior. Input savings are measured, but subject descriptions vary and human intent judgments are still missing.
4. Retain dual correction checks until saved disputes and a controlled whole-sequence experiment are reviewed. Historical detail-token savings do not establish net savings after possible extra redraws.
5. Review the generated art with separate style, correction and control-direction criteria. A model preference, successful API request or darker image is not proof of the user's preferred style or a correctly isolated control.
6. Keep unchanged redraw controls. The door change shows that unrelated content can vary even when a slider request is unchanged.
7. Improve the launcher so routine Electron diagnostics cannot terminate a paid run. Continue counting ambiguous sends and retain explicit review before any resubmission.
8. Track the intermittent scene-test click timeout and keep preview assertions aligned with accessible names and actual asset types.
9. Use the verified copied storage result for a separate migration decision. Avoid promising lower total storage, faster startup or lower memory from this single profile.
10. Treat broader live creature interpretation and whole-sequence conditional-check comparisons as still untested. No production default, guide promotion or storage migration follows automatically from these evaluations.

## Evidence and reproducibility

Tested working-tree base commit: c2c388135dfc1d40bfe1f6e0c3840356ef103fc3. Pre-existing uncommitted changes were included. Source and documentation edits for this task are the creature smoke-test assertion correction, the benchmark fixture's legacy-paragraph verification, and this new report. Production application behavior was not changed.

Production source SHA-256: `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd`. Final hash: `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd`.

Evidence root: `C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221`. It retains frozen configurations, isolated libraries, prompts, reference hashes, sanitized responses, reservations, usage, generated PNGs, galleries and logs.

- [Highlight overview detail](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/highlight-overview/gallery.html>)
- [Highlight guide context](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/highlight-guide-context/gallery.html>)
- [Guide comparison and reference learning](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/art-learning/gallery.html>)
- [Historical prompt structure](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/prompt-structure/gallery.html>)
- [Fresh shading direction](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/shading-direction/gallery.html>)
- [Parent relative shading](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/parent-controls/gallery.html>)
- [Historical feedback learning](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/feedback-learning-verified/report.json>)
- [Consolidated measurements and saved outcomes](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/evaluation-summary.json>)
- [Combined review of 49 comparison pairs and disputed items](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/unified-review/review.html>)
- [Final complete regression run](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/final-regressions.log>)
- [Partial reference-growth evidence and failed duplicate gate](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/reference-growth-diagnostic.json>)
- [Offline reports and initial UI attempts](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/offline-run-status.json>)
- [Regression results and successful UI reruns](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/additional-validation.json>)
- [Verified copied storage profile](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/storage-profile/frozen-payload-profile.md>)
- [Interrupted-run continuation log](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/art-learning-continuation.log>)

Desktop and Windows portable packaging succeeded before this report was saved. The required rebuild runs again after this Markdown file is saved; its final status is reported at task completion and retained in the [packaging log](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-21/token-feedback-full-143221/packaging.log>). [Portable executable](<C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/release/Stronghold-Art-Studio-Next.exe>).
