# Feudal Village enlarged wall diagnostic — 19 October 2026

## Outcome

Two paid image requests compared the same enlarged wall area with the same brief, image model, quality and edit action. Supplying the intended wall geometry directly in the edit canvas produced a promising local result: two masonry faces around a separate narrow cap. A short brief applied to the original wall produced three largely coplanar stone columns instead.

This is evidence for a local construction-and-replacement workflow. It is **not** a general automatic workflow fix or a completed Feudal Village revision. Only one straight mid-wall section was tested, once per condition. Corners, endpoints, doors, matching walls and repeatability remain untested. User visual acceptance is still pending. No application generation behavior changed in this diagnostic.

## Controlled setup

- Source: version 8, revision `f95143a40fcf4120853c14210ff46a37`.
- Native crop: x=128, y=576, width=128, height=192 pixels, around the west wall of the lower-left house.
- Request size: 1024 × 1536, an eightfold enlargement with the same aspect ratio.
- App integration: the existing `OpenAIProvider`, Responses model `gpt-6-luna`, image model `gpt-image-2.5-sunburst`, action `edit`, quality `medium`.
- Both requests used exactly the same short prompt. General scene guides, accumulated feedback, separate defect references and single-front-face/low-profile constraints were excluded from both.
- Condition A (`plain`): enlarged original crop.
- Condition B (`seeded`): the same crop with an in-place, code-drawn wall construction. Its 216-pixel width contains a 78-pixel left face, 60-pixel cap and 78-pixel right face, with course lines turning at the plane boundaries.

Because these are stochastic single samples, the comparison supports the approach but does not establish a success rate or isolate every cause. Both conditions changed prompt/context and scale relative to prior full-scene attempts; only the in-place scaffold differs between A and B.

## Visual and automated assessment

| Check | A: short brief on old wall | B: in-place construction |
| --- | --- | --- |
| Agent visual inspection, enlarged | Three stone columns, weak plane distinction; unmet | Cap and two side faces retain the supplied construction; provisional local success |
| Agent visual inspection, native gameplay size | Stone columns remain flat-looking; unmet | Three surfaces remain distinguishable; provisional local success |
| Initial feature checklist without construction image | Accepted all features | Accepted all features |
| Anonymous A/B comparison with construction image | Unmet at both sizes | Satisfied at both sizes |

The first diagnostic checker accepted three strips as three structural planes. Its observations remain saved, including this false-positive disagreement with agent inspection. The comparative checker was given the construction image and explicit criteria distinguishing coplanar columns from wall-height faces; it agreed with agent inspection. This supplemental result does not demonstrate that all future automated checks are reliable. The production workflow already supplies a construction reference; the diagnostic's initial reference-free check is not an exact reproduction of production review.

## Scene replacement proof

Both candidates were reduced to native size, and only the 30 × 192 wall rectangle at x=176, y=576 was copied into an isolated parent snapshot. Pixel comparison confirmed **zero changed pixels outside that rectangle**. The full-scene previews intentionally replace only this mid-wall section, so transitions into the untouched wall above and below are visible. They are evidence for placement and pixel preservation, not finished scene artwork.

The active library manifest's SHA-256 remains `2cc4abaa4f28d99aec857179accac4b27251b36a4b5dea45ac507b10e4fb8375`; the scene still has eight versions. No generated crop or preview was imported into the user's active scene.

## Saved evidence

All files are under `desktop/output/feudal-wall-crop-tests-2026-10-19/`:

- `comparison.png`: original and both candidates, enlarged and at native size.
- `plain-output.png`, `seeded-output.png`: actual generated images, before reduction.
- `plain-input.png`, `seeded-input.png`, `seeded-input.svg`: frozen input crops and scaffold source.
- `plain-scene-proof.png`, `seeded-scene-proof.png`, `composition.json`: isolated placement proofs and pixel checks.
- `experiment.json`: source hashes, crop coordinates, model settings and input/prompt hashes.
- `generation-prompt.txt`: exact common request prompt. Each generation JSON also saves its provider-rewritten prompt.
- `plain.json`, `seeded.json`: generation response IDs and reported usage.
- `plain-review.json`, `seeded-review.json`, `comparison-review.json`: all three paid text reviews, including the initial false positive.
- `review-prompt.txt`, `comparison-review-prompt.txt`: exact checker prompts.

Total paid requests: **two image generations and three text-only reviews**. No automatic image retries were used. Reported usage is saved without estimating a dollar charge from incomplete image usage fields. One review startup failed locally before contacting the provider after a storage-isolation experiment; the completed review used the app's original credential context.

## Recommended application change

For repeated geometry failures, escalate to an enlarged local repair with the required construction embedded in the working canvas. Compare the generated result with the construction at both enlarged and native size, then composite only the accepted wall footprint. Handle corners, intersections, endpoints and doors explicitly before applying the approach image-wide. If generation cannot preserve a required construction, retain app-controlled geometry and constrain AI to its material treatment.

The diagnostic helper is `tools/test-feudal-wall-crop.cjs` with its TypeScript implementation. Image modes refuse to resubmit an already recorded request, and the experiment uses frozen inputs. Its standalone TypeScript check passed. The workspace-required desktop/portable packaging must also complete before delivery.
