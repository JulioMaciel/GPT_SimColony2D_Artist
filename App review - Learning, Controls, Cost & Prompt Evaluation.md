# Stronghold Art Studio — Learning, Controls, Cost & Prompt Evaluation

Oct 20, 2026 · @Juketo

The learning loop is carefully built but mostly isn't paying off. The sliders don't reliably change the image, and sometimes push it the opposite way. About 99% of the tokens paid for are never reused from cache, and the global prompt is about half repetition.

Basis: the app's prompt and learning code, the full guide history, and real usage from `library.json` (96 jobs, 92 highlights, 72 guide versions).

## 1. Learning from feedback

The safeguards work; the outcomes don't. Score learning has changed nothing, and highlight rules pile up with conflicts.

**What works**

- Every new rule needs evidence from a real image.
- A separate check rejects reworded copies of existing rules: 12 of 25 proposed highlight rules were caught as already covered.
- History can't be overwritten, and reference preferences are only saved after confirmation.
- When the two correction checks disagree, the result is marked uncertain instead of guessed.

**What doesn't**

- **Score learning has produced nothing.** The 11 recorded runs all ended "no change" (9) or failed (2). With older runs, that's about 610k tokens for no guide change. Each run sends every image in the scene, so cost grows with the scene. It also sends the full history JSON twice: in the prompt and again in each image caption.
- **Highlight rules are stacked at the end of the guide, and conflicts get through.** There are 13 single-line blocks, each with its own heading. The duplicate check misses contradictions:
  - "Prefer clean SVG-like rendering over hand-drawn linework" vs. the locked "Restrained hand-inked…" and "Allow slight hand-inked variation".
  - "Keep walls low-profile, avoid exaggerated vertical faces" vs. "show clear side faces from top to ground".
  - "Omit purely decorative props" vs. "rare simple emblems on focal pieces" and the Decorative trim slider.
- **The correction loop mostly fails on geometry.** Of 72 checked corrections, 23 were satisfied (32%), 41 unmet and 8 uncertain. Of 11 automatic sequences with a recorded stop reason, 8 stalled. Failures are wall side faces and camera angle: an image-model limit that more prompt text won't fix.
- **The two checks agree 89% of the time** (64 of 72), so the second check rarely adds information for about 11k tokens.
- **The guide got worse, then bigger.** In blind ratings the shortened guide scored 4.83 vs. 5.83 for the original. Since then it grew from 6.3k to 9.9k characters, one appended rule at a time.

## 2. Art-direction controls

Numeric weights don't survive the rewrite into the image prompt, and in one checked job the result was inverted.

- **Numbers have no meaning to the model.** In the latest job, Shading was lowered from 40 to 15. The rewritten image prompt says "Use **deeper** … stepped matte form shadows", which is the opposite. It also passed raw numbers through: "SVG drawing style 101, surface texture 7, matte shading depth 15".
- **A ±1 step does nothing visible.** SVG weight sits at 101, which suggests the steps were too small to notice. On the 17 optional controls only the sign changes the wording: +1 and +50 get the same text plus a number.
- **All 21 base controls are sent on every request**, about 2.6k characters, even when unchanged.
- **38 controls overlap.** Texture / ground detail; outlines / outline hierarchy / interior lines; shading / lighting direction / contact shadows / shadow softness; SVG / hand-drawn variation / shape abstraction; foliage / foliage variety. Each overlap needs a "which one wins" paragraph, lengthening the prompt. SVG 101 can coexist with hand-drawn variation 35 and a locked "hand-inked" rule.
- The less/more preview images on hover are good. Keep them.

## 3. Token and cost efficiency

About 2.92M input tokens have been sent to the rewriter model, and only 0.7% came from cache.

&#91;embedded content: library.json usage records · all jobs, checks, highlights and learning runs to 2026-10-20 · image-model usage not recorded\]

- **Almost nothing is cached.** There are about 2.7M cache-write tokens but only about 21k cache hits. Each request puts changing content before the fixed rules (header → sliders → corrections → locked rules → guide), so the reusable start is too short to cache. Correction checks put pass-specific text before the images, so the second check can't reuse the first one's images.
- **The image model's cost isn't recorded.** Image usage is empty on all 92 jobs, so the Usage screen leaves out what is probably the largest cost.
- **Much of each request is sent twice:** the slider-scope block, about 2.1k characters (developer message and user prompt); the correction list and note (main section and final check); the camera and grid rules, stated across six sections.
- **About 70% of the written prompt never reaches the image model.** A new-scene request is about 20k characters; the rewrite averages 2.3–4.7k, and that rewrite is what draws. Rules said four times come through amplified: wall rules took about 25% of the rewritten prompt for a scene that wasn't about walls. Rules said once get dropped.
- Not tokens, but related: every save reads, hashes, deep-copies, backs up and rewrites the 23 MB `library.json`.

