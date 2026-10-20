# Stronghold — initial art direction

Draft seed for art-guide revision 1 · 15 October 2026.

Source of truth: the user's supplied [environment prompt](C:/Users/User/Documents/GPT_SimColony2D_Artist/references/original-environment-prompt.txt) and [character style sheet](C:/Users/User/Documents/GPT_SimColony2D_Artist/references/character-style-sheet.png). The original files are preserved unchanged. This draft separates reusable style, environment composition and generation procedure.

## Shared drawing language

Create restrained, hand-inked dark medieval fantasy game illustration. Match the character sheet's color relationships, shape design, shading and detail density. The environment and characters should convincingly belong to the same game.

Use carefully shaped silhouettes, layered flat colors, selective interior linework and modest cel shading. Define silhouettes with clean dark brown or near-black contours. Keep internal seams and material divisions finer and quieter. Allow modest hand-drawn contour variation while retaining clear construction.

Build richness through structure and layering. The reference's overlapping garments, belts, clasps, fur groups and hair locks demonstrate the organization of detail. Environmental equivalents include stone blocks and bevels, timber joints and brackets, overlapping leaf groups, and distinctive structural components.

Flat color technique does not mean empty shapes. Preserve recognizable craftsmanship and meaningful component detail. Avoid adding noise as a substitute for structure. Leave quiet areas between selected details so broad color shapes remain readable at gameplay scale.

## Materials

- Stone: distinct blocks, beveled edges, selective chips and occasional cracks.
- Wood: structural planks, joints, brackets and a few broad grain strokes.
- Vegetation: overlapping leaf groups and some clearly shaped individual leaves; coherent foliage masses.
- Cloth, metal and decorative elements: selective layering and readable fastenings where appropriate to the subject.

Details should explain construction, material or silhouette. Avoid dense microtexture, procedural noise, stippling, photographic surfaces and uniformly weathering every object. Do not simplify all material identity away when reducing texture.

## Color, shading and atmosphere

Use muted earthy relationships: charcoal stone, weathered warm brown wood, subdued olive and forest greens, restrained burgundy, with occasional dull ochre accents. Other biome colors can enter while keeping the same restrained value and saturation relationships.

Use limited stepped shading on individual components and small contact shadows beneath overlaps and in recesses. Keep surfaces matte. Maintain local color variation sufficient to separate adjacent components. Avoid glossy highlights and elaborate gradients.

Establish dark fantasy through materials, architecture and restrained color. Use subdued, even ambient lighting and short, simple shadows. Keep silhouettes, boundaries and walking routes legible. Small amber or muted magical lights may provide local accents.

Avoid heavy bloom, cinematic vignettes, crushed-black shadow masses, bright tropical greens and cheerful saturation. Improving visibility must preserve the dark medieval mood.

## Environment scene profile

Create an environment-only scene resembling a paused 2D colony simulator. Use the character sheet for style; do not reproduce its character-sheet layout or add its subjects to the scene.

### Camera

Fixed orthographic, mostly top-down gameplay view. North–south is vertical and east–west horizontal. Square ground tiles remain square. Objects may show a small front face with one consistent sprite perspective. Buildings are rectangular and aligned with the image axes.

No isometric projection, tilted map, horizon, vanishing point or cinematic camera angle.

### Shared construction grid

Use one invisible square grid with a fixed cell size and origin. Walls occupy consistent cell rows/columns. Doorways replace wall cells. Paths have whole-cell widths and right-angle intersections. Keep connected, clear walking space.

Assign every object a whole-cell footprint before rendering: 1×1, 1×2, 2×2 or 2×3. Snap its ground anchor to that footprint. Apply the same rule to furniture, columns, rubble, trees, shrubs, large-leaf plants, containers and decoration. Repeated assets share footprint dimensions and anchor conventions. Rectangular objects face cardinal directions.

Natural silhouettes may be irregular inside their footprints. Natural-looking vegetation comes from irregular arrangements of occupied and empty cells, with exact placement anchors. Border trees, rocks and plants follow the same rule as central objects. Do not add freely scattered perimeter decoration.

If supplied, a placement blueprint defines occupied cells and anchors. Use construction, dimensions and spacing to imply the grid. Draw no visible grid overlay or footprint boxes in the output.

### Content exclusions

Environment only: no characters, creatures, interface elements, text, labels or selection markers. Biome, architecture, weather and specific environmental features are supplied separately in the scene brief.

## Initial preferences supported by recent feedback

- Preserve structural richness while keeping surface texture restrained.
- Check all props for grid alignment, especially objects around the image margins.
- Keep useful open ground and readable walking space; density is scene-specific.
- Improve visibility without turning the image into a brightly lit fantasy illustration.
- Keep the same drawing language across ruins, dungeons, caves, jungle, forests, villages and cold biomes; their content and palettes can vary appropriately.

## Per-request visual check

