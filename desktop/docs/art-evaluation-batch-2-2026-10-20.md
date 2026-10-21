# Art evaluation: second batch

Date: 20 October 2026 (America/Sao_Paulo; execution continued into 21 October UTC).

This authorized batch extends the first evaluation with parent-relative controls, a controlled historical prompt comparison, reduced guide context and representative copied-library storage profiling. Human ratings remain blank, and no generated image becomes a Keep or preference source. Production defaults and the live library format remain unchanged.

## Boundaries and provenance

The announced cap was 22 image calls and 32 text calls: ten parent/control images, twelve prompt-comparison images, 24 highlight interpretations and at most eight correction checks. No optional model comparisons, learning calls or automatic redraws were enabled. Failed or ambiguous paid attempts stop further requests; completed evidence is retained rather than silently regenerated.

The source manifest remains 23,330,341 bytes with SHA-256 `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd`. Each run reads the source directly and opens only its own copy through the store. The approved global guide is `537628a3733649fca54cd8feb9945437`, SHA-256 `abd2294a4aeb9a5264c6f4c6b16e2637ea4e6b2f88c80f9e85f0af420d1bd449`; its image-facing rendering has 8,173 characters. Models are `gpt-6-luna` and `gpt-image-2.5-sunburst`, with medium PNG generation at 1536 × 1024. Frozen input, guide, parent, reference and crop hashes are retained with each run.

Execution completed all 54 requests with no failed paid attempts: 22 image calls and 32 text calls. All returned response-scope usage; all 22 generation requests omitted image-tool usage. Cache fields overlap input tokens and are never added again. Missing image-tool usage prevents a complete dollar comparison. No seed control or statistical guarantee is available from these small repeated samples.

| Pilot | Image cap / used | Text cap / used | Input tokens | Output tokens | Cache reads | Cache writes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Parent controls, including setup | 10 / 10 | 0 / 0 | 77,537 | 7,936 | 9,873 | 1,097 |
| Historical prompt structure | 12 / 12 | 8 / 8 | 156,875 | 16,924 | 35,341 | 55,401 |
| Guide context | 0 / 0 | 24 / 24 | 329,814 | 19,905 | 182,133 | 147,609 |

## Reduced guide context

The six highlight scenarios repeat twice per condition, with identical high-detail images, clean crops and feedback. Full versus targeted guide context is the only varying setting. The synthetic local, ambiguous and guide-reference instructions remain labeled test cases.

| Context | Calls | Input tokens | Output tokens | Cache reads | Cache writes | Mean seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Full | 12 | 171,062 | 10,791 | 85,513 | 85,513 | 16.67 |
| Targeted | 12 | 158,752 | 9,114 | 96,620 | 62,096 | 13.75 |

Input tokens fell by 12,310 (7.20%); total response tokens fell from 181,853 to 167,866 (7.69%). This run was faster with targeted context, unlike the first batch's low-detail overview comparison. These are descriptive observations, not dollar or quality guarantees. Ten targeted requests reduced context; the two explicit guide-reference requests correctly retained the full guide and are unchanged-context controls.

Agent inspection found that both conditions asked for clarification on both ambiguous repetitions and retained scene-wide matching and explicit local restrictions in their wording. There were meaningful interpretation differences: the full-context small-prop responses suggested removing purposeless filler, while targeted responses emphasized refining existing props; one targeted local response described a vessel cluster where the full response described one pot. Those differences need human inspection against the source. Wording alone cannot establish matching-instance coverage, and no live creature case was available.

Acceptance was fixed before execution: any clear loss of intent or scope blocks promotion; unknown or uncertain judgments remain pending. Decision: retain full-guide/high-detail normal behavior.

## Parent-relative shading

Two genuine parents were generated from recorded shading requests of 40 and 10. Each then produced two repetitions of an unchanged child and a child at 15: four pairs, eight child images, ten image calls including setup. Every pair shares its actual parent pixels, guide, other controls and reference roles. The requested parent number records generation intent, not measured pixel shading. No existing parent was relabeled to manufacture a baseline.

Direction expectations differ by case: 40→15 should flatten; 10→15 should deepen. The unchanged child provides a redraw control, and its frozen request contains no cumulative shading instruction. Reports classify each case using its own direction ordering. Overall style and visible shading depth have separate human scales.

Agent inspection of the four previews suggests clearer flattening in the 40→15 samples, while differences for 10→15 are subtle and also involve ground/material rendering. These observations are not human ratings or a passed direction test. Any clear reversal or blocking regression prevents promotion; ties and missing judgments are inconclusive. The current semantic mapping remains provisional, and other control axes remain untested.

## Historical prompt structure

The comparison uses adjacent Git revisions `eed292729ef9e104f2f48637d1a87fa29b3ac737` and `4a869a1d7115d38c30f3dc651abaff2b1803b87c`, immediately before and after Phase 3. Immutable captured source files and per-file hashes remain in the run's `composers/` directory. The numeric-control contract is identical, avoiding a comparison confounded by the later semantic-control implementation.

