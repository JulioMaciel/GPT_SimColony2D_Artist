# Stronghold art direction

## Drawing language

Create an environment from a paused 2D dark medieval fantasy colony simulator. Match the master character sheet's shape design, muted color relationships, line hierarchy and modest matte cel shading. Translate its layered garments, belts, clasps and hair groups into readable construction and layered environmental forms. Use the sheet for drawing language only.

Draw crisp, deliberately constructed game assets: clear dark brown or near-black outer contours, finer interior seams, broad flat color shapes and selective stepped shading. Small props need especially readable silhouettes. Keep drawing paths clean, crisp and SVG-like rather than visibly sketchy or loose; treat path cleanliness and contour variation as separate qualities, allowing slight purposeful contour variation only inside fixed silhouettes, footprints and construction geometry without adding clutter. Every component should communicate material, construction or gameplay purpose.

Keep structural richness and surface texture separate. Preserve planks, joints, block boundaries, capstones, fastenings and broad rock facets. Keep surface marks sparse, low-contrast and selective. To reduce texture, remove fine marks and simplify interior color shapes while keeping silhouettes, contours and facet edges crisp. Never blur, smear or soften the asset as a substitute. Avoid photographic texture, grain, stippling, uniform weathering and decorative micro-detail.

## Camera and construction grid

Use a fixed orthographic, mostly top-down gameplay view. North–south is vertical; east–west is horizontal. Square ground cells remain square. Align architecture and rectangular props to the image axes. A small front face may establish depth using one consistent sprite perspective. Never rotate a chest or other rectangular asset diagonally to reveal its sides. No isometric projection, tilted map, horizon, vanishing point or cinematic camera.

Use one invisible square grid with a fixed cell size and origin. Assign every placed object a whole-cell footprint and snapped ground anchor before drawing it. Repeat footprint sizes and anchor conventions for matching assets. Furniture, benches, containers and other separate gameplay objects retain distinct footprints; do not fuse them into composite clutter. Walls follow cell rows and columns; doors replace wall cells. Paths use whole-cell widths and right-angle intersections. Keep walking space clear and connected.

Apply the same placement rules to all rocks, rubble, trees, shrubs and perimeter vegetation. Natural silhouettes can be irregular inside their footprints; natural arrangements use irregular patterns of occupied and empty cells. Rivers, shorelines and pools occupy grid cells, with orthogonal runs, stepped banks and restrained irregularity within those cells. Follow any supplied placement blueprint.

The construction grid is a placement rule, never a surface pattern. Do not draw world-grid lines, footprint boxes, checkerboard grass or dirt, repeated square ground patches or cell-boundary seams on natural terrain. Distinguish soil, grass and water through continuous, quiet material variation. Visible masonry seams belong only to constructed walls and paving.

## Materials and gameplay readability

- Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear. Show two distinct, restrained left and right masonry side faces on north–south wall runs, with both planes readable at gameplay size; low-profile proportions keep their apparent height balanced with the narrow cap and surrounding ground, without replacing either plane with an edge, seam or shadow. Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells.
- Natural rocks: distinct silhouettes and a few broad, crisp facets; quiet interior mottling. Where a rocky boundary is needed, favor a formation of individual rocks over a broad exposed cliff face. Keep loose rubble in compact, intentional clusters.
- Wood: warm plank faces, dark frames, readable joints and modest hardware. Keep repeated built props consistent in proportions and perspective.
- Plants: distinct silhouettes for each plant type, layered leaf groups and restrained species-specific variation. Keep individual plants and their occupied cells legible. Subdue background foliage; give interactive plants slightly stronger silhouettes. Use muted blossoms or fruit sparingly.
- Terrain: subtle biome-specific material cues with open, quiet areas. Paths can be slightly lighter and more worn. Use irregular muted moss sparingly on suitable exterior terrain, avoiding smeared overlays on constructed floors. Add puddles only where wet conditions warrant them.
- Water: restrained blue-green depth variation and a few subtle ripples. Keep calm water mostly smooth, without reflections or glossy gradients.
- Textiles and decoration: mostly plain fabrics; restrained bedding divisions where relevant; rare simple emblems may appear as details on existing focal pieces or dungeon paving, but do not add a separate decorative prop without clear gameplay interaction. When focal tables or altars are present, keep nearby torches clear of them. Ruin debris should correspond to plausible placeable gameplay objects; avoid arbitrary fallen-timber decoration.

Use single-level, roofless furnished cutaways when buildings are present. Keep interiors readable without roof transparency, unnecessary roof-support clutter or upper floors. Scene-specific subjects, object counts and density come from the brief; material preferences do not require adding those objects.

## Palette and illumination

Use charcoal stone, weathered warm wood, subdued olive and forest greens, restrained burgundy and occasional dull ochre. Adapt local hues to the biome while preserving muted relationships, clear midtones and material separation. Establish darkness through palette and architecture while keeping gameplay forms readable.