Before finalizing a requested image, check camera consistency, shared placement conventions, perimeter props, reference-style consistency and readability at reduced gameplay scale. Simplify competing decoration while preserving distinctive structural details.

This check belongs to the requested image attempt. It does not request an additional generation. The application prepares the selected candidate count and optional second pass; the subscription-only MVP hands those requests to the user in ChatGPT and imports the resulting PNGs.

## Learning rules for the application

Keep later learned preferences scoped and traceable. A scene-specific request does not become a universal rule without a deliberate scope choice. Explicit user feedback outranks model speculation about why an image was kept or rejected.

The locked environment camera/grid/exclusions above remain in effect unless the user explicitly changes the scene profile. Retain every art-guide revision so an unwanted preference can be reverted and older image prompts remain inspectable.



Give small props clear, strong dark outer contours; keep their internal seams finer and quieter.

<!-- BEGIN REFERENCE LEARNING b629c7099fe7546a58bec071b113ae22 -->
### Learned from reference: Clipboard image.png
Give small props clear, strong dark outer contours, with finer, quieter internal seams. Keep most textiles plain, reserving simple emblems for rare focal pieces. Keep flames bright while nearby surfaces remain mostly evenly lit. Give each crop type a distinct silhouette and clear, muted color differences. Arrange stored props in tidy, clearly separated groups. Keep calm water mostly smooth, with only a few subtle ripples. Make terrain type clear at the individual world-grid-cell level through restrained material distinctions, without drawing a visible grid overlay.
<!-- END REFERENCE LEARNING b629c7099fe7546a58bec071b113ae22 -->

<!-- BEGIN REFERENCE LEARNING cd1df68bb7628de8c62eadab8cf72b0f -->
### Learned from reference: Clipboard image.png
Use a clear lighter capstone band over darker wall faces. Give wooden doors warm plank faces, dark frames, and modest hardware.
<!-- END REFERENCE LEARNING cd1df68bb7628de8c62eadab8cf72b0f -->

<!-- BEGIN REFERENCE LEARNING 26af688d5a549faa8f2ce5a197b19376 -->
### Learned from reference: Clipboard image.png
Use dense, finely scattered small stones and debris to texture terrain while keeping broad terrain patches readable. Give each plant type a clearly distinct silhouette.
<!-- END REFERENCE LEARNING 26af688d5a549faa8f2ce5a197b19376 -->

<!-- BEGIN REFERENCE LEARNING 90c68fa5156154ba8a9ce004546864c6 -->
### Learned from reference: Clipboard image.png
Keep repeated built props visually consistent, while allowing natural assets to carry more of the variation. Use sparse, muted blossoms or fruit to accent select plants. Use restrained quilt-like divisions on bedding; keep other textiles plain.
<!-- END REFERENCE LEARNING 90c68fa5156154ba8a9ce004546864c6 -->

<!-- BEGIN REFERENCE LEARNING 4f8312fff7e112d6c775e910f02fbbeb -->
### Learned from reference: Clipboard image.png
Use roofless, furnished cutaway interiors by default. Give terrain enough subtle, low-contrast texture to read as material while keeping it visually quiet as a clear background. Keep building interiors evenly lit; avoid localized light pools or glow effects from interior flames. Make paths subtly lighter and more worn than surrounding terrain.
<!-- END REFERENCE LEARNING 4f8312fff7e112d6c775e910f02fbbeb -->

<!-- BEGIN REFERENCE LEARNING 1b06069222a0e4d8987d18650e8208a0 -->
### Learned from reference: Clipboard image.png
Keep terrain cues quiet and specific to the biome, establishing its character without competing for attention with the scene’s main features.
<!-- END REFERENCE LEARNING 1b06069222a0e4d8987d18650e8208a0 -->

<!-- BEGIN REFERENCE LEARNING 93ac6ffe40cce2a18349fc3325058e78 -->
### Learned from reference: Clipboard image.png
Keep non-interactive background foliage subdued; make plants intended for direct gameplay interaction more visually prominent and easy to distinguish, using slightly stronger silhouettes.
<!-- END REFERENCE LEARNING 93ac6ffe40cce2a18349fc3325058e78 -->



<!-- BEGIN REFERENCE LEARNING 22088ad7de43dde2f40e19739d014def -->
### Learned from reference: Clipboard image.png
Use warm plank faces with bold dark framing on storage props. Show storage props with a clear top and front face in a shallow three-quarter sprite view, consistent with the fixed orthographic scene camera. Add irregular, muted moss patches to exterior ground tiles for natural visual variation. Add puddles to exterior ground only when the scene calls for wet terrain.
<!-- END REFERENCE LEARNING 22088ad7de43dde2f40e19739d014def -->