Both historical preparers use the current isolated store and provider runner. Legacy developer instructions are explicitly frozen; structured requests retain their v3 developer/user/check/cache payloads. The current checking engine preserves the corresponding legacy or frozen request layout. Two fresh briefs and one real rock-texture correction repeat twice, producing six pairs. Guides, targets, correction IDs and ordered reference roles/hashes match within each pair. This tests the historical Phase 3 treatment, not every subsequent composer change.

The report records exact text-character counts, correction-instruction occurrences, reference roles, actual API usage, cache fields and request elapsed time. Character counts exclude images, captions and wrappers and are not tokenizer counts. Actual correction outcomes and artwork quality must be reviewed separately from this structural audit. Human visual judgments remain pending; no prompt or cache change is promoted by the pilot alone.

| Request structure | Images / checks | Input tokens | Output tokens | Cache reads | Cache writes | Mean request seconds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Legacy | 6 / 4 | 79,561 | 9,167 | 17,285 | 43,927 | 29.90 |
| Structured | 6 / 4 | 77,314 | 7,757 | 18,056 | 11,474 | 27.60 |

Structured requests used 2.82% fewer input tokens and 4.12% fewer total response tokens across this sample, including checks. Actual cache reads/writes were returned, but scheduling, cache warmth, image-dependent checks and output variability prevent assigning all differences to cleanup. Fresh-scene text grew by 576 characters; rock-refinement text fell from 25,815 to 22,887 characters, with the exact correction instruction appearing twice versus once. A rewrite is not uniformly shorter.

Both versions received `needs_changes` in both rock repetitions; all eight model observations judged the full-image correction unmet. Some overview/detail observations disagreed about visible local change even while agreeing about incomplete scope. Agent inspection of all six pair previews found substantial layout/prop variability in fresh scenes and subtle rock differences in refinements. Neither the model checks nor those agent observations establish human style preference or a quality win. The evidence supports preserved frozen roles and measured request usage; it does not show that the prompt rewrite solved matching-rock coverage.

## Representative storage profile and fix

Profiling the real library on a separate copy uncovered a defect: validation rejected externalized large learning-session messages/requests on reopen, causing recovery from the inline backup. The initial diagnostic profile is explicitly superseded and retained. Fixed validation accepts verified JSON array references, checks decoded array shape, and still rejects invalid in-memory edits. A regression test covers migration, reopen, save without recovery, and a hash-valid payload with the wrong shape. The profiler now fails if reopen falls back to the old format.

The verified rerun externalized 381 fields into 381 hash-verified files totaling 8,918,860 bytes. The manifest shrank from 23,330,341 to 11,571,856 bytes: 11,758,485 fewer bytes (50.4%), exceeding the configured 20% target. The original pre-migration manifest remains in the copy for recovery. These files reorganize existing content; they do not eliminate all bytes from the complete library.

One-run measurements were 339.42 versus 420.15 ms to open/reopen and 3,553.87 versus 1,419.10 ms for a no-op save. Memory snapshots increased in this process; neither memory reduction nor faster opening is established. No live migration was applied. The evidence supports the copied storage-size target and fixes an actual compatibility failure.

## Artifacts and remaining decisions

All durable data is under `C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/`:

- Parent controls: [blind gallery](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/parent-controls/gallery.html>), [measurements](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/parent-controls/report.md>).
- Prompt structure: [blind gallery](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/prompt-structure/gallery.html>), [measurements](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/prompt-structure/report.md>).
- Guide context: [interpretation gallery](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/guide-context/gallery.html>), [measurements](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/guide-context/report.md>).
- Storage: [verified profile](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/storage-profile-verified/frozen-payload-profile.md>), [full JSON](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/batch-2/storage-profile-verified/frozen-payload-profile.json>).

Remaining decisions are explicit: human art/intent ratings; broader creature and control coverage; style validation before a semantic guide rewrite; and a dedicated whole-sequence conditional-check comparison after reviewing the saved checker disputes. Dual checks remain the normal policy. The current batch freezes zero automatic redraws and therefore cannot establish whole-sequence cost. Production-library migration remains a separate selection. Separate future work listed in the plan is not implicitly implemented by these evaluations.

## Validation

The full suite passed with 155 tests; focused historical-preparation, parent-direction, highlight and payload-recovery checks passed. Scene, creature, terrain, path and wall UI suites passed with mocked providers. All three completed galleries passed image loading, blank human judgments, draft persistence and confirmation checks; temporary UI values were cleared. Source hashes were unchanged after all runs. The isolated saved-key access check made no provider request and displayed no key. Initial preparation/profile failures occurred before paid requests or only on copied storage; no paid request was silently retried.

The final required `npm.cmd run package` runs after the last workspace edit and must succeed before this work is finished. Its output is `desktop/release/Stronghold-Art-Studio-Next.exe`; the actual result is reported with the task completion.
