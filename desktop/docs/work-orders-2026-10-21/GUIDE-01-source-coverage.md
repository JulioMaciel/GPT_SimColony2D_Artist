# GUIDE-01 source coverage and semantic difference

Status: unpromoted candidate; no human approval or visual pass is implied.

## Frozen source identity

- Applied scene guide: `537628a3733649fca54cd8feb9945437` (created 2026-10-19T20:27:45Z); guide SHA-256 `abd2294a4aeb9a5264c6f4c6b16e2637ea4e6b2f88c80f9e85f0af420d1bd449`.
- Source manifest: `data/library/library.json`; SHA-256 `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd` before and after candidate generation. Read-only integrity check passed.
- Bundled seed: `desktop/resources/ART_DIRECTION.md` is byte-for-byte equal after trimming to the active guide's 6,281-character base section. The candidate retains that base except for the three explicit clarifications below.
- Active coverage: 83 of 83 source rules mapped; 80 retained verbatim and 3 clarified. All 13 learned-source contributions retained. No source contribution was removed.
- Candidate: [GUIDE-01-candidate.md](GUIDE-01-candidate.md), 10444 characters, SHA-256 `f0e49e543c34f6f9fc8ac6c5f5f83da46e8d434d96d4feafc31023b2f82fec19`. The source guide was 9889 characters; this is a candidate comparison, not a shortening or optimization claim.

## Precedence and protected constraints

The scene prompt's `GENERATION_AUTHORITY_POLICY` in `desktop/src/main/prompts.ts` ranks protected camera/grid/output/module constraints above user edits; within those constraints, the latest explicit user correction governs, named controls govern only their property and outrank saved guide preferences, and saved explicit preferences outrank score-inferred preferences and baseline style. The current explicit SVG-like highlight preference therefore takes precedence over the lower-priority seed's general hand-inked variation for line quality. The candidate retains bounded contour variation as a separate shape quality.

The candidate text leaves protected policy outside the editable guide. `LOCKED` in `desktop/src/main/prompts.ts` remains authoritative for environment-only output, fixed orthographic/top-down camera, axes, square cells, invisible shared grid, whole-cell footprints, snapped anchors, cardinal props, cell-width/right-angle paths and door cells. `SAFETY`, `GENERATION_INSTRUCTIONS`, `CORRECTION_CHECK_POLICY` and `desktop/src/shared/wall-target.ts` remain unchanged, including reference roles, one-PNG output and explicit wall-side correction handling. No protected source or geometry was rewritten.

The wall-control scope in `desktop/src/shared/direction-parameters.ts` keeps one apparent wall height across orientations and preserves the cap/side-face balance; contour control in `desktop/src/shared/control-semantics.ts` explicitly separates contour variation from SVG path cleanliness. The candidate follows those independent scopes.

## Semantic differences

| Source rule ID | Current source wording | Candidate wording | Meaning and review state |
| --- | --- | --- | --- |
| `2058b493e1c9b2b86908` | Allow slight hand-inked variation inside exact construction geometry. | Keep drawing paths clean, crisp and SVG-like rather than visibly sketchy or loose; treat path cleanliness and contour variation as separate qualities, allowing slight purposeful contour variation only inside fixed silhouettes, footprints and construction geometry without adding clutter. | Applies the higher-priority explicit SVG-like preference to line quality while retaining slight contour variation as a separate, bounded shape quality. |
| `0700039d40b5d42b2757` | Show restrained left and right lateral faces on north–south wall runs. | Show two distinct, restrained left and right masonry side faces on north–south wall runs, with both planes readable at gameplay size; low-profile proportions keep their apparent height balanced with the narrow cap and surrounding ground, without replacing either plane with an edge, seam or shadow. | Separates overall low wall proportions from the presence and readability of both side planes; preserves the wall footprint rule and scoped correction authority. |
| `76114082892b44f8fff9` | Textiles and decoration: mostly plain fabrics; restrained bedding divisions where relevant; rare simple emblems on focal pieces or dungeon paving. | Textiles and decoration: mostly plain fabrics; restrained bedding divisions where relevant; rare simple emblems may appear as details on existing focal pieces or dungeon paving, but do not add a separate decorative prop without clear gameplay interaction. | Keeps the explicit interaction-only rule for props while proposing that an emblem may be an integrated detail of an existing focal feature; this exception remains unconfirmed for human review. |

