# Feudal Village correction workflow

Initially inspected seven versions on 19 October 2026. The follow-up also inspected version 8, `f95143a40fcf4120853c14210ff46a37`, in scene `cbbe58a5e61948c99cd9e7ff4c6c5e66`.

## Version 8 follow-up

Version 8 used the fresh redraw strategy, included current detail crops, and stopped as `stalled`. Both independent checks correctly found the wall geometry unchanged. The initial workflow changes improved detection and bounded retries; they did not solve the requested drawing.

The user clarified the target: visible masonry faces on **both** left and right sides of a narrow top cap. The rewritten version 8 prompt had reduced this to a singular lateral plane while retaining strong low-profile and preservation wording. The following additions address the visual target and persistent input conditioning:

- A bundled, code-authored construction diagram shows three separate planes inside one wall footprint. It is shown in the workspace and sent to generation and both checks for explicit north–south wall-side requests. Newer one-sided or preservation instructions disable that example.
- Reviews require separate left-face, right-face and narrow-cap observations. Missing or malformed feature checklists cannot pass; an overall success claim is downgraded if a required feature is unmet or uncertain. The complete checklist still includes other requests, such as visible doors.
- During reconstruction, older defect locator images and close-ups are preserved as evidence but omitted from generation to avoid competing visual examples. Original comments, clarifications and approximate normalized locator bounds remain in the prompt.
- Continuing a stalled wall redraw switches to a targeted repaint. A text-only request localizes matching stone wall runs across the current image; validated regions create an alpha mask. Selected wall pixels are cleared in a temporary working canvas, removing the defective geometry from the generator's starting image. The clean parent remains the comparison image. The mask, canvas, plan response and usage are saved; a successful plan is reused on explicit generation retry.
- Planned areas are visible over the parent in the workspace. Out-of-bounds regions, unknown/omitted correction IDs and plans covering most of the scene are rejected before image generation. Targeted follow-ups retain this strategy, with the existing limits and no-progress stop.

The first controlled follow-up used the positive diagram without a repaint mask and still reproduced the defect. Both model observations explicitly reported the missing planes, but omitted the door entry, so the strict parser correctly rejected their incomplete checklists. The complete-checklist prompt was clarified afterward. A second controlled follow-up used a mask with the original wall pixels still present; it changed edges but both checks still found the requested planes unmet. These failures are retained as evidence, not successful examples.

The third proof used the final cleared-canvas path, localizing ten wall regions and removing their old pixels before generation. The result visibly changed the long walls, but both checks still marked all three required planes unmet across the full requested scope. Doors remained satisfied. The saved result is `output/feudal-wall-canvas-2026-10-19/feudal-wall-target.png`; its complete review is in `verification.json` alongside it. **The desired image result is not yet confirmed or solved.** Software test success is not evidence of visual completion.

Because geometric changes can still miss every required outcome, a masked repaint also stops when both checks find every required feature unmet, even if the checker labels the drawing changed. Partial feature success can continue within the existing limit. This prevents superficial changes from sustaining another automatic sequence of unsuccessful full-scene images.

## Findings

- The wall feedback was present in every saved refinement request and in the provider's rewritten image prompts. It was not lost between the interface and generation.
- Version 2's two visual checks incorrectly accepted narrow shaded wall edges as the requested lateral wall faces. Later checks repeatedly described essentially unchanged columns of block tops. Version 4's checks disagreed; versions 5–7 both reported unmet wall corrections.
- The automatic sequence used three follow-up edits with the same forced `edit` action and preservation strategy, even after the checks reported the same missing geometry. It had an attempt limit but no change of generation strategy or explicit lack-of-progress stop.
- Detail review crops were only created when a highlight originated on the immediate parent. The automatic sequence inherited all highlights from older versions, so its later checks had no native-resolution parent/result crop pairs. Generation also reused clean crops from those older source images instead of the current scene.
- The original and latest images retain the same wall-side problem while unrelated surface details change. Repeating general side-face wording did not resolve it. There is no evidence that more copies of that preference in the global guide would solve this execution failure.

## Changes

1. A confirmed unmet correction changes the next generation to a fresh redraw using the current parent as the scene reference. The request and its frozen bundle retain this strategy; the provider uses `generate` instead of forcing another `edit`. Older saved jobs qualify without migration. User comments, clarifications, controls, focus, achieved corrections and scene identity remain part of the request. Reconstruction may change targeted geometry and nearby pixels; exact pixel preservation is not guaranteed.
2. Clean generation close-ups now come from the current parent. Reviews create clean current-parent/result crop pairs for inherited highlights too. Inherited positions are explicitly approximate: moved objects must be located in the full images, and a crop alone cannot establish whole-scene completion.
3. Both independent checks report relevant visible change separately from completion. Wall checks distinguish a lateral plane from a dark outline, bevel or contact shadow. After a redraw, agreement that every remaining request is unmet and unchanged stops automatic generation with `stalled`. Partial progress, disagreement or missing historical progress metadata retains the existing bounded sequence.
4. The workspace explains the upcoming redraw and displays why an automatic sequence stopped. Saved artwork and historical reviews are not rewritten.

The action options are documented in the [official OpenAI image-generation tool guide](https://developers.openai.com/api/docs/guides/tools-image-generation).

## Validation

Regression tests reproduce the saved wall and door feedback with an isolated provider: ordinary edit → fresh generation → both wall checks still unmet/unchanged → stop, while visible doors remain satisfied. Tests cover current crop provenance, inherited crop pairs, frozen strategy, restart persistence, legacy reviews, edited/excluded feedback, partial progress and disputed observations. The Electron UI test checks the actual outgoing tool action and the stopped-state notice with a mocked provider.

The initial investigation used no paid generation. The version 8 follow-up uses bounded, isolated live proofs under `output/feudal-wall-*-2026-10-19/`, each capped at one image with its normal checks and no automatic image follow-ups. The active library is read without modification. Saved proof images and checklists establish visual success or failure separately from passing software tests.

## Enlarged local construction diagnostic

A subsequent two-image comparison found a promising local result when the intended cap and both side faces were drawn directly into an enlarged wall crop before generation. The same short brief on the original crop produced coplanar-looking stone columns. A reference-based comparative review agreed with agent inspection at enlarged and gameplay sizes, after an initial reference-free diagnostic checker had accepted both. Only one straight wall section was tested; this does not establish a complete scene or automatic workflow fix. See [the controlled crop diagnostic](feudal-wall-crop-tests-2026-10-19.md) for inputs, outcomes, limitations, usage records and pixel-preserving placement proofs.
