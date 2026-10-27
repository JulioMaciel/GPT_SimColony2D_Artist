# Stronghold art direction

## Drawing language

Create an environment from a paused 2D dark medieval fantasy colony simulator. Use the environment art guide and the selected scene references for readable environmental forms, muted color relationships, line hierarchy and modest matte cel shading. Character master sheets belong to the creature module and are not scene references.

Render environments with clean, crisp SVG-like contours, broad flat matte color areas and sparse, low-contrast surface marks. Use this treatment across wood, stone, natural ground and foliage. Give standalone assets, including trees and rocks, strong dark outer contours with prominence comparable to built props, and finer interior divisions. Every component should communicate material, construction or gameplay purpose. SVG describes drawing treatment; output remains PNG.

Keep structural richness and surface texture separate. Reduce grain and small surface-color variations while preserving silhouettes, material identity, plank divisions, joints, masonry boundaries, capstones, hardware, broad rock facets and distinct leaf groups. Surface texture may deliberately restore selective material marks without undoing clean contours or broad color areas. Never blur, smear or soften the asset as a substitute. Avoid photographic noise, stippling, uniform weathering and decorative micro-detail.

## Camera and construction grid

Use a fixed orthographic, mostly top-down gameplay view. North–south is vertical; east–west is horizontal. Square ground cells remain square. Align architecture and rectangular props to the image axes. A small front face may establish depth using one consistent sprite perspective. Never rotate a chest or other rectangular asset diagonally to reveal its sides. No isometric projection, tilted map, horizon, vanishing point or cinematic camera.

Use one invisible square grid with a fixed cell size and origin. Assign every placed object a whole-cell footprint and snapped ground anchor before drawing it. Repeat footprint sizes and anchor conventions for matching assets. Furniture, benches, containers and other separate gameplay objects retain distinct footprints; do not fuse them into composite clutter. Walls follow cell rows and columns; doors replace wall cells. Paths use whole-cell widths and right-angle intersections. Keep walking space clear and connected.

Apply the same placement rules to all rocks, rubble, trees, shrubs and perimeter vegetation. Natural silhouettes can be irregular inside their footprints; natural arrangements use irregular patterns of occupied and empty cells. Rivers, shorelines and pools occupy world-grid cells. By default, give their visible banks restrained natural bends and irregular contours within the assigned occupied cells, rather than conspicuous square steps. Apply the same natural contour treatment to rock formations that serve as natural walls, while preserving snapped whole-cell footprints and the mostly overhead view. Keep the grid origin, cell size, cardinal layout and gameplay connections fixed. Natural-boundary squareness may deliberately emphasize cell steps within those footprints. Follow any supplied placement blueprint.

The construction grid is a placement rule, never a surface pattern. Do not draw world-grid lines, footprint boxes, checkerboard grass or dirt, repeated square ground patches or cell-boundary seams on natural terrain. Distinguish soil, grass and water through continuous, quiet material variation. Visible masonry seams belong only to constructed walls and paving.

## Materials and gameplay readability

- Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear.
- Walls: keep masonry walls low-profile. Every wall run, vertical or horizontal, shows a narrow continuous cap and two short, readable lateral faces (left and right on vertical runs, north and south on horizontal runs) with visible block courses. Faces stay thin and never grow tall enough to overpower the cap or hide the cell above. Walls follow whole cells and straight cardinal axes, with no diagonal runs.
- Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells.
- Natural rocks: give loose individual rocks distinct silhouettes and a few broad, crisp facets, with quiet interior mottling. For rock formations that serve as natural walls, default to a continuous geological mass with connected broad facets and a restrained irregular outer contour, rather than a row of separately outlined boulders. Preserve the assigned occupied world-grid cells; do not insert separations merely to reveal cell boundaries. Keep the established mostly overhead view and apparent height, with top surfaces more prominent than side faces. Keep loose rubble in compact, intentional clusters. During refinement, preserve existing rock-object separation and geological continuity unless an explicit request targets their conversion; changing boundary squareness alone does not fuse separate rocks.
- Wood: warm plank faces, dark frames, readable joints and modest hardware. Keep repeated built props consistent in proportions and perspective.
- Plants: distinct silhouettes for each plant type, layered leaf groups and restrained species-specific variation. Keep individual plants and their occupied cells legible. Standalone trees, shrubs and rocks retain strong outer contours comparable to built props. Keep continuous ground cover and distant background masses quiet; natural material alone does not make an object background. Use muted blossoms or fruit sparingly.
- Terrain: subtle biome-specific material cues with open, quiet areas. Paths can be slightly lighter and more worn. Use irregular muted moss sparingly on suitable exterior terrain, avoiding smeared overlays on constructed floors. Add puddles only where wet conditions warrant them.
- Water: restrained blue-green depth variation and a few subtle ripples. Keep calm water mostly smooth, without reflections or glossy gradients.
- Useful built assets: default doors, chests, furniture and their frames to plain functional construction. Preserve readable plank divisions, joints, hinges, bolts and working fasteners. Do not add ornamental carvings, decorative metal motifs or purely ornamental bands by default, including on focal versions of those assets. An explicit decoration request or a scoped Decorative trim adjustment may change ornament on the existing object while preserving its function, construction, footprint and identity. During refinement, preserve existing parent decoration unless the request changes it.
- Textiles and decoration: mostly plain fabrics; restrained bedding divisions where relevant; rare simple emblems on other focal pieces or dungeon paving, excluding doors, chests, furniture and their frames by default. When focal tables or altars are present, keep nearby torches clear of them. Ruin debris should correspond to plausible placeable gameplay objects; avoid arbitrary fallen-timber decoration.

Use single-level, roofless furnished cutaways when buildings are present. Keep interiors readable without roof transparency, unnecessary roof-support clutter or upper floors. Scene-specific subjects, object counts and density come from the brief; material preferences do not require adding those objects.

## Palette and illumination

Use charcoal stone, weathered warm wood, subdued olive and forest greens, restrained burgundy and occasional dull ochre. Adapt local hues to the biome while preserving muted relationships, clear midtones and material separation. Establish darkness through palette and architecture while keeping gameplay forms readable.

Use even ambient illumination with subtle matte stepped form shading, keeping top planes, side planes and overlapping forms readable, plus small contact shadows. Pronounced shared directional bias is not the default; Lighting directionality may deliberately adjust face-orientation bias without changing ambient brightness, shading depth or contact shadows. Flames can retain bright local color as physical props, but add no glow, halos, bloom, cast illumination or localized light pools to nearby surfaces. Avoid elaborate gradients, crushed-black masses, vignettes and cheerful saturation.

## Output check

Environment only: no characters, creatures, interface, text, labels or selection markers. Before finishing the single requested PNG, check the camera, cardinal prop orientation, shared grid anchors including perimeter objects, quiet natural terrain, crisp texture simplification and readability at reduced gameplay scale. Check each explicit requested correction against the visible result. This check does not request another generation.
