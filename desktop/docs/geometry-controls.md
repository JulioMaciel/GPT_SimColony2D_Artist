# Geometry, terrain and preview controls

Scenes has nine additional optional controls. Each defaults to **Current / inherit** (zero), accepts signed absolute weights with one-unit buttons, resets individually and has distinct Less/More painted hover samples. They join the existing eight optional controls; Scenes now has 38 numeric controls. Creatures retains its ten controls.

All seventeen optional scene parameters and Outline hierarchy use bundled artistic comparison images in `resources/references/property_samples/`, with Less on the left and More on the right. Wall side-face exposure has an original painted comparison with deliberately different cap-to-face proportions. Its two upright panels retain their natural 3:4 proportions in the preview to show the full wall without stretching or cropping. Its prompt records the reference geometry and generated composition. The two shared creature parameters have their own character comparisons in `resources/references/creature_property_samples/`. Generation prompts or reference provenance are saved with the assets. Hover samples in both modules are now 297 pixels square instead of 198, a 50% increase in each dimension, and shrink only when the available window space requires it. Keyboard focus opens the same previews; Escape dismisses them.

| Control | Adjusted property | Required consistency |
| --- | --- | --- |
| Wall apparent height | Lower or taller visible wall faces | One shared apparent height for matching orientations; preserve cap-to-face balance and actual opposite faces |
| Natural-boundary squareness | Natural versus clearly stepped silhouettes | Cliffs, mountains and riverbanks retain common grid anchors, orientation and occupied footprints, including the perimeter |
| Ground detail density | Amount of small drawn ground marks | Crisp edges; no added debris objects, paving seams or changes to building texture |
| Water depth readability | Shallow-to-deep matte tonal separation | Existing level, banks, color family and ripple amount remain |
| Terrain overlay amount | Number and coverage of secondary visual ground-cover patches | Existing terrain types and gameplay footprints remain; paths, floors and entrances stay clear |
| Wall side-face exposure | Broader cap and less exposed sides → narrower cap and wider exposed sides | Repartition projected surface widths inside the same total wall width; keep height, camera, shading and both actual opposite faces |
| Prop isolation | Clear visual padding within each prop footprint | Preserve counts, identity, anchors, scale consistency and paths; larger props retain larger footprints |
| Tree crown exposure | Crown versus visible trunk | One fixed overhead sprite camera, scale, species and footprint for matching trees |
| Lighting directionality | Ambient versus coherent directional form shading | One shared direction; no new sources, emitted light, glow or long shadows |

The direction selector below Lighting directionality stores a compass direction separately from its weight. It is used only when directionality is positive. Current / inherit retains an established direction, with north-west as the fallback if none exists. Choosing a direction while the amount inherits does not activate directional shading. Settings, drafts, frozen requests and retries retain the selection.

These controls override only their declared rendering properties. Camera, grid alignment, footprints, required wall planes, object identities and crispness stay mandatory. Existing art-guide documents and saved artwork are not rewritten. No image generation is required to display hover samples.

Wall side-face exposure retains the saved `wall_faces` key and signed weights. Current / inherit preserves the parent's proportions; negative values broaden the top cap and positive values narrow it to expose more of both side faces. This replaces the former tone/contrast interpretation of Wall face prominence. Wall apparent height remains a separate control.

## Wall corrections in either orientation

Explicit human wall-side feedback can target north–south runs, east–west runs or all orientations. Later human scope changes take precedence; one-sided requests, removals and instructions to preserve wall geometry opt out of the both-face construction workflow.

North–south-only requests retain the original reference and three feature names for compatibility. Horizontal runs use north face, south face and their own narrow cap. Mixed requests check all six planes plus shared apparent-height consistency and corner/junction continuity. A missing required plane cannot pass through an overall success claim. Nonexistent junctions are assessed as not applicable with an explanation rather than invented.

The new cardinal reference shows straight runs, an exposed corner and a door gap. Original per-correction axes and feature lists freeze with the request. Targeted repaint localization follows those axes and the requested wall materials, including short runs and freestanding walls. Regions split at door gaps and keep corners/intersections compact; unrelated walls, fences, paths and furniture are excluded. Existing area limits, frozen masks, cleared canvases, retry reuse and no-progress stops remain.

`resources/references/cardinal-wall-faces.png` is generated by `tools/render-cardinal-wall-reference.ps1`. It is an engineering construction diagram, never a replacement drawing style. Diagram labels are excluded from generated artwork.

## Preview tools

**Preview sampling** offers the existing automatic behavior, crisp pixels, or smooth preview. This is a global display preference, available in both modules. It changes canvas sampling only, not saved PNGs, exports, generation instructions or artwork.

Turning on the preview grid exposes cell size and X/Y origin in source-image pixels. Calibration is saved per drawing; comparison panes use the corresponding drawing's saved calibration. Defaults remain 32 pixels and origin 0,0. At small zoom levels, lines are thinned by whole-cell multiples. Reset overlay restores those defaults. This manual overlay neither controls nor certifies a generated world grid.

Use **1:1** and crisp pixels to distinguish softness already in the PNG from downsampled preview smoothing. A global blur control is deliberately not introduced; crispness remains a drawing requirement.

## Validation limits

Automated tests use isolated libraries and mocked generation. They cover persistence, signed directions, independent plane checklists, request freezing, cardinal repaint scope, masks, preview preferences and hover samples. They do not establish live geometric compliance or a visual-quality success rate. Earlier live wall trials remain relevant evidence that correct instructions and diagrams alone do not guarantee the intended image result.
