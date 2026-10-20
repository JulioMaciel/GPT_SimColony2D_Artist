# Repeated art-direction comparison

Run from `desktop`. `node tools/run-art-benchmark.mjs` prepares an isolated snapshot without API calls. The default configuration covers a focused Catacombs wall refinement and fresh Marsh and Tundra scenes, two repetitions each, using the original and consolidated guides. `--config FILE --output FOLDER` selects another bounded configuration and output folder. The runner caps a benchmark at 12 images.

`node tools/run-art-benchmark.mjs --run-paid --review-paid` generates the 12 images through the production studio/provider and performs six blind text comparisons. Highlighted refinements also receive two independent production correction checks. Within each pair, the frozen guide is the only differing generation input. Execution and blind-label order are balanced. There is no seed control. Completed PNGs and checks survive restarts; ambiguous unpaid/saved-response states stop for explicit inspection rather than silently retrying a billed call.

`node tools/run-art-benchmark.mjs --growth-paid` tests healthy expansion using a previously saved human-confirmed reference preference and actual historical scored feedback. It removes one preference only in the isolated guide, checks addition, repeated save and duplicate-source behavior, then reviews actual historical scores. New generated candidates remain unrated and are never used as invented preference evidence.

Open `output/art-benchmark-2026-10-18/gallery.html`, or serve it locally with `node tools/serve-art-benchmark.mjs`. Each candidate has a blank human style score and notes field. Labels hide the guide condition. Inspect native pixels using the zoom button. Draft ratings stay in browser storage; the user must confirm their judgments and export them. Import that export with `node tools/run-art-benchmark.mjs --ratings PATH`. Imports validate run identity, image hashes, unique entries, explicit human confirmation and integer scores from 1 to 10. They update only this benchmark's records. No human scores are prefilled from model judgments.

`node tools/check-art-benchmark.mjs` checks the completed gallery. Temporary synthetic UI control values are cleared and never exported or imported. `summary.json` and `report.md` distinguish objective correction checks, model pair preferences and actual human ratings. Two repetitions are useful for revealing inconsistency, not for asserting statistical superiority. API usage is recorded as returned; no dollar estimate is invented when image usage or billing data is unavailable.

## Phase 5: control direction and style fit

Prepare the offline shading-direction pair from `desktop` with:

```text
node tools/run-art-benchmark.mjs --config tools/art-benchmark-control-direction.config.json --output output/art-benchmark-shading-direction
```

This prepares three fresh scene briefs with two repetitions each: 12 image jobs total. Each matched pair uses the same guide, scene and other controls; only shading changes (15, flatter than the default baseline, versus 60, deeper). Preparation does not call the provider. Image generation and any model reviews are separate paid actions and have not been run for this configuration.

After a separately authorized image run, the gallery asks for overall drawing-style fit and visible shading depth on independent scales. The shading scale is 1 = Flatter and 10 = Deeper; rate how clearly the image expresses that property, regardless of preference. The report summarizes each scale separately and counts paired direction results as aligned, tied, reversed or unrated. This small benchmark is descriptive evidence only; wording checks and a handful of images cannot establish visual reliability.

The original library manifest hash is checked after each run. Frozen prompts, clean original and matching detail crops, source image hashes, raw responses, guide snapshots and both checker observations are kept under the isolated library. An uncertain or conflicting rule is held for review; a visual checker disagreement is uncertain. Neither one silently becomes positive training evidence.
