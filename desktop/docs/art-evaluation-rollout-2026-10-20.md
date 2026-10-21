# Art evaluation and rollout follow-up

Date: 20 October 2026 (America/Sao_Paulo)

The authorized first batch completed 12 image requests and 24 highlight-interpretation requests, with no failed paid attempts and no extra model comparisons, learning calls, or production-library migration. No human scores or verdicts were supplied. The pilots collect evidence; they do not close the visual rollout gates.

## Changes

- Normal highlight analysis now uses a versioned full-guide/high-detail policy. Low-detail overviews and targeted guide context are independent explicit evaluation choices. Both paths use the production request builder, keep clean bounded crops, preserve full-scene/local scope, and save policy and input provenance. Invalid, oversized or unavailable crops retain high-detail overviews.
- Evaluation call budgets are enforced before provider requests, including automatic generations, localization, checks, reviews and failures. A persistent journal records reservations, elapsed times and sanitized response evidence. Successful saved results are hash-verified and reusable; failed/interrupted attempts stop further spending without silent retry. Repetitions have separate identities.
- Shading jobs freeze the selected library's approved guide instead of the bundled guide. Initial-image comparisons freeze zero automatic follow-ups. Explicit whole-sequence configurations retain the production limit and each arm's guide. Canonical usage accounting includes downstream/failed requests and distinguishes unknown measurements.
- Isolated manifest snapshots copy and verify external frozen payloads. Output folders cannot resolve inside the production library. Benchmark Electron runtimes use separate temporary profiles. Legacy benchmark records support rating import/reporting without additional paid execution.
- Blind galleries preserve blank human ratings, validate confirmed imports and keep all judgments outside production learning. Offline review materials retain the guide coverage and saved checker disagreements.

## Frozen inputs and budgets

The production source was `data/library/library.json`, 23,330,341 bytes, SHA-256 `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd`. Both pilots verified that hash after execution. The active global guide was version `537628a3733649fca54cd8feb9945437`, 9,889 characters; the shading guide SHA-256 was `abd2294a4aeb9a5264c6f4c6b16e2637ea4e6b2f88c80f9e85f0af420d1bd449`.

