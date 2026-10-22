# ASSET-03 — Storage chest sprite specification

**Status:** specification only. This records one user-selected prop category and reference. It does not generate art, integrate an asset, change a guide/default, or spend provider calls.

## Selected deliverable

Specify one isolated, closed storage chest for a 2D colony scene. The first asset contains one chest in one static view. It has a wooden body, a readable lid, dark metal bands and rivets, and one centered front latch. No contents are visible.

The single reference chest is the upper-left chest in the right-hand panel of `desktop/resources/references/property_samples/prop_isolation_comparison.png`. The source is 1774 × 887 pixels and has SHA-256 `90f040cc62f3ae7bea46f6ebed651d5d6224f9f07d5983162c9467bcc3b3d82c`. The proposed reference crop is `(x=1070, y=170, width=230, height=220)` in source pixels, as recorded in ASSET-02. This crop is visual evidence only; the two-panel source is not the sprite export.

## Reference roles

- **Chest construction and material:** use the selected chest crop for the warm layered wood, dark frame and contour, separate iron straps, rivets, centered latch, crisp joins, and restrained matte shading. Do not copy its surrounding soil, plants, stones, fence, neighboring props, panel split, or scene shadows.
- **Project-wide rendering context:** `desktop/resources/references/property_samples/prompts.json` describes the project's sample rendering as crisp dark contours, layered material forms, earthy colors, and modest stepped shading. Use this only as broad visual context; the chest reference remains the specific source for this asset's materials and hardware.
- **Guide authority:** this work order does not approve a candidate guide or promote a new default. If implementation finds an approved project guide or active master reference, record its identity and follow it for broad style; keep the selected chest reference scoped to chest construction and materials.

The selected source is an in-scene image with an opaque background. Recreate the chest as an isolated sprite; do not deliver a background-removal crop of the source.

## Projection, orientation, and canvas

These are proposed first-slice production values, chosen to make review repeatable. They do not claim a runtime tile size or engine mapping.

- **View:** fixed orthographic, mostly overhead, with the lid and a shallow front face visible. Keep the rectangular chest aligned to the image axes; do not use isometric projection, perspective convergence, or diagonal rotation.
- **Orientation:** north is the back of the chest; the latch and shallow front face point south (down in the image). Keep the latch centered on that face.
- **Canvas:** one untrimmed **256 × 256 px** PNG, **RGBA, 8 bits per channel, sRGB**. Do not trim transparent margins or pack the sprite into an atlas.
- **Body bounds:** at native size, the chest silhouette excluding its contact shadow is **176–192 px wide** and **160–176 px high**. Center its horizontal midpoint at x=128 ±2 px and place the base edge at y=216 px. Thus the body occupies 69–75% of canvas width and 63–69% of canvas height.
- **Maximum body rectangle:** x `[32,224)` and y `[40,216)` in pixel-edge coordinates, origin at the upper-left. The actual silhouette may be smaller within the stated width and height ranges.
- **Pivot:** `(128,216)` in the same pixel-edge coordinates: horizontal center of the chest's ground-contact edge. The renderer must use this point when aligning the prop to a cell or scene anchor.
- **Transparency and padding:** outside the chest and its small contact shadow, alpha is zero. Keep the complete nontransparent image inside x `[24,232)` and y `[32,224)`, leaving at least 24 px on the left and right and 32 px at the top and bottom. A tight contact shadow may extend at most 8 px below the body base and 8 px beyond either side of the body; do not include a tile, floor patch, or broad cast shadow.

Only the closed state and this one orientation are included. Open-lid, damaged, recolored, rotated, and other chest variants are outside this first asset.

## Export acceptance rubric

Review each item as pass/fail. A failure is visible or measurable from the PNG and the 64 px preview.

| Check | Pass condition |
| --- | --- |
| File and canvas | Exactly one `storage_chest_closed.png`; PNG is 256 × 256, RGBA8, sRGB, and not atlas-packed or trimmed. |
| Alpha and bounds | Background is transparent; all visible pixels fit the body and total-content bounds above; minimum transparent edge padding is present; no opaque matte, ground tile, or unrelated scenery appears. |
| Scale and pivot | Body width/height are within the stated ranges; horizontal midpoint is within 2 px of x=128; pivot is exactly `(128,216)` and lands at the center of the base edge. |
| Camera and orientation | Lid and shallow south-facing front are both readable; chest edges remain axis-aligned; latch faces down and is centered. No isometric or diagonal view. |
| Construction | Lid boards and their seams remain distinct; the front face reads as a separate shallow plane; both side straps, their rivets, and the centered latch are individually visible and do not merge into one dark mass. |
| Materials and finish | Wood reads as warm brown planks; hardware reads as darker iron; a clear dark outer contour and finer interior joins separate the forms. Shading is restrained and matte, with crisp stepped form changes rather than blur, glossy highlights, or photographic texture. |
| Gameplay-size legibility | In a 64 × 64 px preview, the chest still reads as a closed wooden storage chest; the lid/front division, iron straps, and latch remain distinguishable. The exact runtime sampling filter is deferred. |
| Content isolation | The image contains one chest only, with at most the bounded contact shadow. No text, UI, characters, ground, foliage, comparator layout, or neighboring props. |

## First implementation slice

In a separately selected implementation work order, create and inspect one isolated PNG at the proposed path `desktop/resources/props/storage_chest_closed.png`, then check the export against every row above at native size and at 64 × 64 px. Keep that slice to this closed chest image and its export inspection; do not add runtime wiring, a general prop manager, an atlas, persistence/schema changes, or other chest states.

## Choices still open

- The game's runtime cell dimensions, display scale, sampling filter, and asset-loading path are not established by this specification. The 256 px canvas and 64 px review are source/export proposals, not a Godot or runtime contract.
- No one selected an open-lid, damaged, or recolored chest state; this first sprite is closed and unmodified.
- The selected comparison image establishes the material and construction reference but is not a transparent sprite and does not specify a numeric palette. Exact palette values can be set during the implementation review if color matching needs tighter control.

## Accounting

No image generation, text-model calls, ratings, or implementation were performed for this specification. Current-card paid calls: **0 text, 0 image**.