The emblem wording is a proposal, not a resolved user preference. It interprets an emblem integrated into an already focal piece or paving as distinct from adding a purposeless standalone prop. The remaining choice for GUIDE-02/H1c is whether that integrated focal-emblem exception is intended, especially for dungeon paving without gameplay interaction. Human guide-comparison judgments remain pending. The candidate does not assert a model preference, approve itself, or change production.

## Learned-source contribution inventory

| Highlight source ID | Rule ID | Applies to | Retained source rule |
| --- | --- | --- | --- |
| `c2b37aef83f342acadef9703144a0d8a` | `4c1a66f62a46bc7ad369` | Natural populations near image perimeters and outward composition growth | Avoid crowding image perimeters with huge populations of nature; expand the art outward from the center in world-grid alignment. |
| `f073f36274b44a339f0ab478134066d8` | `9320601b6c6925828def` | Tree sprites: top-down presentation, scale and grid fit | Keep trees top-down and sized and placed to fit the world grid; avoid massive, sprawling tree sprites. |
| `58b7ab8a805b4f3caeaa09dda9cf1c12` | `36896a042e19e84beedf` | Foliage grouping and spacing | Avoid packing many foliage types together; use fewer, clearer plant groupings with gaps. |
| `d22a007ae4f94e8594571f97c80d645f` | `65cdddb46971ed239f45` | Harvest crop sprites and their placement in adjacent crop tiles | Fit each harvest crop within one tile, without overlapping the crop above it. |
| `c6de280bccd34c1e97ed975067946e10` | `a1a5b9d1fa97b59ac33d` | Props in future drawings; include only those with clear gameplay interaction. | Include props only when they have a clear gameplay interaction; omit purely decorative props. |
| `f05434427f0d448bba8cb1a5f1cd1480` | `8af835b5ad8e9ea43000` | Doors at building entrances | Make doors clearly visible at building entrances. |
| `d0ef54ad0d29416f920cfcfaf25ba7ac` | `1e36f5cd3c606ea2a595` | Masonry walls in top-down scenes | In top-down scenes, keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground. |
| `357d7ccd1b22442dbf9f3319e470927b` | `c8be3eb0002e0d8fae8b` | Masonry walls, including readability at gameplay size | For walls, retain a narrow cap and show two readable masonry faces, including at gameplay size. |
| `9568ab4bbc8a459681f0ba2fe9959ea3` | `89a4f2d6759dfd0685a6` | Cliff forms in world-grid placement | Cliffs, like other natural rocks, must occupy snapped whole world-grid tiles and stay within their assigned footprints. |
| `513668c2cecb4ab88b4243de030f5165` | `a083d4141462477cdd00` | Cliff surfaces | Render cliffs from a more directly overhead angle, with top surfaces more prominent than side faces. |
| `e72a1a07985e488894c4307fc43d2ff5` | `b4967197ab4c677bc084` | North–south masonry wall runs | Keep wall tops thin and show clear side faces from top to ground on vertical wall runs. |
| `f1c41a5a00b2489c92e8a2e01230d513` | `e775181e14fadd2e3611` | Rendering style and linework | Prefer clean, crisp SVG-like rendering over visibly hand-drawn linework. |
| `6385c290c6f9475a8ceae2141286d648` | `2453a5711fd61a8758d7` | In-scene assets | Give in-scene assets clearly defined, stronger outlines. |

## Complete active rule map

Each row maps one active rule identity to the candidate. “Retained verbatim” means its exact rule text remains in the candidate; the three clarified rows link to the replacements above.