## 4. Global art prompt

The 8.2k-character guide is 51% of each request, and much of it is restated elsewhere or never reaches the image model.

- The "Output check" section asks the image model to check its work before finishing, but it draws in one pass and can't.
- The guide leans on "no / never / avoid" lists, which the rewriter carries into the image prompt. Naming a thing in an image prompt, even to forbid it, can invite it ("no trees, shrubs, foliage").
- The only style reference is a character sheet, used to steer environments. One or two of the best-rated scenes as image references would anchor the style more strongly than paragraphs of description.

**Suggested structure**

1. **Fixed developer block, cached:** priority order, camera and grid stated once, a style section of at most \~2.5k characters, the materials list, the master image and one or two best-rated scenes.
2. **Learned rules merged into their topic** (walls, plants, terrain), replacing older wording instead of being appended.
3. **Per-request user block:** scene brief, only changed sliders (in words), parent image, corrections once, then the note last.
4. **A size target for the rewriter** (around 3.5k characters), with the core style lines copied word for word.

## 5. Fixes, highest value first

1. **Reorder prompts so fixed content comes first** and remove the duplicates. About 2k fewer tokens per generation (\~25–30%), and the first \~3–4k tokens become cacheable.
2. **Replace numeric sliders with 5–7 named levels** that turn into words. Send only controls that differ from default or parent; never send numbers. Cut 38 controls to about 12 that don't overlap.
3. **Run the detail check only when the overview says satisfied.** Cuts about 45% of check tokens and keeps the false-pass protection.
4. **Make score learning manual or batched**, sending only the kept chain with history once. Stops a 0-for-11 spend.
5. **Highlight analysis:** drop the full guide, since rule review already checks duplicates. Send a crop plus the locator instead of the full clean image plus full locator.
6. **Record image-model usage** before further cost tuning.
7. **Change what whole-scene generation is for.** The 32% correction rate and the stalls are on grid and wall geometry. The game engine builds scenes from tiles, and the terrain, path and wall tile workflows already validate output locally. Use whole scenes for style exploration; make production assets with the tile workflows.

## 6. Code change plan

Nine phases. Do measurement first (1–2), then the cheap local cuts (3–5), then the larger control and guide changes (6–7), then storage (8), then the production pipeline (9). Per `AGENTS.md`, every phase ends with `npm test`, `npm run test:ui` and `npm run package`.

| # | Change | Main files | Expected effect |
| --- | --- | --- | --- |
| 1 | Static-first prompt order, remove duplicates | `prompts.ts`, `studio.ts` | \~2k fewer input tokens per generation; cache hits on a \~3–4k prefix |
| 2 | Record image-model usage | `provider.ts`, `studio.ts` | Real cost visible on the Usage screen |
| 3 | Detail check only when needed | `studio.ts`, `corrections.ts`, `shared/corrections.ts` | \~45% fewer check tokens |
| 4 | Score learning on demand, kept chain only | `studio.ts`, `learning.ts`, `prompts.ts` | Stops \~30k+ tokens per Keep with no guide change |
| 5 | Lighter highlight analysis | `prompts.ts`, `studio.ts`, `provider.ts` | \~2k+ fewer tokens per highlight |
| 6 | Named control levels, fewer controls | `shared/art.ts`, `shared/direction-parameters.ts`, `main/direction-parameters.ts`, `DirectionSliders.tsx` | Sliders change the image in the requested direction |
| 7 | Guide hygiene: merged learned rules, conflict check | `rules.ts`, `shared/art.ts`, `studio.ts` | Guide stops growing by appended one-liners |
| 8 | Move frozen text out of `library.json` | `library.ts` | Manifest from 23 MB to about 1 MB; faster saves |
| 9 | Whole scenes for style, tiles and sprites for production | `shared/corrections.ts`, `studio.ts`, `walls.ts`, `paths.ts`, `terrain.ts`, `library.ts`, `App.tsx` | No paid correction loops on geometry the image model can't fix; assets import straight into Godot |

### Phase details

1. **Static-first prompt order** (`compose`, `prepare`, `generateJob`, `correctionReviewPrompt`)
   - Developer message = `GENERATION_INSTRUCTIONS` + `LOCKED` + global guide (via `generationGuide`). Stop appending `directionParameterInstructions` there; it stays only in the user block.
   - User content order: master reference image → scene brief → changed controls → parent image → corrections (once) → note last.
   - `FINAL EDIT CHECK` refers to corrections by number instead of repeating the JSON and the note.
   - Correction checks: static check rules → parent and result images → pass-specific text and crops last, so both passes share a prefix.
   - Tests: two different scenes produce a byte-identical developer message; the correction JSON appears once. Measure: `cached_tokens` above 0 on a live run.