Use even ambient illumination, modest matte stepped shading and small contact shadows for form. Flames can retain bright local color as physical props, but add no glow, halos, bloom, cast illumination or localized light pools to nearby surfaces. Avoid elaborate gradients, crushed-black masses, vignettes and cheerful saturation.

## Output check

Environment only: no characters, creatures, interface, text, labels or selection markers. Before finishing the single requested PNG, check the camera, cardinal prop orientation, shared grid anchors including perimeter objects, wall faces, quiet natural terrain, crisp texture simplification and readability at reduced gameplay scale. Check each explicit requested correction against the visible result. This check does not request another generation.

<!-- BEGIN HIGHLIGHT LEARNING c2b37aef83f342acadef9703144a0d8a -->
## Explicit preference from highlighted feedback
- Avoid crowding image perimeters with huge populations of nature; expand the art outward from the center in world-grid alignment.
<!-- END HIGHLIGHT LEARNING c2b37aef83f342acadef9703144a0d8a -->

<!-- BEGIN HIGHLIGHT LEARNING f073f36274b44a339f0ab478134066d8 -->
## Explicit preference from highlighted feedback
- Keep trees top-down and sized and placed to fit the world grid; avoid massive, sprawling tree sprites.
<!-- END HIGHLIGHT LEARNING f073f36274b44a339f0ab478134066d8 -->

<!-- BEGIN HIGHLIGHT LEARNING 58b7ab8a805b4f3caeaa09dda9cf1c12 -->
## Explicit preference from highlighted feedback
- Avoid packing many foliage types together; use fewer, clearer plant groupings with gaps.
<!-- END HIGHLIGHT LEARNING 58b7ab8a805b4f3caeaa09dda9cf1c12 -->

<!-- BEGIN HIGHLIGHT LEARNING d22a007ae4f94e8594571f97c80d645f -->
## Explicit preference from highlighted feedback
- Fit each harvest crop within one tile, without overlapping the crop above it.
<!-- END HIGHLIGHT LEARNING d22a007ae4f94e8594571f97c80d645f -->

<!-- BEGIN HIGHLIGHT LEARNING c6de280bccd34c1e97ed975067946e10 -->
## Explicit preference from highlighted feedback
- Include props only when they have a clear gameplay interaction; omit purely decorative props.
<!-- END HIGHLIGHT LEARNING c6de280bccd34c1e97ed975067946e10 -->

<!-- BEGIN HIGHLIGHT LEARNING f05434427f0d448bba8cb1a5f1cd1480 -->
## Explicit preference from highlighted feedback
- Make doors clearly visible at building entrances.
<!-- END HIGHLIGHT LEARNING f05434427f0d448bba8cb1a5f1cd1480 -->

<!-- BEGIN HIGHLIGHT LEARNING d0ef54ad0d29416f920cfcfaf25ba7ac -->
## Explicit preference from highlighted feedback
- In top-down scenes, keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground.
<!-- END HIGHLIGHT LEARNING d0ef54ad0d29416f920cfcfaf25ba7ac -->

<!-- BEGIN HIGHLIGHT LEARNING 357d7ccd1b22442dbf9f3319e470927b -->
## Explicit preference from highlighted feedback
- For walls, retain a narrow cap and show two readable masonry faces, including at gameplay size.
<!-- END HIGHLIGHT LEARNING 357d7ccd1b22442dbf9f3319e470927b -->

<!-- BEGIN HIGHLIGHT LEARNING 9568ab4bbc8a459681f0ba2fe9959ea3 -->
## Explicit preference from highlighted feedback
- Cliffs, like other natural rocks, must occupy snapped whole world-grid tiles and stay within their assigned footprints.
<!-- END HIGHLIGHT LEARNING 9568ab4bbc8a459681f0ba2fe9959ea3 -->

<!-- BEGIN HIGHLIGHT LEARNING 513668c2cecb4ab88b4243de030f5165 -->
## Explicit preference from highlighted feedback
- Render cliffs from a more directly overhead angle, with top surfaces more prominent than side faces.
<!-- END HIGHLIGHT LEARNING 513668c2cecb4ab88b4243de030f5165 -->

<!-- BEGIN HIGHLIGHT LEARNING e72a1a07985e488894c4307fc43d2ff5 -->
## Explicit preference from highlighted feedback
- Keep wall tops thin and show clear side faces from top to ground on vertical wall runs.
<!-- END HIGHLIGHT LEARNING e72a1a07985e488894c4307fc43d2ff5 -->

<!-- BEGIN HIGHLIGHT LEARNING f1c41a5a00b2489c92e8a2e01230d513 -->
## Explicit preference from highlighted feedback
- Prefer clean, crisp SVG-like rendering over visibly hand-drawn linework.
<!-- END HIGHLIGHT LEARNING f1c41a5a00b2489c92e8a2e01230d513 -->

<!-- BEGIN HIGHLIGHT LEARNING 6385c290c6f9475a8ceae2141286d648 -->
## Explicit preference from highlighted feedback
- Give in-scene assets clearly defined, stronger outlines.
<!-- END HIGHLIGHT LEARNING 6385c290c6f9475a8ceae2141286d648 -->