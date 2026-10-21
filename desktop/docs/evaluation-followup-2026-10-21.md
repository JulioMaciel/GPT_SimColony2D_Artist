# Evaluation follow-up: token cost, learning and art direction

Date: 21 October 2026, America/Sao_Paulo.

This review checks the 20 October recommendations against the current source and against [the 21 October token and learning evaluation](token-usage-feedback-learning-evaluation-2026-10-21.md). Most recommendations now exist in code. The measured token savings are small, and two of my earlier estimates were too high. Human ratings are still blank, so no change has yet been shown to improve the art.

## Status of the 20 October recommendations

| # | Recommendation | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Fixed content first, remove duplicates | Partly done | Developer message is now fixed text (authority policy, generation instructions, locked rules, safety; about 5.1k characters) with a cache breakpoint. The final edit check and unresolved list no longer repeat the correction JSON. The global guide still sits in the user message, after controls, corrections and the note. Pilot: 0.63% fewer input tokens. |
| 2 | Record image-model usage | Partly done | Cleaned provider responses are saved per attempt. Image-tool usage is still missing on all 95 historical image requests and in the pilots. |
| 3 | Detail check only when needed | Built, off by default | `correctionCheckPolicy` supports `conditional`; default is `dual`. Replay: 5 of 28 detail calls skippable, 52,226 tokens. |
| 4 | Score learning on demand, kept chain only | Done | Manual `learnFromScores`, `learningRevisionChain`, short image captions, skip when evidence and guide are unchanged. |
| 5 | Lighter highlight analysis | Built, off by default | Low-detail overview: 22.9% fewer input tokens. Targeted guide excerpt: 7.2% fewer. Default stays high detail with the full guide, and a crop was added. |
| 6 | Controls as words, not numbers | Mostly done | `CONTROL_SEMANTICS` plus slight / clear / pronounced bands; only changed controls are sent; no numbers reach the prompt. Still 1-unit steps and 38 scene controls. |
| 7 | Guide hygiene | Code done, guide not | One consolidated learned section, origin-checked citations. The production guide is unchanged (9,889 characters, three conflicts). The consolidated candidate is 774 characters longer. |
| 8 | Move frozen text out of `library.json` | Tested on a copy | Manifest 23.3 MB → 11.6 MB (−50.4%) on the copy. Production not migrated. |
| 9 | Whole scenes for style, tiles for production | Started | Combined layout preview for terrain, paths and walls. No routing of geometry fixes to tile workflows, style-anchor references, prop sprites or Godot TileSet export. |

## Token cost

- **Restructuring captured little cache.** The cached prefix is only the ~1.3k-token developer policy. The guide (~2k tokens after stripping) and the master image come after per-request text, so they are re-billed every time. Legacy and structured pilots read almost the same from cache (17,285 vs 18,056 tokens). Structured requests wrote fewer cache tokens (11,474 vs 43,927), which helps only if cache writes are billed at a premium.
- **The pilots' cache figures overstate production.** Each case repeated an identical request twice; the full-guide highlight condition read 171,026 of 171,062 input tokens from cache. The production library has had no new jobs since 20 October, so the real post-change hit rate is unmeasured.
- **My conditional-check estimate was wrong.** I estimated ~45% of check tokens; the replay shows about 8.5% (52k of ~613k historical check tokens). Four of the eight disputes were overview-unmet / detail-satisfied, so skipping the detail pass in those cases would have sent a redraw. Keeping `dual` as the default is reasonable.
- **The largest measured saving is unused.** Low-detail overview images in highlight analysis save 22.9% of that call's input, and highlight analysis was the largest historical bucket (28%). The blocker is human review of the 12 paired interpretations, which the unified review page already supports.
- **The total bill is still unknown.** Without image-tool usage, every efficiency figure covers only the rewriter and text calls.

## Learning from feedback

- **Validators held, but nothing has been learned yet.** In live tests:
  - Score learning was rejected for unsupported bullets (Graveyard, 7/10).
  - A duplicate check was rejected for a mislabeled rule origin.
  - The positive control never proposed a rule.

  The guide did not change once, so the loop is safe but still unproven.
