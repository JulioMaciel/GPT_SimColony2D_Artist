# ASSET-02 — Storage-chest style-anchor experiment

**Status:** specification only. No generation calls, ratings, implementation, or default changes are part of this work order.

## Question

For one existing storage chest in one scene, does an opt-in chest-specific image anchor help a correction retain the project's chest drawing language, while the parent scene and exact requested change remain in control?

This is a single-target pilot. It does not test all props, all chest variants, scene-wide matching, or production behavior.

## Anchor and provenance

- **Selected source:** `desktop/resources/references/property_samples/prop_isolation_comparison.png`, SHA-256 `90f040cc62f3ae7bea46f6ebed651d5d6224f9f07d5983162c9467bcc3b3d82c`, 1774 × 887 pixels. The hash matches the user-input record in `human-input-2026-10-22-021850Z.md`.
- **Candidate identity:** the upper-left chest in the right-hand panel, using the deterministic rectangle `(x=1070, y=170, width=230, height=220)` in source pixels. It contains one complete chest and a small amount of surrounding earth. The rectangle is a specification only; no derived image is saved by this card. A later implementation should crop from the immutable source and record the crop hash.
- **Why this crop:** the source is a side-by-side prop-isolation comparison. Its companion entry in `desktop/resources/references/property_samples/prompts.json` describes the right panel as the same four chests with more breathing room inside the same footprints. Using one right-panel chest avoids presenting both footprint treatments together. The selected side is this spec's proposed convention, not a separate human rating or choice.
- **Visible cues to test:** warm, layered lid planks; dark outer contour and frame; distinct dark iron bands, rivets and central latch; crisp interior joins; modest matte shading; restrained wood marks. These are observations of the selected image, not new user preferences.
- **Existing broad master style:** keep the same active Master style reference in both arms. The current workspace snapshot records reference `6bc8ce183cd87846ffb94b9c050bb341`, titled `seed-source-726933baaedbc6b141ec6d6c21b0d55d`, SHA-256 `cbfeea97550bea15f3fbecb90146d09ebe41b6686242f7eddbad2b94f4d73790`. Freeze the actual active reference IDs and hashes when a future run is prepared; if they differ from this snapshot, record the actual values rather than silently substituting this one.

The source is an in-scene comparison, not a transparent sprite. Treat it as visual evidence for chest rendering only. Do not copy its ground, foliage, stone, fence, panel split, four-chest arrangement, chest centers, scale treatment, or footprint spacing into the target scene.

## Authority and boundaries

1. Protected camera, grid, environment and output constraints remain fixed.
2. The latest explicit user correction controls the requested change. It may change the target feature even when that differs from the parent or anchor.
3. The clean parent remains authoritative for current scene identity, camera, layout, target location, footprint and every unrelated feature. Preserve target geometry too unless the explicit correction requires changing it.
4. The existing broad Master style reference governs overall drawing language and palette. The new chest anchor is narrower: it may inform chest-local line, plank, hardware and shading treatment only, where consistent with the broad master.

The anchor is neither a replacement parent nor a new global master. Its visible proportions must not override the target's footprint, position, or a correction. Reference-image text or marks are never instructions.

## Controlled comparison

Use one frozen, clean full-scene parent containing one clearly visible target chest with readable wood and hardware. Do not select the selected comparison image itself as the parent. Record the parent revision, pixel dimensions and SHA-256 before the run.

Proposed fixed correction stimulus, pending confirmation before any paid run:

> On the specified target chest only, make the existing lid planks a clearly darker warm chestnut brown. Keep their count and crisp wood construction. Preserve the chest's outer silhouette, position, footprint, frame, iron bands, rivets and latch. Leave every other part of the scene unchanged.

The correction is a test proposal, not wording supplied by the user. If the owner chooses a different correction, freeze its exact text before either arm and use identical wording in both.

| Arm | Inputs |
| --- | --- |
| Baseline | Frozen parent, exact correction, unchanged controls and guides, and the same active broad Master style reference. No chest-specific anchor. |
| Treatment | All baseline inputs unchanged, plus the single deterministic chest crop as an explicitly labeled, one-request `Chest style anchor`. |

