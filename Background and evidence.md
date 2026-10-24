# V2 Post-mortem — Desecrated Cathedral Close · 30

Oct 22, 2026 · @Juketo

**Status: analysis and history. This is not an implementation guide.** It explains what went wrong in V2, what the user decided, and how the plan was reached. The steps, files, tests and limits are in the Claude Doc **Wall Learning — Implementation Brief**. Read that to implement; read this to understand why.

## Decisions

Answered by the user on 2026-10-22.

| Question | Answer | What it changed |
| --- | --- | --- |
| What did Region 02 mean? | Constructed walls match: perimeter, garden and chapel outer walls share height, thickness and block style. The chapel's ruined top edge and rubble stay. | It fixes the reading used as the regression case, and shows that the app's derived instruction ("the chapel's left and right walls") was wrong. Brief, step 4. |
| Are model-written instructions editable before Generate? | Yes, editable. | The instruction becomes editable, with no image request on edit. Brief, step 4. |
| What is the generated scene used for? | It is not shipped. The user picks single assets from it (a wall, plant, object, terrain) as a base for SVG-style game assets. | The scene is a reference board. Pixel-exact preservation and scene-wide wall perfection are not required; cost and iteration time matter more. |
| Which wall spike first? | Tile compositor design. | Read as "how a wall seen in a scene becomes a clean wall tile asset". Replaced by saved wall anchors that feed the wall tile workflow. Brief, step 5. |
| Merged wall rule | Approved as written: both faces on every wall run, kept short. | Brief, step 2. |
| First style-anchor source | Catacombs · 11. | Brief, step 5. |

Wall perfection in this scene is not a goal; learning is (next section).

## Re-prioritization: the goal is learning, not this scene

Added 2026-10-22 18:12. The user clarified that walls in this scene do not matter. The goal is for the app to keep learning the wall style they prefer and to produce better walls in new scenes and new versions. The Cathedral run is therefore read as evidence of a learning failure, and the learning fixes were put ahead of the cost and time fixes.

### What the learning loop did with this feedback

| Observation | Evidence |
| --- | --- |
| V2's three notes taught the guide nothing | All three ended `completed_no_change`. Region 01 ("dont draw windows on the walls") was judged local: "does not establish a preference for future drawings". Regions 02 and 03 proposed no rule at all (unchanged). The analysis cost 14.0K + 18.4K + 13.7K input tokens. |
| The same wall feedback keeps coming back | 28 wall-related notes on 18 scenes between Oct 16 and Oct 22. About a dozen (my count from the comments) ask for the sides of vertical walls to be shown. Only 7 produced a guide version; 16 ended no change. The newest scene still has the problem. |
| Rules exist, the image still ignores them | Region 03 found nothing to add because the guide already says it, three times. Text rules are not changing the geometry the image model draws. |
| The wall rules contradict each other | The guide holds 6 wall rules across 5 sections, 3 of them one-line highlight rules appended on the same topic. "Keep masonry walls low-profile and avoid exaggerated vertical faces" conflicts with "show clear side faces from top to ground". The Output check also asks the model to check "wall faces" before finishing, which a one-pass image model cannot do. |
| This was already in the Oct 20 review | It proposed merging learned rules by topic with a conflict check (its Phase 7) and "whole scenes for style, tiles and sprites for production" (its Phase 9), plus a style-anchor reference. The brief takes the wall-specific parts of those. |

So more text rules are the wrong lever. The user's own wording, "like in RimWorld, where the sides show", is a visual target, and the Catacombs note ("great drawing of the wall right side. try doing the same to the left side") shows a good wall already exists in the library. A saved image anchor carries that look better than another sentence.

## From findings to fixes

Each finding in this doc maps to one step of the **Wall Learning — Implementation Brief**, which holds the files, tests and limits. The brief's order follows the decision above: learning first, cost and time second.

| Finding | Fix, in one line | Brief step |
| --- | --- | --- |
| Reproducing V2 needs a fixed starting point | Offline fixtures of the V2 run and the learning situation | 1 |
| Wall rules contradict each other; the Output check asks the model to check wall faces | One merged wall rule; drop "wall faces" from the Output check | 2 |
| The user cannot see or steer what the app remembers | Show the review outcome per note; a button to force "remember for all future scenes" | 3 |
| Region 02 was rewritten into a narrower instruction | Keep relative wording; make the instruction editable | 4 |
| Text rules do not move the wall geometry | Saved image anchors of walls the user likes | 5 |
| The same note keeps coming back although a rule exists | Count repeats per rule across scenes | 6 |
| 18 slider changes diluted 3 notes | Apply only sliders tied to the submitted notes; defer the rest visibly | 7 |
| Nine images, four of them near-identical scenes | One clean close-up per correction | 8 |
| 75% of the time went to serial checks | Run the overview and detail checks together | 9 |
| No evidence yet that the app is learning | A free wall-notes-per-scene metric and a small paid benchmark | 10 |
| The review ended with no next step | Offer one concrete next action (optional) | 11 |
| Camera text and the wall-face request were never reconciled | Name the two-face wall convention (optional) | 12 |

