# V2 Post-mortem — Desecrated Cathedral Close · 30

Oct 22, 2026 · @Juketo

## Summary

V2 changed almost nothing you asked for. Over 98% of its pixels moved by less than 40/255. The biggest visible difference is a global recolor (mean saturation +23%, brightness +15%), which came from the sliders, not from your notes.

Only one of the three notes landed: the apse window removal. The other two failed for structural reasons, not bad luck.

## Why it took long

About 75% of the 3m45s went to checking, not drawing.

| Phase | Time |
| --- | --- |
| Image generation (edit, medium quality) | 49 s (V1 took 37 s) |
| Overview check pass | 73 s |
| Detail check pass | 95 s |
| **Total** | **\~3 min 45 s** |

- The two check passes run one after the other in `studio.ts:1068`, only so the detail pass can reuse about 5K cached tokens from the overview. Running them in parallel would cut about 70 s.
- Each pass graded 21 items and produced 4.8K and 6.7K output tokens (about 4.3K of it reasoning). Most items were +1 slider nudges that can't be seen. The two passes disagreed on 9 of the 21.
- The final status was `needs_changes`, but no automatic repair job was created. The 3 minutes of checking produced nothing usable.

## Why it ignored the feedback

Four separate causes, each enough on its own to weaken the edit.

### 1. Three notes mixed in with 18 slider changes

The request carried `control_requests` for saturation, warmth, texture, svg\_style, gradients, accents, contact shadows, ground variation, terrain overlays, tree crown, lighting, wall\_height −2→−8 and wall\_faces 8→20. It also included `water_detail`, `water_depth` and `natural_boundaries` on a scene with no water. Roughly half of the rewritten image prompt (`revised_prompt`) is about style. The edit model did the cheap, global part (recolor) and kept the geometry from the parent.

### 2. Region 02 was misread before it reached the image model

The lasso covers the ruined NE chapel wall on the left and the intact garden enclosure wall on the right, so "the left one here vs the right one highlighted" compares those two. The instruction model rewrote it as "the left and right outer walls of the chapel". The same prompt also says to keep the "roofless nave, rubble… existing identities", and the scene brief is *desecrated*. The model got "regularize the ruin" and "preserve the ruin" at once, and kept the ruin.

### 3. Region 03 contradicts the camera rules

The `cardinal-wall-faces-v1` diagram asks for both opposite side faces on every wall run. The protected policy in the same prompt says "orthographic… one consistent sprite perspective". Both sides of a wall can't be seen from one oblique sprite camera; it only works as an unfolded or perspective-from-above view.

- V1's own prompt already demanded this and it failed there too.
- V2 repeated it more strongly, and the left perimeter wall came back pixel-identical.
- wall\_height went down while wall\_faces went up, which pulls in opposite directions.

### 4. Too many images, too many copies of the same scene

V2 sent 9 images, including 4 full-resolution copies of the scene: the parent plus 3 near-identical tinted region guides. That raised image input tokens from 896 to 9,203 and makes it harder for the edit model to tell which image is the canvas.

## Fixes, highest impact first

1. **Send notes and slider changes in separate generations.** When notes are present, include only the sliders they need. Skip sliders that are no-ops for the scene (water) and ±1 nudges.
2. **Let the user approve the rewritten instruction before generating.** That is where Region 02 went wrong.
3. **Treat walls as geometry, not a prompt.** `provider.ts` already supports `input_image_mask`, so use a masked edit limited to the wall strips. Better still, composite walls from tile sprites, since they are grid tiles in the game anyway. Also decide whether "both faces" is really the target look, given the one-perspective sprite camera.
4. **Send a crop for each note, not a full-size guide.** Keep the clean crops plus normalized bounds and drop the three full-scene guides.
5. **Make checking cheaper.** Run the two passes in parallel and grade only notes plus visible sliders. Either auto-queue a repair on `needs_changes`, or skip the second pass when the first already says unmet.
