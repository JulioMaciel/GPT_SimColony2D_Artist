# Graveyard Vale · 29 workflow repair

The first terrain correction visibly removed the original square grid, but its assessments rejected the result. A subsequent overview passed while the detail check failed; the disputed verdict triggered another image. The scene also had two identical highlights, seven slider changes without visual verification, an unfinished no-change learning result and a completed image awaiting import.

## Behavior after this repair

- Correction checks use clean Parent and result images, coordinate bounds and any positive construction targets. Historical marked locator images are excluded from the assessment inputs.
- A disputed or uncertain verdict stops automatic images for review. A failed outcome must include valid normalized locations in every assessment before it can trigger an automatic repair. Explicitly checking an existing result makes text requests only.
- Equivalent highlight submissions reuse the existing active record. Legacy duplicates are grouped for generation, preferring an analyzed copy; their history remains intact. The highlight form also prevents duplicate submissions while saving.
- Changed sliders have separate checklist entries. Requested values remain distinct from visually confirmed outcomes; unmet, uncertain and unchecked requests carry forward using their original baseline. Legacy requests can be recovered through automatic ancestors. Changing the selected value replaces the old request; a confirmed outcome stops carrying forward.
- Wall face controls receive the existing positive geometry reference and feature checklist, even without a wall-specific highlight.
- A saved, valid covered/local rule response can finalize an interrupted highlight learning operation without a provider request. Its guide fingerprint, source fingerprint and frozen rule citation must still match. A stale or invalid response remains an explicit retry.
- A completed local PNG can be recovered as a candidate without another generation or automatic review. It remains unchecked and unaccepted. Recovery is idempotent and ignores unrelated fields in the saved response metadata.
- Image usage accepts the provider's aggregate `tool_usage.image_gen` field when per-call usage is absent. It chooses one source and does not add overlapping counters.

## Verification

Regression coverage includes the Graveyard-style disputed verdict, clean assessment inputs, equivalent submissions, control-only requests, legacy control inheritance, positive wall targets, offline result recovery, source-checked learning finalization, aggregate image usage, cancellation and confirmed automatic repairs.

Validation uses mocked provider responses and the existing saved files. This verifies the application behavior without claiming that a live image model or reviewer has been calibrated by a new paid experiment. New candidates still require human judgment. No guide content, scores or acceptance decisions are inferred from this repair.

## Recovery applied

The completed image from job `740a81b627844f0c887838684e9133e2` was rehearsed on an isolated manifest, then imported as candidate `ece2f3f5203f48e5a3d2110512a247d0`. Its decoded dimensions and SHA-256 match the saved output. No image was regenerated or automatically accepted.

- The saved rule response was validated against the unchanged guide and feedback, then finalized as `completed_no_change` with decision `covered`.
- Duplicate highlight `11af1fc687e0460e9663ef6cbac56fc9` was excluded from future refinements; its full record remains. Analyzed highlight `f66359e2bc934eb2a54ef454565b87b1` remains included.
- Seven legacy slider requests remain unverified and carry into the next refinement.
- Four generation jobs were backfilled from their original provider evidence with 21,450 recorded image-tool tokens. Raw provider evidence was preserved and no monetary estimate was invented.
- Unrelated scenes, jobs, image records, guides, feedback, references, drafts and learning sessions were compared with the pre-repair manifest and are unchanged. The original manifest and source snapshots are backed up outside the project workspace.
- Recovery made zero provider calls. The full automated suite passes 218 tests.
