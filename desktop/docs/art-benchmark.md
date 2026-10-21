# Repeated art-direction comparison

Run from `desktop`. `node tools/run-art-benchmark.mjs` prepares an isolated snapshot without API calls in `output/art-benchmark-2026-10-20`. The default configuration covers a focused Catacombs wall refinement and fresh Marsh and Tundra scenes, two repetitions each, using the original and consolidated guides. `--config FILE --output FOLDER` selects another bounded configuration and output folder. Choose an output outside the production library. Migrated frozen-payload files are copied and hash-verified before the isolated manifest is installed.

`node tools/run-art-benchmark.mjs --run-paid --review-paid` generates 12 initial images through the production studio/provider and performs six blind text comparisons. Highlighted refinements also receive two production correction checks. The default configuration freezes zero automatic follow-ups for this single-image comparison and permits at most 12 image calls and 14 text calls in total. Within each guide pair, the frozen guide is the only differing generation input. Execution and blind-label order are balanced. There is no seed control. Calls run serially. Completed PNGs and checks survive restarts; failed or interrupted paid attempts stop for inspection without an automatic retry.

`--growth-paid` tests healthy expansion using a previously saved human-confirmed reference preference and actual historical scored feedback. It requires its own configuration with a sufficient explicit text-call budget; it does not bypass the shared cap. It removes one preference only in the isolated guide, checks addition, repeated save and duplicate-source behavior, then reviews actual historical scores. New generated candidates remain unrated and are never used as invented preference evidence. Legacy runs remain available for human-rating import and reporting, but cannot start additional paid execution.

Open `output/art-benchmark-2026-10-18/gallery.html`, or serve it locally with `node tools/serve-art-benchmark.mjs`. Each candidate has a blank human style score and notes field. Labels hide the guide condition. Inspect native pixels using the zoom button. Draft ratings stay in browser storage; the user must confirm their judgments and export them. Import that export with `node tools/run-art-benchmark.mjs --ratings PATH`. Imports validate run identity, image hashes, unique entries, explicit human confirmation and integer scores from 1 to 10. They update only this benchmark's records. No human scores are prefilled from model judgments.

`node tools/check-art-benchmark.mjs` checks the completed gallery. Temporary synthetic UI control values are cleared and never exported or imported. `summary.json` and `report.md` distinguish objective correction checks, model pair preferences and actual human ratings. Two repetitions are useful for revealing inconsistency, not for asserting statistical superiority. API usage is recorded as returned; no dollar estimate is invented when image usage or billing data is unavailable.

## Phase 5: control direction and style fit

Prepare the offline shading-direction pair from `desktop` with:

```text
node tools/run-art-benchmark.mjs --config tools/art-benchmark-control-direction.config.json --output output/art-benchmark-shading-direction
```

This prepares three fresh scene briefs with two repetitions each: 12 image jobs total. Each matched pair uses the same approved active guide captured from the selected library, scene and other controls; only shading changes (15, flatter than the default baseline, versus 60, deeper). Preparation does not call the provider. The shading configuration permits 12 image calls and zero text calls, so optional model comparisons cannot silently add spending. The completed authorized pilot and its limitations are recorded in [the 20 October evaluation report](art-evaluation-rollout-2026-10-20.md).

After a separately authorized image run, the gallery asks for overall drawing-style fit and visible shading depth on independent scales. The shading scale is 1 = Flatter and 10 = Deeper; rate how clearly the image expresses that property, regardless of preference. The report summarizes each scale separately and counts paired direction results as aligned, tied, reversed or unrated. This small benchmark is descriptive evidence only; wording checks and a handful of images cannot establish visual reliability.

The original library manifest hash is checked after each run. Frozen prompts, clean original and matching detail crops, source image hashes, raw responses, guide snapshots and both checker observations are kept under the isolated library. An uncertain or conflicting rule is held for review; a visual checker disagreement is uncertain. Neither one silently becomes positive training evidence.

## Bounded calls and accounting

`maximum_paid_images` describes initial image jobs; `maximum_paid_image_calls` and `maximum_paid_text_calls` cap every provider request, including follow-ups, localization, checks, reviews and failed attempts. Reservations and sanitized response evidence are written in `calls/` before later parsing/import can fail. Saved successful responses can be reused with matching request hashes. Unknown or failed prior attempts stop new spending; changing budgets or models requires a new run. Reports use the canonical ledger and retain missing usage as unavailable. Cache reads/writes overlap input totals and are never added again. Image-tool costs remain unavailable when the provider does not supply the measurements.