## Summary

V2 changed almost nothing you asked for. 98.4% of its pixels moved by less than 40/255 (mean absolute RGB difference per pixel). The biggest visible difference is a global recolor (mean saturation +23%, brightness +15%), which came from the sliders, not from your notes.

Only one of the three notes landed: the apse window removal. The other two failed for structural reasons, not bad luck.

**Corrections to the first draft.** The claim that the left perimeter wall came back "pixel-identical" was wrong: on strip x 68–108, y 125–900 only 0.01% of pixels are exactly equal and the mean absolute difference is 16.5/255, which is the global recolor. The geometry is unchanged, the pixels are not. The claim that opposing wall faces "can't be done" was also too strong: a stylized two-face sprite is possible, and the real defect is that the prompt asks for it while the camera policy forbids it (see cause 3).

This revision was cross-checked against an independent implementation plan written by another agent. What was adopted and what was dropped is listed under *Review of the other plan*.

## Why it took long

About 75% of the 3m45s went to checking, not drawing.

| Phase | Time |
| --- | --- |
| Image generation (edit, medium quality) | 49 s (V1 took 37 s) |
| Overview check pass | 73 s |
| Detail check pass | 95 s |
| **Total** | **\~3 min 45 s** |

- The two check passes ran one after the other, only so the detail pass could reuse about 5K cached tokens from the overview. Running them in parallel would cut about 70 s.
- Each pass graded 21 items and produced 4.8K and 6.7K output tokens (about 4.3K of it reasoning). Most items were +1 slider nudges that can't be seen. The two passes disagreed on 9 of the 21.
- The final status was `needs_changes`, but no automatic repair job was created. The 3 minutes of checking produced nothing usable.

## Why it ignored the feedback

Four separate causes, each enough on its own to weaken the edit.

### 1. Three notes mixed in with 18 slider changes

The request carried `control_requests` for saturation, warmth, texture, svg\_style, gradients, accents, contact shadows, ground variation, terrain overlays, tree crown, lighting, wall\_height −2→−8 and wall\_faces 8→20. It also included `water_detail`, `water_depth` and `natural_boundaries` on a scene with no water. Roughly half of the rewritten image prompt (`revised_prompt`) is about style. The edit model did the cheap, global part (recolor) and kept the geometry from the parent.

### 2. Region 02 was misread before it reached the image model

The lasso covers the ruined NE chapel wall on the left and the intact garden enclosure wall on the right, so "the left one here vs the right one highlighted" compares those two. The instruction model rewrote it as "the left and right outer walls of the chapel". The same prompt also says to keep the "roofless nave, rubble… existing identities", and the scene brief is *desecrated*. The model got "regularize the ruin" and "preserve the ruin" at once, and kept the ruin.

### 3. Region 03 contradicts the camera rules

The `cardinal-wall-faces-v1` diagram asks for both opposite side faces on every wall run. The protected policy in the same prompt says "orthographic… one consistent sprite perspective" and the art guide allows only "a small front face". A single oblique camera shows one side of a wall; showing both is an unfolded, stylized convention. That convention is legitimate, but the prompt never declares it as an exception, so generation and checking pull against each other.

- V1's own prompt already demanded both faces and the result failed there too; V2 repeated it more strongly and the wall geometry stayed the same (pixels shifted only by recolor).
- wall\_height went down (−2→−8) while wall\_faces went up (8→20). Narrower faces and wider faces were requested together, with nothing to say which wins.
- Both checkers marked the face requirements unmet (`left_lateral_face`, `right_lateral_face`, `north_lateral_face`, `south_lateral_face`, `corner_junction_continuity`) and the wall\_height outcome unmet, so the failure is visible to the pipeline; it just produced no next step.

### 4. Too many images, too many copies of the same scene

V2 sent 9 images, including 4 full-resolution copies of the scene: the parent plus 3 near-identical tinted region guides. That raised image input tokens from 896 to 9,203 and makes it harder for the edit model to tell which image is the canvas.

## Measurement definitions

Use these exactly when comparing V1 and V2, so numbers stay comparable.

- Pixel change: per-pixel mean of the absolute RGB channel differences; "changed" means more than 40/255. V1 to V2: 1.6% of pixels changed; mean difference 11.6/255.
- Color shift: mean PIL HSV channels over the whole image. Saturation 77.8 → 96.0 (+23%); value 69.2 → 79.3 (+15%).
- Left perimeter wall: strip x 68–108, y 125–900 of the 1536×1024 image; 0.01% exactly equal pixels; mean absolute difference 16.5.
- Timings: image generation 49 s; overview check 73 s; detail check 95 s (from saved timestamps).

## Review of the other plan