| Active rule ID | Provenance | Applies to | Disposition | Current source rule text |
| --- | --- | --- | --- | --- |
| `53a0bdf9636a47ef1443` | seed (bundled seed) | Drawing language | Retained verbatim | Create an environment from a paused 2D dark medieval fantasy colony simulator. |
| `4d64224c15f797a3be6f` | seed (bundled seed) | Drawing language | Retained verbatim | Match the master character sheet's shape design, muted color relationships, line hierarchy and modest matte cel shading. |
| `0268c332fa0d92973362` | seed (bundled seed) | Drawing language | Retained verbatim | Translate its layered garments, belts, clasps and hair groups into readable construction and layered environmental forms. |
| `2cd9e6440183445627f7` | seed (bundled seed) | Drawing language | Retained verbatim | Use the sheet for drawing language only. |
| `d8693e8d8c2673fcf3da` | seed (bundled seed) | Drawing language | Retained verbatim | Draw crisp, deliberately constructed game assets: clear dark brown or near-black outer contours, finer interior seams, broad flat color shapes and selective stepped shading. |
| `2174ac8ef6eb94be678c` | seed (bundled seed) | Drawing language | Retained verbatim | Small props need especially readable silhouettes. |
| `2058b493e1c9b2b86908` | seed (bundled seed) | Drawing language | Clarified | Allow slight hand-inked variation inside exact construction geometry. |
| `85b70e01a6d37b6cf910` | seed (bundled seed) | Drawing language | Retained verbatim | Every component should communicate material, construction or gameplay purpose. |
| `55a126e0d45e623f4b69` | seed (bundled seed) | Drawing language | Retained verbatim | Keep structural richness and surface texture separate. |
| `1462bb0cf4f5d28c57fa` | seed (bundled seed) | Drawing language | Retained verbatim | Preserve planks, joints, block boundaries, capstones, fastenings and broad rock facets. |
| `b47b329cad05ee7e9fb4` | seed (bundled seed) | Drawing language | Retained verbatim | Keep surface marks sparse, low-contrast and selective. |
| `3ee3e6e9914079d66762` | seed (bundled seed) | Drawing language | Retained verbatim | To reduce texture, remove fine marks and simplify interior color shapes while keeping silhouettes, contours and facet edges crisp. |
| `7d09c657637d909df709` | seed (bundled seed) | Drawing language | Retained verbatim | Never blur, smear or soften the asset as a substitute. |
| `c9da5d47a90da3943a1f` | seed (bundled seed) | Drawing language | Retained verbatim | Avoid photographic texture, grain, stippling, uniform weathering and decorative micro-detail. |
| `4ad7e118218113d64860` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Use a fixed orthographic, mostly top-down gameplay view. |
| `1c869619e45a7994f2c9` | seed (bundled seed) | Camera and construction grid | Retained verbatim | North–south is vertical; east–west is horizontal. |
| `3286e7a97614dd4f0a9d` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Square ground cells remain square. |
| `f83aed90b2df96844f1b` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Align architecture and rectangular props to the image axes. |
| `811b854ed681c0bb176e` | seed (bundled seed) | Camera and construction grid | Retained verbatim | A small front face may establish depth using one consistent sprite perspective. |
| `ec7d6725dfb2db9d6590` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Never rotate a chest or other rectangular asset diagonally to reveal its sides. |
| `d8bc0a27aaa620c09d5c` | seed (bundled seed) | Camera and construction grid | Retained verbatim | No isometric projection, tilted map, horizon, vanishing point or cinematic camera. |
| `aca9af2e0004fe8cff01` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Use one invisible square grid with a fixed cell size and origin. |
| `52433f3dc62a4eb827b3` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Assign every placed object a whole-cell footprint and snapped ground anchor before drawing it. |
| `23ca593158ad237ea66d` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Repeat footprint sizes and anchor conventions for matching assets. |
| `76f6144364ce1be79bc9` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Furniture, benches, containers and other separate gameplay objects retain distinct footprints; do not fuse them into composite clutter. |
| `610c49bde007af05fcf6` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Walls follow cell rows and columns; doors replace wall cells. |
| `dedfe65393679fa0b6ab` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Paths use whole-cell widths and right-angle intersections. |
| `a1021d63e5a74ea15278` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Keep walking space clear and connected. |
| `70b96d35c3f6d8572707` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Apply the same placement rules to all rocks, rubble, trees, shrubs and perimeter vegetation. |
| `69124ff1ef0c85d081b8` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Natural silhouettes can be irregular inside their footprints; natural arrangements use irregular patterns of occupied and empty cells. |
| `c5d3b06b8b053657bc53` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Rivers, shorelines and pools occupy grid cells, with orthogonal runs, stepped banks and restrained irregularity within those cells. |
| `c1a1c4a2c9eeedb5507e` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Follow any supplied placement blueprint. |
| `df1c9965562f0c8d6ae2` | seed (bundled seed) | Camera and construction grid | Retained verbatim | The construction grid is a placement rule, never a surface pattern. |
| `8c6ccf5f3ba583f38459` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Do not draw world-grid lines, footprint boxes, checkerboard grass or dirt, repeated square ground patches or cell-boundary seams on natural terrain. |
| `d54a64fb1d6eb48d3561` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Distinguish soil, grass and water through continuous, quiet material variation. |
| `516344451f5061ac23b8` | seed (bundled seed) | Camera and construction grid | Retained verbatim | Visible masonry seams belong only to constructed walls and paving. |
| `082de87f2b4a6fa0641a` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear. |
| `0700039d40b5d42b2757` | seed (bundled seed) | Materials and gameplay readability | Clarified | Show restrained left and right lateral faces on north–south wall runs. |
| `269344500d2ace42117b` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells. |
| `138eb9a9c1c898ce21fe` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Natural rocks: distinct silhouettes and a few broad, crisp facets; quiet interior mottling. |
| `8df6d36748b1f9d3d440` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Where a rocky boundary is needed, favor a formation of individual rocks over a broad exposed cliff face. |
| `427fc7693d2a8ed6ff15` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Keep loose rubble in compact, intentional clusters. |
| `d7ca1af83c94c8fc240a` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Wood: warm plank faces, dark frames, readable joints and modest hardware. |
| `f1cf35981c9534ee5fc9` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Keep repeated built props consistent in proportions and perspective. |
| `2715305f89bf81074c3c` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Plants: distinct silhouettes for each plant type, layered leaf groups and restrained species-specific variation. |
| `f24ac2b71aa42a458177` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Keep individual plants and their occupied cells legible. |
| `d28f25f5581590ce9f6d` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Subdue background foliage; give interactive plants slightly stronger silhouettes. |
| `0a220b46155d89f45daa` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Use muted blossoms or fruit sparingly. |
| `f7a305327573fb3d9408` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Terrain: subtle biome-specific material cues with open, quiet areas. |
| `d7b5bab89809d175ded7` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Paths can be slightly lighter and more worn. |
| `ba2a0b4fb089c60ceccd` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Use irregular muted moss sparingly on suitable exterior terrain, avoiding smeared overlays on constructed floors. |
| `1f9eba5a83d05885eb0d` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Add puddles only where wet conditions warrant them. |
| `0b327dca564cb7d83d68` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Water: restrained blue-green depth variation and a few subtle ripples. |
| `65e6bfe6870e3fd0df9c` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Keep calm water mostly smooth, without reflections or glossy gradients. |
| `76114082892b44f8fff9` | seed (bundled seed) | Materials and gameplay readability | Clarified | Textiles and decoration: mostly plain fabrics; restrained bedding divisions where relevant; rare simple emblems on focal pieces or dungeon paving. |
| `bf5ff17ce6a7cb267565` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | When focal tables or altars are present, keep nearby torches clear of them. |
| `9b850581b24303398224` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Ruin debris should correspond to plausible placeable gameplay objects; avoid arbitrary fallen-timber decoration. |
| `e6c2e89355f5d2502774` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Use single-level, roofless furnished cutaways when buildings are present. |
| `349636cd78e3a89ae459` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Keep interiors readable without roof transparency, unnecessary roof-support clutter or upper floors. |
| `330e1b7bde78edac631d` | seed (bundled seed) | Materials and gameplay readability | Retained verbatim | Scene-specific subjects, object counts and density come from the brief; material preferences do not require adding those objects. |
| `fd3a0564a3339eff74c3` | seed (bundled seed) | Palette and illumination | Retained verbatim | Use charcoal stone, weathered warm wood, subdued olive and forest greens, restrained burgundy and occasional dull ochre. |
| `b2c3fb36c79d6521b5c9` | seed (bundled seed) | Palette and illumination | Retained verbatim | Adapt local hues to the biome while preserving muted relationships, clear midtones and material separation. |
| `981ac1423ba15d11c7ad` | seed (bundled seed) | Palette and illumination | Retained verbatim | Establish darkness through palette and architecture while keeping gameplay forms readable. |
| `19237b139fdf92bb04d6` | seed (bundled seed) | Palette and illumination | Retained verbatim | Use even ambient illumination, modest matte stepped shading and small contact shadows for form. |
| `163529c7605bc846c4fb` | seed (bundled seed) | Palette and illumination | Retained verbatim | Flames can retain bright local color as physical props, but add no glow, halos, bloom, cast illumination or localized light pools to nearby surfaces. |
| `01ed8f0591dfdc15fb38` | seed (bundled seed) | Palette and illumination | Retained verbatim | Avoid elaborate gradients, crushed-black masses, vignettes and cheerful saturation. |
| `8f08c04da0d432ea70d2` | seed (bundled seed) | Output check | Retained verbatim | Environment only: no characters, creatures, interface, text, labels or selection markers. |
| `97e8597dfb7e9d1ca0c4` | seed (bundled seed) | Output check | Retained verbatim | Before finishing the single requested PNG, check the camera, cardinal prop orientation, shared grid anchors including perimeter objects, wall faces, quiet natural terrain, crisp texture simplification and readability at reduced gameplay scale. |
| `ed0706e1ff2f5fd94eac` | seed (bundled seed) | Output check | Retained verbatim | Check each explicit requested correction against the visible result. |
| `1de191352c393f5935b6` | seed (bundled seed) | Output check | Retained verbatim | This check does not request another generation. |
| `4c1a66f62a46bc7ad369` | highlight:c2b37aef83f342acadef9703144a0d8a | Natural populations near image perimeters and outward composition growth | Retained verbatim | Avoid crowding image perimeters with huge populations of nature; expand the art outward from the center in world-grid alignment. |
| `9320601b6c6925828def` | highlight:f073f36274b44a339f0ab478134066d8 | Tree sprites: top-down presentation, scale and grid fit | Retained verbatim | Keep trees top-down and sized and placed to fit the world grid; avoid massive, sprawling tree sprites. |
| `36896a042e19e84beedf` | highlight:58b7ab8a805b4f3caeaa09dda9cf1c12 | Foliage grouping and spacing | Retained verbatim | Avoid packing many foliage types together; use fewer, clearer plant groupings with gaps. |
| `65cdddb46971ed239f45` | highlight:d22a007ae4f94e8594571f97c80d645f | Harvest crop sprites and their placement in adjacent crop tiles | Retained verbatim | Fit each harvest crop within one tile, without overlapping the crop above it. |
| `a1a5b9d1fa97b59ac33d` | highlight:c6de280bccd34c1e97ed975067946e10 | Props in future drawings; include only those with clear gameplay interaction. | Retained verbatim | Include props only when they have a clear gameplay interaction; omit purely decorative props. |
| `8af835b5ad8e9ea43000` | highlight:f05434427f0d448bba8cb1a5f1cd1480 | Doors at building entrances | Retained verbatim | Make doors clearly visible at building entrances. |
| `1e36f5cd3c606ea2a595` | highlight:d0ef54ad0d29416f920cfcfaf25ba7ac | Masonry walls in top-down scenes | Retained verbatim | In top-down scenes, keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground. |
| `c8be3eb0002e0d8fae8b` | highlight:357d7ccd1b22442dbf9f3319e470927b | Masonry walls, including readability at gameplay size | Retained verbatim | For walls, retain a narrow cap and show two readable masonry faces, including at gameplay size. |
| `89a4f2d6759dfd0685a6` | highlight:9568ab4bbc8a459681f0ba2fe9959ea3 | Cliff forms in world-grid placement | Retained verbatim | Cliffs, like other natural rocks, must occupy snapped whole world-grid tiles and stay within their assigned footprints. |
| `a083d4141462477cdd00` | highlight:513668c2cecb4ab88b4243de030f5165 | Cliff surfaces | Retained verbatim | Render cliffs from a more directly overhead angle, with top surfaces more prominent than side faces. |
| `b4967197ab4c677bc084` | highlight:e72a1a07985e488894c4307fc43d2ff5 | North–south masonry wall runs | Retained verbatim | Keep wall tops thin and show clear side faces from top to ground on vertical wall runs. |
| `e775181e14fadd2e3611` | highlight:f1c41a5a00b2489c92e8a2e01230d513 | Rendering style and linework | Retained verbatim | Prefer clean, crisp SVG-like rendering over visibly hand-drawn linework. |
| `2453a5711fd61a8758d7` | highlight:6385c290c6f9475a8ceae2141286d648 | In-scene assets | Retained verbatim | Give in-scene assets clearly defined, stronger outlines. |

## Application boundary

This candidate is a separate documentation artifact. The applied global guide and `data/library/library.json` remain unchanged. The current `desktop/tools/apply-reviewed-guide.ts` reads `desktop/resources/ART_DIRECTION.md` directly; a later selected-candidate application must explicitly target this candidate and the chosen library rather than silently applying the bundled seed.