<!-- BEGIN REFERENCE LEARNING b089e2f7f2b999de24b8c27650ab49fc -->
### Learned from reference: Clipboard image.png
For stone walls, show a narrow horizontal plane continuously along wall runs, paired with darker vertical faces to convey depth. Use interlocking corner stones to bridge adjoining wall runs. Use tiled stone textures for dungeon floors, with clearly visible seams and gentle variation between slabs. Use occasional simple, readable emblems as focal accents on dungeon floors, with restrained wear that does not obscure their shapes. Keep focal tables and altars free of nearby torches.
<!-- END REFERENCE LEARNING b089e2f7f2b999de24b8c27650ab49fc -->

<!-- BEGIN REFERENCE LEARNING 60c87f20e1675d45cc62d451e25b13f1 -->
### Learned from reference: Clipboard image.png
Use restrained blue-green tonal variation to make water depth legible. Keep water pools contained within clear, tile-sized areas, with subtly irregular edges.
<!-- END REFERENCE LEARNING 60c87f20e1675d45cc62d451e25b13f1 -->





<!-- BEGIN STYLE PRACTICE LEARNINGS -->
## Learned drawing-style preferences
- Give small props clear, strong dark outer contours and keep internal seams finer and quieter. Favor crisp, deliberately constructed game-sprite shapes and consistent contours over loose, soft, sketchy edges; retain controlled, material-specific detail.
- Keep repeated built props visually consistent while allowing natural assets more variation. Keep most textiles plain, reserve simple emblems for rare focal pieces, and use restrained quilt-like divisions on bedding.
- Use warm plank faces, bold dark framing, and modest hardware on wooden storage props and doors. Show storage props with a clear top and front face in a shallow three-quarter sprite view.
- For stone walls, use a continuous narrow horizontal cap over darker vertical faces, with interlocking corner stones. Make vertical faces clearly legible enough to convey depth, while keeping caps and faces within wall footprints so they do not obscure neighboring grid slots.
- Construct perimeter wall and cliff runs with square-grid, tile-like stepped block edges rather than freely undulating contours; preserve interior grid slots and their contents.
- Use roofless, furnished cutaway interiors by default. Keep interiors evenly lit; flames may be bright, but should not create localized interior light pools. Keep focal tables and altars free of nearby torches.
- Keep broad surfaces free of fine grain, excessive speckling, and busy micro-detail. Use broader, quieter color shapes and restrained, low-contrast material texture while preserving readable terrain patches and tile distinctions; avoid visible grid overlays. Dungeon floors may use clear stone-slab seams and gentle variation.
- Keep terrain cues quiet and biome-specific. Paths may be subtly lighter and more worn than surrounding terrain; exterior ground may have irregular muted moss, and puddles only when wet terrain is called for.
- Keep calm water mostly smooth with a few subtle ripples; use restrained blue-green variation for depth and contain pools within clear, tile-sized areas with subtly irregular edges.
- Give each plant type and crop type a distinct silhouette and muted color identity. Keep individual plants anchored to grid cells and visibly separated rather than merging them into tangled masses. Use layered branch or tuft masses for fine-needled foliage, not speckled texture; keep background foliage subdued and interactive plants more prominent. Use sparse, muted blossoms or fruit selectively.
- Store props in tidy, clearly separated groups. Use dense but restrained small stones and debris only where they texture terrain without obscuring broad patches.
- Use natural, softly blended transitions between adjoining material areas while keeping boundaries legible.
<!-- END STYLE PRACTICE LEARNINGS -->

<!-- BEGIN HIGHLIGHT FEEDBACK LEARNINGS -->
## Rules learned from highlighted feedback
- Keep wall caps and front faces within their wall footprints; their perspective must not obscure content on neighboring grid slots.
- Keep individual plants visually distinct and anchored to world-grid cells; avoid merging multiple plants into indistinct, tangled masses.
- Render assets with crisp, deliberately constructed game-sprite shapes and consistent contours; avoid loose, soft, or blurry hand-drawn edges while preserving material-specific detail.
- For rocky boundaries, favor a wall-like formation of distinct rocks over broad exposed cliff faces.
- Use ruin decorations only when they plausibly correspond to objects or debris players could create or place in-game; avoid arbitrary fallen-timber decoration.
- Do not include assets with a second floor; keep buildings and structures single-level.
- Keep loose rubble in compact, intentional clusters; avoid spreading it broadly across open ground.
- Keep natural rock surfaces readable with a few broad facets and restrained interior mottling; preserve their clear silhouettes and outlines.
- Keep stone wall surfaces slightly quieter than their block construction: use restrained surface mottling and selective wear while preserving clear seams, capstones, and depth.
- Show both lateral sides of north–south-oriented stone walls with clear, restrained side faces and edges, keeping them within their grid footprints.
- Keep the world grid invisible on terrain: avoid regularly spaced square seams or tile-like patches on grass and dirt, while retaining natural material variation and seams that belong to constructed stonework.
- Make river routes follow square-grid cells, using orthogonal runs and tile-stepped banks rather than smooth, freely winding curves.
- Avoid visible glow, halos, and cast illumination from light sources; keep surrounding surfaces evenly lit while retaining the sources themselves.
<!-- END HIGHLIGHT FEEDBACK LEARNINGS -->