For a whole-sequence experiment, explicitly select the production automatic correction limit of three and budget all possible image/text requests. Each arm's frozen guide is restored before its sequence runs. A checker-policy experiment also needs a dedicated arm adapter; the guide/shading configuration does not validate conditional checks.

## Parent-relative controls and historical prompt structure

`tools/art-benchmark-parent-controls.config.json` prepares two genuine parent-generation jobs at shading 40 and 10. Offline preparation stops there. An authorized `--run-paid` run generates those parents, then freezes four pairs of children from their actual saved revisions: unchanged 40 versus 15, and unchanged 10 versus 15, with two repetitions each. Its cap is ten image calls (two parents plus eight children) and zero text calls. No historical parent metadata is relabeled. Direction summaries use the expected lower/higher condition for each case, and the gallery exposes each clean starting image.

`tools/art-benchmark-prompt-structure.config.json` compares adjacent explicit Git revisions before and after Phase 3 (`eed2927` and `4a869a1`). The runner captures immutable source files and their hashes outside the working tree, verifies the numeric-control contract matches, and uses the historical preparers with the current isolated store and provider. Legacy developer instructions are explicitly frozen. Guides, targets, correction IDs and ordered reference roles/hashes must match within each pair. Current correction checks run in both conditions. This isolates that historical prompt treatment; it does not compare every later composer change. Its cap is twelve image calls and eight correction-check text calls, with no automatic follow-ups or optional blind-model reviews.

Use `--config FILE --output FOLDER` as above. Reports retain per-condition canonical usage, actual cache fields, request elapsed times and frozen text-character/correction-occurrence audits. Character counts exclude image content, captions and wrappers and are not tokenizer estimates. Setup images count toward total billing evidence but are excluded from child-condition totals. All human ratings remain blank until exported from the gallery.

On Windows, the isolated evaluation runtime copies only the encrypted `os_crypt` context needed to read the app's saved encrypted key. `--verify-key` checks that access without a provider request or displaying the key. Normal app sessions are not copied into the runtime.

## Highlight overview detail

Prepare without paid calls:

```text
node tools/run-art-benchmark.mjs --highlight --config tools/highlight-benchmark.config.json --output FOLDER
```

Add `--run-paid` for the configured maximum of 24 interpretation calls and zero image calls. The shared production request builder freezes the complete guide and clean crop in both conditions; only overview/locator detail differs. A separate guide-context experiment can select `axis: "guide"` while retaining identical image detail. Configuration validation rejects mixed treatments. The supplied cases include small props, matching instances, wall sides, and explicitly labeled synthetic local/ambiguous/guide-reference instructions. Synthetic scenarios never become saved user preferences. Creature coverage remains untested by this live configuration.

Normal app highlights use version 1 of the full-guide/high-detail policy. Reduced context and low-detail overviews require explicit isolated opt-in until validated. The analysis run records the chosen policy, guide, image hashes and fallback behavior; a missing or invalid crop always retains high-detail overviews.

`tools/highlight-guide-context.config.json` holds every image and detail setting fixed at high while comparing full versus targeted guide context. It permits 24 text calls and zero image calls. Explicit guide references intentionally fall back to full context; the report records these as unchanged-context controls, not successful reductions. See [the second evaluation batch](art-evaluation-batch-2-2026-10-20.md) for the completed runs and representative storage profile.

Open `FOLDER/gallery.html`, or serve it with `node tools/serve-art-benchmark.mjs FOLDER`. Human verdicts start blank; export requires confirmation. Import with the same preparation command plus `--ratings FILE`; imports validate run identity, frozen-input hashes, uniqueness and human confirmation. Run `node tools/check-highlight-benchmark.mjs FOLDER` for a gallery smoke check that clears its temporary control value and records no human judgments.

## Offline rollout review

```text
npx.cmd tsx tools/prepare-rollout-review.ts --source LIBRARY/library.json --out FOLDER
```

This reads the manifest directly, prepares the guide candidate/coverage and correction replay, and copies hash-verified parent/result images for saved overview-unmet/detail-satisfied disagreements. `review.html` retains both model observations beside the original evidence and leaves human verdicts unknown. It makes no provider calls, guide changes or live migration.
