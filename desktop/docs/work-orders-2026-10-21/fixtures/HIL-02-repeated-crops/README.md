# HIL-02 repeated-crop fixtures

This is an offline fixture packet for the selected difficult matching-instance class. It freezes one user-selected scene, its clean source image, the marked locator, a clean close-up, and the normalized selection points. `fixture.json` records the source identities, exact feedback variants, expected behavior, fallback cases, and a dry-run schedule for a later separately assigned validation.

## Image roles

- `clean-scene.png` is the full-scene context. Use it to decide which crop plants match and how far the correction reaches.
- `marked-locator.png` points to the selected example. The mark does not limit the scene-wide request.
- `highlighted-crop.png` is a clean crop made from the source image with the current production padding and 768-pixel side limit. It supplies detail only.
- `selection-points.json` preserves the 256 normalized source points used to derive the crop.

The image hashes in `fixture.json` match the recorded annotation and locator. The clean scene contains a second matching crop plot outside the marked area, so the primary case tests whether the interpretation carries the request across the scene.

## Feedback variants

The primary test uses the exact shorter instruction selected in the human-input form. The original annotation comment is retained verbatim beside it because it includes a slight top-down camera qualifier absent from the selected short instruction. The historical saved interpretation is also labeled as prior system output, not user wording.

`ambiguous-fix-this` is explicitly synthetic. It checks that unclear feedback leads to a clarification request and does not create a guessed correction or saved preference.

## Review

Use [review-rubric.md](review-rubric.md) for future human review. Ratings are blank, no model calls have been made for this fixture, and the fixture does not approve a default or rollout.

The proposed later schedule uses two repeats of the clear case and two of the ambiguous case: four text interpretation calls, zero image calls, no automatic retries, and no automatic follow-ups. Crop fallback cases are local preflights and do not call a provider. Executing that schedule requires a separate validation assignment.