An independent plan by another agent was compared with this one. It was careful with evidence and I adopted several points; I dropped its ordering and some of its process weight.

| Point | Verdict | Why |
| --- | --- | --- |
| Filtering `control_requests` is not enough; `compose()` also reads targets | Adopted (brief, step 7) | Correct and easy to miss. |
| Defer sliders, never discard; one-unit changes are real | Adopted (step 7) | Controls are absolute and unbounded. |
| Validate each crop on its own; one bad crop must not drop another | Adopted (step 8) | Safe fallback per correction. |
| Parallel checks as a separate frozen policy with durable per-pass evidence | Adopted (step 9) | Keeps `conditional` and old jobs untouched. |
| Do not auto-repair on `needs_changes`; show the stop reason and a next action | Adopted (step 11, optional) | Keeps cost under user control. |
| Define every measurement and mark unverified claims | Adopted | Fixed the "pixel-identical" claim. |
| Build on the existing masked-repaint, crop and conditional-check paths | Adopted (steps 8, 9) | Avoids duplicate machinery. |
| Editable contract UI with revision hashes as a P0 step | Reduced to step 4 | Only Region 02 needs it; a visible, editable instruction covers it. |
| Versioned correction / style / combined refinement plan | Reduced to step 7 | A single opt-in flag is enough. |
| Benchmark serial vs parallel vs conditional before enabling | Dropped | The passes are independent; measure latency once in the live check. |
| Wall convention as a P0 preparation step with comparison examples | Replaced by step 12 (optional) | It is a decision; default it and let the user veto. |
| Five slices, each with its own review gate | Replaced by 12 numbered steps | Same safety, less ceremony; packaging still runs per change as AGENTS.md requires. |
| Tile compositor deferred as a later deliverable | Replaced by step 5 (wall style anchors) | The user lifts single assets, so a saved wall anchor feeding the tile workflow serves the goal better than compositing a scene. |

## Considered and parked

- **Masked repaint of scene walls.** Edit only the wall strips with the existing mask path. Parked: the scene is not shipped, so exact wall geometry in it buys little. Reopen only if scene walls become a deliverable, and then measure change outside the mask instead of assuming preservation.
- **Image quality `high`.** The app fixes `medium`. A one-variable test is worth it only if results show a detail limit rather than an instruction limit.
- **Tile compositor design.** The user's first choice among the spikes. Re-read, after the goal changed, as "how a wall in a scene becomes a clean wall tile asset" and folded into the wall style anchors that feed the existing wall tile workflow.
- **Scene-level wall compositor.** Superseded by the same anchors.
- **Serial vs parallel vs conditional benchmark.** Dropped: the two passes are independent, so one live timing is enough.

## Corrections found when checking the plan against the code

The first version of the plan was checked against the repository on 2026-10-22. What changed as a result:

- The user's literal comment is already sent to the image model, so the planned extra field was dropped. The real gap is that the derived instruction cannot be edited.
- The existing occurrence counter counts duplicate lines inside the guide text, not repeated notes. Stored `covered` review decisions are the real signal for "a rule exists but the note came back".
- The conflict check is already part of the review contract; the plan only needs to test it, not build it.
- A global style anchor would have been dropped for wall tile scenes by the reference filter, and has to come after the Parent image, which must stay first.
- The approved wall rule contains the word "footprint", which the protected-rule filter treats as protected. A later automatic replacement of that rule will return `conflict`; manual edits still work. Left for the user to decide.
- A slider is "named by a wall target" through the same text test the notes use, not through a key. This is checked against the V2 fixture before it is relied on.
- The earlier plan's checker criterion "cap narrower than each face" is not in the code and may disagree with the approved rule ("faces never overpower the cap"). Left as an open decision for the optional convention step.

## Evidence anchors

- Scene `ded1ec6f455f469ebcc653a3c52e33cf`, title "Desecrated Cathedral Close · 30".
- V1: job `650159c75b3d408fb91f6cd8a18e22c5`, revision `0e05f1bb1ee24f6fa7bb08ba637114fb`.
- V2: job `3a72cace06f24eeb811a77e84cd265af`, revision `a7ec599db2f249be9f671579b79b1517`, parent = V1.
- Annotations: Region 01 `30af0c3d…` (windows), Region 02 `6e1d16fd…` (wall consistency), Region 03 `e3e51dea…` (wall faces).
- Local records under `data/library/jobs/3a72cace…/`: `request.json`, `response.json`, `correction-review.json` (21 items, 2 assessments, 9 disagreements), `references/00–08.png`, `generated.png`. Runtime evidence, git-ignored, not portable fixtures.
- Image call settings: `provider.ts` fixes quality `medium`, size 1536×1024; V2 image-tool input tokens 10,184 (9,203 image tokens) vs V1 1,713 (896).
- The other agent's plan: `cathedral-30-refinement-implementation-plan-2026-10-22.md`, reviewed above. Implementation instructions are in the Wall Learning — Implementation Brief.