2. **Image usage** (`parseResponse`, `generateJob`)
   - Today `response.json` stores only extracted metadata and `image_usage` is empty on all 92 jobs. Save the raw `usage` blocks and the tool-call record without its base64 `result`, then read one saved response to find where the tool's usage is reported.
   - Show image-model usage beside rewriter usage on the Usage screen.
3. **Conditional detail check** (`checkGeneratedCorrections`, `reconcileCorrections`, `correctionsStalled`)
   - Run the overview first. Run the detail pass only if any correction is satisfied or uncertain, or a wall feature target is attached.
   - Let `reconcileCorrections` accept a single overview pass where every item is unmet, and let `correctionsStalled` stop requiring exactly two assessments.
   - Risk: the overview alone marked 4 of 72 items unmet that the detail check marked satisfied; that case falls back to a redraw, not a false pass.
4. **Score learning** (`decide`, `reviewGuide`, `learningHistory`)
   - Stop the automatic run on every scored Keep. Add an explicit "Learn from scores" action, or run after 5 new scored Keeps.
   - Send only the kept image's chain (follow `parent_id`), not every revision in the scene.
   - Image captions become `Iteration N; <revision id>`; the history JSON stays in the prompt only.
5. **Highlight analysis** (`annotationPrompt`, the analysis call near `studio.ts` line 828, `inputImage`)
   - Drop `GLOBAL GUIDE`; the rule review already checks for duplicates.
   - Give `inputImage` a `detail` parameter. Send the full clean image at low detail (for matching instances elsewhere) plus a full-resolution crop around the highlight.
6. **Named control levels** (`CONTROLS`, `normalizeWeights`, `describeWeightChange`, weights section of `compose`, `slider_targets` in `annotationPrompt`)
   - Each control becomes a level from −3 to +3 with wording per side ("slightly / noticeably / strongly flatter shading than the base style"). The prompt carries words only, never numbers.
   - Emit only controls whose level is non-zero or changed from the parent.
   - Merge overlapping controls to about 12, for example one line-style axis (hand-inked ↔ vector) replacing SVG style + hand-drawn variation, and one outline axis absorbing outline hierarchy.
   - Migration: base controls map by distance from their default (about 15 units per level, clamped to ±3; SVG 101 → +3). Optional offsets clamp to ±3. Frozen targets on old revisions stay as they are.
   - Keep the hover preview images; redraw them per level where needed.
   - Tests: lowering shading yields "flatter" wording; the weights section contains no digits.
7. **Guide hygiene** (`reviewPreferences`, `mergeLearning`, `preferenceReviewPrompt`)
   - Write highlight rules into one learned section grouped by `applies_to`, one heading, instead of a block per highlight.
   - Make the review compare each proposal against `LOCKED` and the base sections for contradictions and return `conflict` when found.
   - One-off guide version that resolves the three current conflicts (SVG vs hand-inked, low-profile walls vs side faces, decorative props vs emblems). The direction for each is your call, not the code's.
   - Rewrite "no / never / avoid" lists as positive descriptions where possible. Add a "Style anchor" reference role for one or two best-rated scenes.
8. **Storage** (`commit`, job and revision records)
   - Move frozen prompts, review texts and learning histories into files under `jobs/<id>/`, which already exists, and keep paths and hashes in the manifest.
   - Each save then hashes, copies and rewrites about 1 MB instead of 23 MB.
9. **Whole scenes for style, tiles and sprites for production** (`refinementStrategy`, `prepare`, `composeWalls` / `composePaths` / `composeTerrain`, export in `library.ts`, `App.tsx`)
   - Label whole-scene generation as style exploration. A highlight about wall or grid geometry (`usesWallSideTarget` already detects wall-side requests) offers **Draw tiled walls** or **Draw tiled paths** instead of starting the redraw or masked-repaint loop. Turn off automatic geometry corrections on whole scenes.
   - Pass the scene's kept version as a "Style anchor" reference into terrain, path and wall requests, so tiles inherit the look approved in the scene.
   - Add a prop-sprite workflow beside terrain extraction: highlight a prop → transparent PNG on a whole-cell footprint (1×1, 2×1, …) with a ground anchor, checked locally for size and alpha like the wall and path sheets.
   - Export a Godot 4 TileSet (`.tres`) for wall and path sheets: 64 px atlas regions, with terrain peering bits set from the existing N=1, E=2, S=4, W=8 masks (Match Sides mode).
   - Add a layout preview that places generated tiles and props on the grid, so geometry is judged on assembled assets rather than a painted scene.
   - Measure: paid correction loops on whole scenes fall to near zero; track the Keep rate per tile sheet and sprite instead.

After phases 1 and 6, rerun the 12-image art benchmark (paid, so only with your go-ahead) to confirm style scores don't drop.