- **The score-learning contract causes its own failures.** The prompt asks for a *complete replacement* section, so the model must re-emit every prior bullet exactly and give evidence for anything it changes. It pulled nine non-score rules into the section and failed validation. Ask for a delta instead (`add`, `revise <id>`, `remove <id>`), with rule IDs supplied, and let the app merge. The evidence check stays as strict, and the model no longer has to copy prior bullets exactly.
- **Rule-origin mistakes are a prompt problem too.** The gate must classify a quoted sentence as `editable_guide` or `protected_policy`. Supply the two sources as separate labeled blocks with IDs, and have the model return a rule ID instead of a quote plus origin. The app then looks up the origin itself.
- **The production guide still contradicts itself.** These three conflicts remain:
  - SVG vs. hand-inked linework.
  - Low-profile walls vs. clear side faces.
  - "Omit decorative props" vs. rare emblems.

  These need your decision, not a model's, before the consolidated version is promoted.

## Art-direction controls

- **The inverted-shading defect is fixed in the wording.** Lowering shading now produces "flatter color planes with shallower form shadows". The 40 → 15 pilot looked flatter in one inspected pair (agent observation, not a human rating).
- **Step size no longer matches the bands.** Each click moves 1 unit, but "clear" starts above 4–6 units and "pronounced" above 9–18, so a pronounced shading change takes 19 clicks. Make each click jump one band, or show three buttons per side (slight / clear / pronounced).
- **There are still too many overlapping controls.** 38 scene controls remain, each with its own scope sentence. The scope sentences are good, but overlapping pairs (SVG vs. hand-drawn variation, texture vs. ground detail, shading vs. lighting directionality and shadow softness) still let contradictory settings coexist.
- **Unrelated content changes with unchanged controls.** In the 10-parent pilot, an unchanged child closed an open door. A slider comparison needs repeat runs per setting before a direction can be credited to the control.

## Global prompt

- **Order:** policy (cached) → controls → wall target → strategy → corrections → note → guide → brief → layout → parent → reference roles → final check, then images.
- **Guide placement:** the guide, the biggest fixed block, sits in the middle of changing text. Move `generationGuide(global)` into the developer message, or into a first user block with its own breakpoint, followed by the master image. It changes only when a guide version is saved.
- **Possible locator leak:** an amber locator outline appeared in one wall candidate. Locator images are sent at full detail to the image model despite the SAFETY rule. When a clean close-up exists, send the locator at low detail or keep only its normalized bounds in text.
- **Size:** LOCKED and the guide's camera/grid section still overlap. The guide's "Output check" section is still sent to a one-pass image model.

## Recommended next work

1. **Rate the unified review (49 pairs).** Every open decision waits on it: low-detail highlights, guide promotion, control direction, conditional checks.
2. **Find image-tool usage.** Open one saved provider envelope for an image request, locate where tool tokens are reported, and parse them. Until then no cost claim is complete.
3. **Move the guide and master image into the cached prefix.** Measure `cached_tokens` on the next few real production jobs, not pilots with repeated requests.
4. **Switch score learning to delta output**, and have rule checks return rule IDs instead of quote plus origin.
5. **Resolve the three guide conflicts**, then promote the consolidated guide as a new version.
6. **Make control clicks move one band**, and merge overlapping controls toward about 12.
7. **Send locators at low detail or as bounds** when a clean close-up exists.
8. **Finish phase 9:**
    - Offer Draw tiled walls/paths when a highlight is about wall or grid geometry, instead of the redraw/masked-repaint loop.
    - Add style-anchor references and prop sprites.
    - Export Godot 4 TileSets (64 px atlas, terrain peering bits from the N=1 E=2 S=4 W=8 masks).
9. **Migrate production storage** using the verified copy procedure, expecting about 50% manifest reduction, not the ~1 MB I estimated earlier.

## Basis

Current source in `desktop/src` (`prompts.ts`, `studio.ts`, `provider.ts`, `direction-parameters.ts`, `control-semantics.ts`, `highlight-analysis.ts`, `highlight-context.ts`, `learned-rules.ts`, `rules.ts`, `shared/corrections.ts`), the 21 October evaluation and its figures, and the production `library.json` (unchanged since 20 October). No API calls were made for this review.
