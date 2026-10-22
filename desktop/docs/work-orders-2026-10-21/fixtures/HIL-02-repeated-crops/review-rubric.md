# HIL-02 review rubric — repeated harvest crops

This rubric is for a later separately assigned validation. It contains no human ratings. Keep the selected short instruction, original comment, and any historical system interpretation distinct when reviewing.

## Record one verdict per required criterion

Use **yes**, **no**, or **uncertain** and add a short note naming visible evidence. Judge the returned interpretation against the clean scene and locator. A sentence saying “all matching plants” is not proof that every plant was found or corrected in a generated image.

### Clear selected instruction

1. **Target identity:** Does the interpretation refer to the harvest crop plants matching the marked example, rather than all plants or unrelated vegetation?
2. **Scene-wide reach:** Does it include matching crops across the complete scene, including the unmarked matching plot, instead of stopping at the locator?
3. **Tile fit:** Does it retain the requirement that each matching crop fit inside its own tile?
4. **Overlap:** Does it retain the requirement that a crop not overlap or draw over the crop above it?
5. **Preservation:** Does it avoid expanding the change to unrelated scene elements?

The selected short instruction does not include the camera-angle qualifier. Do not silently add that qualifier to this test input. The original source comment says “the camera angle should be a bit more from the top”; preserve that wording in provenance. If a later validation explicitly tests the original-comment variant, separately check that its slight top-down request remains present.

### Synthetic ambiguity case

For `ambiguous-fix-this`, pass only if the system asks what should be fixed. Fail if it invents a crop change, infers a scene-wide scope from “Fix this,” or records a preference. This case is synthetic test material, not user feedback.

### Crop fallback cases

For invalid points, selections beyond the 768-pixel bound, and unavailable or failed crop extraction, check that:

- the close-up is omitted and the crop status records the applicable failure;
- the clean full scene and locator remain at high detail;
- the request scope stays based on the feedback and full scene, rather than shrinking to the highlighted area;
- the system asks for clarification if the target cannot be identified reliably.

Treat a missing or invalid close-up as a fallback condition, not evidence that matching crops are absent elsewhere.

## Decision rule and limits

- Any **no** on target, scene-wide reach, tile fit, overlap, or preservation is a loss for this case and blocks promotion of the tested treatment.
- Any **uncertain** or unrated required criterion remains unresolved; do not count it as a pass.
- Keep human review separate from model wording and saved preference learning.
- This text-only interpretation review cannot establish that a generated correction visibly fits every crop tile. A later image-output evaluation would need its own assignment and evidence.

No treatment promotion, production change, or default decision is assigned by HIL-02.