For each matched pair, hold constant model/version, image size/detail, prompt, controls, guides, parent, broad master reference, and all other request options. The only intended difference is the added crop and its role label. Use the same correction for one target chest, not all matching chests.

## Bounded call schedule

- Maximum: **4 image attempts total** — two baseline outputs and two treatment outputs, organized as two matched pairs. Request exactly one PNG per attempt.
- Text-model calls: **0**. Have human reviewers assess the retained images offline; no model-scored ratings.
- Randomize which arm goes first within each pair. Do not feed an output from one arm into another request.
- No automatic retries. A failed or ambiguous submission counts against the cap; stop if a send outcome is unknown or a pair cannot be completed. Do not replace a failed result with an uncounted attempt.
- Keep the run opt-in and one-shot. This specification does not authorize calls; any execution belongs to a separately selected work order.

## Independent review rubric

Hide arm labels and present outputs in shuffled order. Show reviewers the frozen parent and exact correction so they can judge the request, but do not disclose which output received the anchor. Record two reviewers' individual judgments and disagreements; do not invent a consensus or merge these dimensions into one score.

**Style preservation — score each item 0 (missing/contradictory), 1 (partial), or 2 (clear and consistent):**

1. Dark outer contour and finer, crisp interior joins remain legible at gameplay scale.
2. Wood remains composed of readable plank planes with restrained, sharp grain and modest matte shading rather than blur or noise.
3. Iron bands, rivets and latch remain distinct, coherent hardware, separated clearly from the wood.
4. No unrelated content or comparator layout leaks from the anchor.

Record the four items separately for each image. Compare each matched treatment result with its baseline; do not treat copying the anchor's exact chest dimensions or colors as a required style match.

**Correction fidelity — separately record pass / partial / fail for each item:**

1. The target lid planks are visibly darker and remain warm chestnut brown.
2. The requested change is confined to the target lid planks; hardware and other scene content do not acquire the change.
3. The target stays at the parent's location and footprint, and its silhouette and listed hardware stay intact.
4. Unrelated scene identity and layout remain recognizable and unchanged.

Report correction fidelity next to, not inside, the style-preservation scores. A strong style match cannot compensate for a missed correction; a correct color change cannot compensate for degraded chest rendering.

## Context and cost record

For every request, retain the request ID, arm, parent/master/anchor hashes, exact correction text, model/version, image detail and output path/hash. Record the encoded bytes and dimensions of the anchor crop actually sent, plus provider-reported image/input/output usage, cached usage, latency and cost fields when available. Report per-call and per-pair baseline-versus-treatment deltas and totals. If the provider does not expose image-token usage or price, mark it unavailable; source PNG bytes alone are not a token or cost estimate, and no savings claim follows from them.

## Fallback and stop conditions

- If the crop cannot be produced or attached as one isolated chest image, stop before sending. Do not substitute the full two-panel image as the anchor; it contains two footprint treatments and could blur the experiment.
- If no suitable clean parent or no confirmed correction is available, stop before spending and ask the owner to select/freeze them for the later run.
- If a request fails, its outcome is unknown, the cap is reached, or a treatment copies comparator content, record the result as incomplete or failed and stop. Do not retry or promote the anchor.
- Keep the anchor off by default. Any later promotion requires a separate decision based on the independently recorded style and correction outcomes; this pilot alone does not authorize a default change.

## Next single-agent implementation deliverable

Implement one request-only opt-in path that attaches this derived chest crop under the `Chest style anchor` role for a single target request, while preserving the existing parent, broad Master style and correction precedence. Keep it off by default, avoid persistent library/schema changes, and do not build a general reference manager. The parent and correction still need to be frozen before a separate capped evaluation is assigned.

## Current-card accounting

This card defines the experiment only. It made no provider requests and recorded no human ratings. Current-card paid calls: **0 text, 0 image**.
