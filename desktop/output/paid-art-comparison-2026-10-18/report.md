# Paid art comparison and guide-growth validation

18 October 2026 · Stronghold Art Studio

## Result

The revised guide is a reasonable compact foundation, but this small comparison does not prove that it generates better images. The blind reviewer preferred its candidate in both scenes, while the individual correction checks sometimes favored the old guide. Both candidates still missed the clearest wall-side correction.

The most actionable result was finding and fixing three ways feedback could grow the guide without new evidence: whitespace-only revisions, paraphrases of unchanged feedback, and semantically duplicate rules. The active guide remains unchanged by this experiment. No automated assessment was converted into a human score or preference.

[Open the side-by-side gallery](comparison.html). It includes parent/result toggles, full-pixel and gameplay-scale views, original PNGs, frozen prompts and correction evidence.

## Controlled comparison

Four real paid edits used the studio's configured `gpt-6-luna` and `gpt-image-2.5-sunburst` workflow at medium quality, 1536 × 1024. Each scene received one old-guide and one revised-guide edit from the same parent PNG. The master sheet, locator hashes, corrections, parameters and production composer were identical within each pair. Only global-guide text differed: 14,958 versus 6,282 characters. This isolates guide consolidation; it does not compare the old application's complete workflow with the new one.

The two pairs cover different failure modes: Catacombs tests chest orientation, a small floor-moss correction and wall faces; Graveyard Vale tests natural-ground grid visibility, orthogonal rivers, crisp rock simplification, wall faces and lighting. A separate text-only blind review saw A/B images without guide labels. Label order was reversed across scenes. Local pixel-detail inspection provided another reading. The blind reviewer used the same main model as the production checks, so it is a separate assessment, not an independent model family.

There was one image per condition and no seed control. Repeated comments about the same issue remain separate request records, not independent measurements.

| Candidate | Production correction check | Blind correction reading | Blind pair preference |
| --- | --- | --- | --- |
| Catacombs, old guide | 2 satisfied, 1 unmet | 1 satisfied, 2 unmet | — |
| Catacombs, revised guide | 1 satisfied, 2 unmet | 2 satisfied, 1 unmet | Revised |
| Graveyard, old guide | 7 satisfied | 5 satisfied, 2 uncertain | — |
| Graveyard, revised guide | 6 satisfied, 1 unmet | 5 satisfied, 1 unmet, 1 uncertain | Revised, modest preference |

These are saved model judgments, not a certified pass rate. The disagreement matters more than an aggregate count.

## Visible findings

- **Floor moss:** enlarged matching crops show the targeted smear removed in both Catacombs results. The production check incorrectly called the revised result unmet. [Inspect the pixel detail](catacombs-moss-detail.png).
- **Wall sides:** neither Catacombs result visibly adds the requested left lateral face. The repeated failure remains an edit-execution problem; the guide already expresses the preference. [Inspect the wall detail](catacombs-wall-detail.png).
- **Chests:** the changes are small, and the reviewers disagree on which result corrects the angles. The close view supports a cautious reading rather than treating either check's success claim as definitive. [Inspect the chest detail](catacombs-chests-detail.png).
- **Natural terrain and water:** both Graveyard results remove visible natural-ground cell patterns and make the watercourses more orthogonal. Both also reshape the waterways noticeably. The old-guide result adds a lower-right waterfall not evident in the parent; the blind reviewer preferred the revised result's lower composition drift.
- **Rocks and illumination:** both Graveyard results simplify rock texture while keeping facet boundaries readable. The revised candidate still shows warm light around the entrance lanterns. The old candidate suppresses it more effectively, although the blind reviewer remained uncertain about faint residual halos.

The images mostly retain their parent scene's drawing language. These refinement tests do not establish style transfer to a new biome or a newly composed scene.

## Guide-growth controls and fixes

| Control | Initial observation | Updated behavior |
| --- | --- | --- |
| Fully covered scene feedback | Both paid learning rehearsals returned `no_change=true`. | No new inferred preference; unrated candidates remain unrated. |
| Empty highlight proposal | An empty proposal removed a trailing newline and created a guide revision. | Empty changes preserve the exact base text and create no revision. |
| Repeated unchanged highlight | The model paraphrased its previous rule and created another revision. | The same image, comment, user clarifications and guide context retain the existing source rule. A changed user clarification or guide context still triggers re-evaluation. |
| Already-covered meaning | A later replay proposed a new sentence saying essentially the same thing as the illumination rule. | Proposed new highlight preferences receive a separate semantic novelty/scope check. Covered, local, conflicting or uncertain proposals do not expand the guide. Covered/conflict decisions must cite an exact existing guide excerpt. The final already-covered replay added zero versions. |
| Withheld lighting line | Earlier analysis promoted a one-scene request into a universal rule. | The new scope check judged the original comment insufficient to establish a preference for every future drawing, and kept it local. Withholding a line alone does not justify assuming broader user intent. |
| Previously confirmed reference preference | Replayed an exact preference from an actually saved historical reference-guide revision, with its water-color rule temporarily withheld in the isolated guide. | Saving restored the missing preference in one new version. Saving it again created zero versions. The proposal was verified against saved history, not an unconfirmed draft. |

The semantic check makes one additional text-only API request only when highlight analysis proposes a new reusable rule and the existing preference cannot be reused. Its prompt, result, exact supporting excerpt and usage are saved. A failed check leaves the art guide unchanged while the image correction stays usable, with an explicit retry action.

This check remains model-based and can be conservative or mistaken. It adds a useful barrier against drift; it does not replace human preference decisions or deterministic geometry validation. Reference preferences retain the existing explicit review/save step. No inferred or hypothetical test preferences were applied to the active library.

## Requests, preservation and verification

The experiment made **4 paid image requests and 19 paid text requests**: correction checks, blind comparisons, learning rehearsals and feedback-growth controls. The provider reported 279,640 Responses input tokens and 21,666 output tokens. Image-tool usage and dollar charges were not returned, so those token counts are not a complete bill and no dollar estimate is invented. [Full request IDs and reported usage](usage.json) are retained for reconciliation with provider billing.

All experimental images are candidates in the isolated comparison library. The active library's manifest hash was verified unchanged; its 39 original image versions, 58 guide revisions, feedback and drafts remain intact. The production code was updated and the Windows app rebuilt. The guide itself stayed at its consolidated revision.

The production build and 31 automated tests passed, including new tests for semantic duplicate rejection, unchanged-feedback reuse and failed-check recovery without losing the image correction. The packaged desktop workflow and comparison-gallery checks are recorded in [verification.json](verification.json).

The gallery, pixel details and frozen evidence support reviewing the current limits. They do not justify declaring the prompt solved or adding more global rules to compensate for a missed local edit.