Models remained `gpt-6-luna` and `gpt-image-2.5-sunburst`, with medium-quality PNG generation at 1536 × 1024. Generation retained frozen prompt structure version 3 and existing cache settings. Highlight interpretation used policy version 1 and JSON text output. No seed is available; repeated samples are descriptive evidence. The current supported request options were rechecked against the official [prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching), [images and vision](https://developers.openai.com/api/docs/guides/images-vision) and [image-generation tool](https://developers.openai.com/api/docs/guides/tools-image-generation) documentation.

| Pilot | Image-call cap / used | Text-call cap / used | Recorded response input | Recorded response output | Cache reads | Cache writes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Shading | 12 / 12 | 0 / 0 | 79,917 | 13,570 | 12,067 | 1,097 |
| Highlight overview | 0 / 0 | 24 / 24 | 302,956 | 21,508 | 151,442 | 151,442 |

Cache fields overlap input totals and are not additional tokens. All 36 requests returned response-scope usage. The 12 generation requests returned no image-tool usage, so complete image costs and dollar totals remain unavailable. Text interpretation has no image-generation tool scope. No estimated dollars were invented.

## Highlight results

Six cases, two repetitions and two conditions produced 24 interpretations. Full guide context, crops, scene images, source hashes and original/synthetic feedback were held fixed within each pair. Only the complete scene and locator image detail changed. The clean close-up stayed high detail.

| Overview detail | Calls | Input tokens | Output tokens | Mean elapsed seconds | Clarification responses |
| --- | ---: | ---: | ---: | ---: | ---: |
| High | 12 | 171,062 | 9,872 | 13.92 | 2 |
| Low | 12 | 131,894 | 11,636 | 15.25 | 2 |

Low detail used 39,168 fewer input tokens (22.90%) and 1,764 more output tokens. Total response tokens were 180,934 versus 143,530, a descriptive reduction of 20.67%. Low detail was not faster in this run. These observations do not establish equivalent visual interpretation or a dollar saving.

Agent inspection of the saved response text found that both conditions retained the explicit local restriction in both repetitions and asked for clarification on the synthetic ambiguous case in both repetitions. Matching-instance and wall-side instructions continued to mention scene-wide scope. That wording does not prove every relevant instance was located. Proposed reusable rules also varied; this pilot performed no rule reviews and saved no proposed preference to the guide.

Acceptance was defined before calls: any clear human-identified loss of intent, locality or matching-instance scope blocks rollout; ambiguous/unrated results remain pending. Three scenarios are clearly labeled synthetic test instructions, never user preference evidence. There was no saved creature artwork in the active library, so live creature coverage remains pending. Reduced guide context was not varied by this pilot.

Decision: retain high-detail/full-guide normal behavior. Human verdicts remain blank. A separate targeted-context comparison and representative creature cases remain independent work.

## Shading results

The pilot generated the three configured Marsh, Tundra and Catacombs briefs twice at shading 15 and 60, using the same approved guide and other controls: six pairs, 12 images. Overall style and visible shading depth have separate blank human scales.

Agent visual inspection of all six pair previews suggests the deeper condition generally adds stronger shading to masonry, props or interior edges. Layout, partition orientation, ground brightness and surrounding detail also vary between samples. Some candidates show strong cast shadows or dark surrounds, so apparent direction does not establish style compliance. These are qualitative model observations, not imported human ratings or a six-pair pass result.

Acceptance was defined before generation: a clear reversed direction or blocking geometry/style regression prevents promotion; ties and missing ratings are inconclusive. The pilot does not compare old/new wording, test shading 40 as a baseline, establish parent-relative behavior, or validate every control. Refinements 40→15, 10→15 and unchanged treatment still require a separate matched evaluation.

Decision: keep the current provisional semantic mapping without claiming visual validation or changing numeric controls. Obtain actual direction/style judgments before choosing the next mapping experiment.

## Guide and correction-check review

The guide rendering candidate preserves all 83 active rules and 13 source contributions, with no lost rule text or contribution. Stored text grows from 9,889 to 10,663 characters because of provenance metadata. Image-facing text is 8,173 versus 8,166 characters: seven fewer characters, not a meaningful compression result. No semantic rewrite or live guide change was applied.

The saved correction replay still has 29 unique attempts and 28 complete pairs. Five pairs would skip detail, representing 52,226 recorded detail tokens. Four overview-unmet/detail-satisfied correction items remain disputed; three belong to one eligible review. They are not three independent human-verified errors. Hash-verified parent/result images and both observations were copied into a review packet.

Decision: keep dual correction checks as the default. Review the disputed artwork before deciding whether a separately budgeted whole-sequence experiment is useful. The replay does not measure downstream redraw cost. A dedicated old/new prompt-structure and cache comparison remains pending; cache observations from this shading batch do not isolate prompt-cleanup benefits.

## Local artifacts

All raw requests, reference/crop hashes, sanitized responses, images and paid-call journals remain outside the production library and source commits:

- Shading: [gallery](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/shading-pilot/gallery.html>), [report](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/shading-pilot/report.md>).
- Highlight: [gallery](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/highlight-pilot/gallery.html>), [report](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/highlight-pilot/report.md>).
- Saved checker disputes: [visual review](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/rollout-review/review.html>), [data and guide/replay measurements](<C:/Users/User/Documents/Stronghold Art Evaluations/2026-10-20/rollout-review/review.json>).

## Validation

The focused budget, highlight, rendering/import and migrated-snapshot checks passed. The full suite passed with 151 tests. Scene, creature, terrain, path and wall UI smoke checks passed using mocked providers. Both completed pilot galleries passed their visual/UI checks, retained blank human judgments, and removed temporary test control values. No paid attempt failed or was silently retried. The final desktop/portable packaging run is recorded in the implementation plan's follow-up entry.
