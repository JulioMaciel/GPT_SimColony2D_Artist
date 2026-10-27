# Stronghold Art Studio — TypeScript desktop app

Stronghold Art Studio is an Electron desktop app built with React and TypeScript. Its code, art resources, tests, and Windows packaging live in this folder.

## Run

For everyday use, double-click **Start Studio.cmd** in the repository root. This opens the existing unpacked app without compiling. Close it before rebuilding with **Rebuild Studio.cmd**.

For the first build, install Node.js 24 or later. From this folder:

```powershell
npm ci
npm run package
npm start
```

For interface development with automatic refresh:

```powershell
npm run dev
```

From the project root, `tools/start-desktop.ps1` opens the built app. Pass `-Rebuild` to install dependencies if needed and rebuild, or `-Dev` for development mode. `npm start` also opens the built app without rebuilding.

## Workspace appearance

The studio opens with compact spacing and on-demand guidance. Use **Customize workspace** in the top bar or **Settings → Workspace appearance** to change spacing, guidance, sidebar labels, gallery card size, and text size. Changes apply immediately and are remembered in the local portable settings between launches. **Reset appearance** restores the clean defaults without changing artwork, generation preferences, or the API connection. The sidebar toggle makes more room for the canvas, and expandable help keeps instructions available when needed.

## Bring over existing work

To bring in an older Godot library, open **Settings → Copy a Godot library** and select the folder containing `library.json`. The app copies it into a new folder, remaps image paths, and opens the copy. The original folder is left unchanged.

The active image library defaults to the repository's `data/library` folder. UI and generation preferences live in `data/profile/settings.json`; this file is synchronized with the repository, and checkout-owned library paths are saved relatively. The encrypted API key and application caches remain local in `data/profile/` and are excluded from Git. Development and unpacked builds use the same repository paths, independent of the working directory. The first launch copies the previous `%APPDATA%/Stronghold Art Studio Next` profile, including its encryption context, into `data/profile/` and retains the original as a migration backup. A key is never returned to the React interface or stored in artwork records. An `OPENAI_API_KEY` environment variable can supply a session key. Settings can remember a key with Electron's OS-backed encryption, or keep it only for the current session.

The active `data/library/` artwork and generation history are versioned with the repository; PNGs use Git LFS. The settings file is versioned, while the encrypted key and other profile files stay local and ignored. Rebuilding never deletes `data/`. A fresh checkout restores the synchronized library and preferences; **Open or create library** still honors a deliberately selected library location. Bundled art resources in `desktop/resources/` remain versioned with the app. `STUDIO_DATA_DIR` gives automated checks a separate temporary profile and library and never copies the real profile.

**Open or create library** can also open a schema 1–4 Godot library directly. Use one application at a time for that folder. An exclusive Electron lock and an on-disk fingerprint prevent competing writes; Godot itself does not honor the Electron lock. Copies are the recommended transition workflow.

## Creature atelier

Choose **Creatures** in the sidebar for three-view adult pawn, wild-creature and monster sheets. The roster has 10 pawn races, 40 wild creatures, 20 monster archetypes and 18 combat/village professions. Open **Monsters** for its library, roster, **New monster** and **Random monster**. Monsters share the creature art guide, reference learning, ten controls and immutable refinement history. Their archetypes supply clothing or natural features; supplied samples are loose concept inspiration. From a selected pawn or monster drawing, create a sexless base body or one complete clothing image with all five categories and north/east/south views, without choosing individual pieces; all creature families support the opposite adult gender. Compact creature output defaults to 768 × 512, with a larger option; complete clothing sheets use 960 × 1440. [Full roster, design choices, asset workflow and current limits](docs/creature-module.md).

Run `npm run test:creatures` for the isolated mocked-provider creature interface checks.

Creature style controls also set head-to-body ratio, expression intensity, facial angularity, eye treatment, natural covering structure, natural markings and material wear. Eye treatment inherits from the current guide by default, with options for solid dark eyes, pupils, hollow sockets, pale eyes or contained glow. Separate inherited controls adjust line cleanliness and matte color transitions.

Creature artwork has nine **Per-art experiments** controls: nose, mouth, teeth and fangs, eyebrows, ears, hands, scars, tattoos and waist definition. **0 · None** omits a feature; **1** is very subtle; higher values make it more prominent. Teeth require a visible mouth. Feature trials stay with each artwork until **Export features to global Art Direction** explicitly saves them as creature-guide rules and future defaults. Defined waists can show a lower abdomen and pelvis; legs remain excluded. Positive Hands values permit compact detached hands on humanoids.

## Available workflows

### Customize random generation

Open **New random scene**, **New random creature**, or the gallery's Random button. These now open a free preview before any image request. Choose **Edit option lists** to add, rename, describe, disable or remove scene settings, pawn races, wild species, monster archetypes and professions. Families and genders have fixed identities and can be enabled, disabled or weighted. Frequency is relative: 2 is twice as likely as 1. Scene selection can additionally favor settings with fewer saved drawings. **Restore this list** resets only the current list, and **Undo remove** recovers the last removed entry.

In **Preview & draw**, choose values to pin them, reroll individual fields or all unpinned choices, inspect the drawing brief, and set the module's remembered output size and design notes. **Draw this preview** saves pending option changes and draws the displayed combination. A pinned species or profession also pins its family. Options are also available in **Settings → Your option lists** and are stored in `data/profile/settings.json`. Existing scenes and creatures retain their original brief and identity when lists change. Drawing-style practice keeps its original built-in setting cycle.

Run `node tools/random-options-smoke.mjs` after building for isolated interface checks with simulated image responses.

- Scene creation, search, tags, and kept-scene filters. By default, new random scenes favor settings with fewer saved drawings in the active library, including older Godot random scenes and drawing-style practice. Each enabled setting's weight is `frequency / (1 + saved drawings)`. Empty scenes and failed requests do not count as drawings. Drawing-style practice retains its setting cycle.
- Random Scenes start with 40 editable settings: the original 20 plus five variations each inspired by The Witcher, Skyrim, Baldur's Gate 3, and Diablo. These include specific terrain, architecture and prop cues, retain the locked studio drawing style, and receive searchable `inspired-by-...` tags. Each scene keeps its selected setting and brief through refinements. Drawing-style practice continues using these 40 built-in settings.
- Main-process Responses API requests, frozen prompts, frozen reference PNGs, saved failures, explicit retry, and cancellation.
- Image requests stream real drawing stages and show elapsed time, with a reminder of the limit after 30 seconds. Cancel is available beside the request. A hard 60-second image deadline (three minutes for text) releases the app even if the transport ignores cancellation; a dropped stream saves a retryable failure and the response ID when available. These failures never resend automatically. Reopening after an interrupted request preserves its frozen scene and references for an explicit retry. `npm run test:generation` checks these UI paths with an isolated library and simulated responses.
- Immutable PNG versions, refinement from earlier branches, Keep/Discard, style scoring, and automatic versioned style learning.
- Canvas zoom, pan, Fit, 1:1, gameplay scale, preview grid, side-by-side and wipe comparisons.
- Freehand region highlights, comments, clarification, whole-image matching review, and reusable guide rules. Saved comments and their locator images are automatically included in refinements along the selected parent branch, including earlier versions. The Highlights panel shows what is included and lets you exclude or reinclude a correction; suggested control changes remain optional. Explicit removals and replacements take priority over preserving the parent scene.
- In Scenes, choose **Highlight region**, trace a ground material, then choose **Draw seamless terrain**. Add an optional material description and generate a separate opaque **1024 × 1024 PNG** asset. The clean selection crop and polygon locator preserve its source material; extraction does not create correction feedback. Opposite edge bands are blended for horizontal and vertical repetition, including corners. **Repeat preview** displays a 3 × 3 arrangement for visual inspection. Each texture retains its source scene/version, selection and immutable request references, its own history and relevant surface controls. Export includes the PNG, prompt and terrain provenance. Wrong-size provider results are preserved for inspection and can be retried explicitly. Natural-looking material continuity still depends on the generated artwork and should be checked in the repeat preview.
- For paths, choose **Highlight region**, trace a path material, then choose **Draw tiled paths**. The result is a transparent **256 × 256 PNG** sheet containing sixteen **64 × 64** tiles in a 4 × 4 grid: one isolated patch, four dead ends, two straights, four corners, four T junctions and a crossroad. Each connected edge has a centered 32-pixel-wide port; unused edges and space outside the path are cleared to alpha transparency. Matching peer ports share identical boundary pixels, with a short blend into the generated material. The request includes the clean source crop, locator and a fixed geometry template; 1024 × 1024 generated sheets are reduced to game size. **Connections preview** assembles a small path network, and the manual preview grid defaults to 64 pixels. Refinements retain layout and source material; export includes cell coordinates, cardinal connection masks (N=1, E=2, S=4, W=8), source provenance and prompt. Direct imports accept either 1024 × 1024 source sheets or 256 × 256 final sheets in this layout. Invalid sizes and empty pieces are preserved as failed requests and can be retried explicitly. Inspect the preview for material and paving continuity; image generation still determines the artwork inside each piece.
- For walls, trace a wall and choose **Draw tiled walls**. This produces a transparent **256 × 256 PNG** containing sixteen **64 × 64** wall tiles: an isolated square pillar, four end caps, two straights, four square corners, four T junctions and a cross junction. The wall template uses a centered 32-pixel footprint and an 8-pixel top cap with two visible side faces for both cardinal orientations. It preserves the selected wall material, uses wall construction, wear and surface controls, and excludes ground controls. Square silhouettes, transparent unused space and matching connection pixels are processed locally; cap, masonry and side-face artwork are generated and should be inspected in **Connections preview**. Refinement, immutable source references, explicit retry, 64-pixel grid, source/final-size PNG imports and export metadata follow the path workflow. Wall exports use the distinct `wall-cardinal-16-v1` layout and include cap width, square ends and connection masks.
- Highlighted corrections lead the refinement prompt and permit redrawing targeted geometry. After generating a highlighted refinement, a separate text-only visual check compares the clean parent and result against every frozen comment and clarification. The workspace shows satisfied, missed, or uncertain changes; unresolved edits automatically trigger a follow-up image. Failed checks preserve the PNG and stop the sequence; retrying the check can start automatic corrections if it returns unresolved feedback. Older refinements with frozen highlights have a **Check highlighted corrections** action. Check and generation usage are recorded on the Usage screen.
- When the checks disagree, the result stays uncertain and each observation is shown separately beside the original request. Suggested repairs remain available to the next refinement, including for older saved checks that discarded them. Disputed suggestions are labeled unconfirmed and cannot override an edited or excluded request. Both checks assess the complete requested scope; a local improvement does not establish a scene-wide camera or geometry correction.
- **Automatic visual corrections** generate and recheck up to three follow-up images per request, stopping sooner when checks pass. Each image starts from the preceding result, keeps the submitted art-direction controls, user note and correction focus, and includes the latest relevant feedback. Every image remains in version history. Unconfirmed suggestions stay conditional; feedback for edited or excluded highlights is left out. Cancel stops the whole sequence; generation/check errors stop it with saved work preserved. Opening a saved review alone does not start requests, and rechecking an ancestor does not duplicate its existing automatic follow-up.
- A confirmed missed correction switches the next request from editing to a fresh reconstruction using the current scene as its reference. Targeted forms can be rebuilt while preserving scene identity and unrelated features. This also applies when continuing older saved checks. Inherited highlights receive clean detail crops from the current parent and result, labeled as approximate locations if the subject has moved. Both checks assess completion separately from visible progress; if a redraw still leaves every unresolved request unmet and both checks see no relevant change, automatic generation stops with an explicit notice. Disagreement, missing progress metadata, and partial progress do not trigger this stop.
- North–south wall-side corrections include a visible construction reference showing both masonry side faces around a narrow top cap. Each check must assess all three planes separately; a general success claim cannot hide a missing face. Reconstruction requests archive old defect locators without sending them back as competing drawing references. Continuing a stalled wall redraw uses one recorded text-only localization request, a saved alpha repaint mask, and a temporary canvas with wall pixels cleared before image editing. The clean parent is retained for comparison and saved history. Planned regions are visible in the workspace; masks and working canvases have content hashes and survive retries. This adds localization API usage only for that targeted repaint path.
- The 38 compact scene art-direction controls sit in their own column immediately to the right of Versions, with persistent global weights and saved per-image drafts. All buttons add or subtract one unbounded absolute weight unit, including negative values; hold Shift while clicking to change by five units. Creature weight buttons use the same steps, respecting feature minimums. Drag the grip handles to reorder controls; the order is remembered across restarts. Keyboard users can focus a grip and press Alt + Up/Down. Hover, focus or click a sample button for a less/more visual comparison. Original controls retain their existing images; SVG drawing style, Gradient colors and optional controls have schematic examples. Output remains PNG. Drafts are flushed before a normal window close.
- **Outline hierarchy** is optional and applies only to Scenes. **Current / inherit** (zero, including older settings and drafts) adds no hierarchy instruction. Positive values favor clearer gameplay-object contours against quieter backgrounds; negative values favor more even contour prominence. Click an adjusted value's reset icon to return to inherit. Overall Outline emphasis remains independent. No fixed pixel width, mandatory outline color, blanket removal of plant outlines or camera change is introduced.
- The first eight optional scene controls are **Interior-line emphasis**, **Contact-shadow strength**, **Accent-color amount**, **Ground tonal variation**, **Rock facet complexity**, **Water surface detail**, **Foliage variety** and **Shape abstraction**. All default to Current / inherit, have signed one-unit steps, one-click inherit and distinct less/more schematic hover samples. Older settings, drafts and parents inherit automatically. The original baseline prompt text is preserved when all optional offsets inherit and existing controls use their defaults. Interior-line emphasis and Accent-color amount also appear in Creatures; its existing Silhouette simplicity covers body-shape abstraction. Scene-only controls never enter creature requests.
- Nine further optional scene controls cover wall apparent height, natural-boundary squareness, ground detail density, water depth readability, terrain overlay amount, wall face prominence, prop isolation, tree crown exposure and lighting directionality. A shared compass-direction selector accompanies directional shading. Wall corrections support both cardinal orientations, per-orientation planes, corners and door gaps. The viewer adds display-only sampling choices and per-drawing manual grid calibration. [Behavior, constraints and validation limits](docs/geometry-controls.md).
- Explicit drawing adjustments have narrowly scoped authority over conflicting fixed style adjectives and quantities, including existing SVG drawing style, Hand-drawn variation, Surface texture, Shading depth, Gradient colors and Outline emphasis. The latest edit note and highlighted corrections still prevail. Effective developer instructions are frozen with each adjusted request and reused on retry. Saved art guides are not rewritten. Camera, grid, footprints, wall planes, gameplay connectivity, creature anatomy/views/anchors and transparency remain fixed. Material controls affect existing relevant subjects; they do not add missing rocks, water, plants or props. Foliage variety changes the mix within occupied vegetation cells while preserving count, density, gaps and explicitly requested species.
- Dedicated drawing-style practice with a fixed setting, optional notes, required scores, history, and explicit completion.
- Reference learning from a PNG or clipboard pixels, saved discussions, highlighted details, suggested replies, visual examples, and explicit review before saving reference preferences to the guide.
- Before a fresh environment drawing, **Choose scene samples** offers seven losslessly optimized examples with full-size previews, individual added-cost ranges and a combined estimate in USD. Choose zero samples for a baseline or any subset. This applies to manual generation, random scenes, new style practice and **Redraw with latest art rules**; Back makes no generation request. The estimates cover reference image input only, use pricing checked on 2026-10-25, and are planning allowances rather than measured sample charges. The selected images and scoped visual instructions are frozen with each request. Refinements inherit their parent version's samples, retries preserve the original selection, and creatures/derived tile assets do not receive these scene samples. Sample choices appear in Scene Workspace without changing the global art guide.
- Global, environment, and scene art guides with revision history and restore-as-new-version.
- The character master sheet is restricted to creature generation and creature score learning. New scene, terrain, path and wall requests exclude it. Existing installations replace the known legacy character-sheet paragraph with environment guidance in a new guide version, preserving all other preferences, prior guides and frozen requests. **Art direction → References** shows the actual images sent for the selected drawing, including its selected samples; older character-master use is explicitly marked as historical. Future attachments and reusable anchor management are separate and are not counted twice.
- **Redraw with latest art rules** in Scene Workspace creates a fresh drawing from the scene brief, current art guides/references and base slider weights. It keeps version-specific edit notes, highlights and slider drafts for the normal Generate workflow. The button is available until any completed generated version in that scene uses the latest saved global guide; a new global guide version enables it again. Imported PNGs, queued requests and failed requests do not mark a scene as current. Each fresh drawing is saved in version history without replacing kept artwork. Drawing-style practice continues through its existing score workflow.
- Evidence-based style reviews include historical scores, result comments, frozen corrections and check outcomes. New inferred preferences require saved image evidence, and each attempt retains its inputs, response and usage. Re-reviewing a highlight replaces its earlier reusable rule. The tile-pattern control affects constructed paving only.
- Proposed new highlight preferences receive a separate text-only novelty/scope check before entering the guide. Covered, local, conflicting and uncertain rules stay out; failed checks keep image corrections available and can be retried. This adds a recorded API request only when a new reusable rule is proposed. Repeating unchanged feedback and saving empty changes do not grow the guide.
- PNG exports with provenance JSON and frozen prompt text. Existing exports are never overwritten.
- Local usage grouped by São Paulo dates. New requests retain provider token usage; costs are shown as unavailable when they cannot be established. Existing historical cost estimates remain preserved.

Mainline and image models remain the same as the existing app: `gpt-6-luna` and `gpt-image-2.5-sunburst`. Requests use `store: false`, medium image quality, and one PNG. Landscape, portrait and square requests map to the supported image-tool dimensions.

The additional random settings are:

| Inspiration | Settings |
| --- | --- |
| The Witcher | Bogside Herbalist Hamlet; Orchard Border Village; Rainworn Trade Quarter; Windswept Island Sanctuary; Abandoned Vineyard Estate |
| Skyrim | Pinewood Logging Camp; Snowbound Barrow Approach; Geothermal Tundra Shrine; Ancient Brassworks Vault; Frostbound Mountain Monastery |
| Baldur's Gate 3 | Overgrown Sacred Grove; Deep Mushroom Crossing; Shadowcursed Tollhouse; Rivergate Merchant Ward; Forgotten Temple Cistern |
| Diablo | Desecrated Cathedral Close; Plague-Stricken Town Square; Bloodthorn Badlands Shrine; Cinderbound Infernal Forge; Buried Desert Necropolis |

## Verify and package

```powershell
npm run build
npm test
npm run test:ui
npm run test:terrain
npm run test:paths
npm run test:walls
npm run package
```

`test:ui` launches real Electron windows with an isolated temporary library and a mocked provider. It does not use a real API key or make billable API requests. It checks generation/refinement, comparison, annotation, export, practice, clipboard reference learning, guide updates, library copying, draft flushing, and persistence after restart. Screenshots are written to `test-results/`.

The unpacked Windows app is written to the repository's `build/win-unpacked/` folder. Packaging does not create a portable executable, publish or install anything. The executable is unsigned. Keep the complete folder together; use the repository-root launcher to open it. Only `build/` and `desktop/dist/` are replaceable output; `data/` must be preserved.

Live billable generation has not been exercised by these automated checks. Model access and provider behavior still depend on the user's API account. A cancelled or interrupted request may already have been processed and billed by the provider; retries are explicit. A PNG already saved before an import failure is reused on retry.

The original Godot library remains in AppData. Its active app copy is stored in the repository's `data/library` folder; the existing artwork is not moved by the profile migration. Settings and the encrypted API key now use `data/profile/`.

## Source layout

- `src/main/`: Electron window, restricted desktop bridge, secure credentials, library persistence, workflows, prompts, and provider client.
- `src/renderer/`: React screens, styles, and Canvas image viewer. No Node access or API credentials are exposed here.
- `src/shared/`: TypeScript records, bridge contract, and art-direction controls.
- `resources/`: shared art guide and PNG/text references bundled with the app.
- `tests/`: Library, recovery, immutable export, workflow, provider parsing, and relative-weight tests.
- `tools/`: Development, build, and Electron UI verification entry points.

There is no separate server, Rust service, Python process, database, or hosted application. Node is supplied by Electron in the packaged app.

The main process uses a fixed provider URL, validates PNGs, and exposes specific application actions. The renderer runs with context isolation, sandboxing, and Node integration disabled. A restricted local image protocol serves only image paths present in the active library. External navigation, new windows, and permission requests are blocked.

Official implementation references: [Electron security](https://www.electronjs.org/docs/latest/tutorial/security), [Electron clipboard](https://www.electronjs.org/docs/latest/api/clipboard), and [OpenAI image-generation tool](https://developers.openai.com/api/docs/guides/tools-image-generation).

See the [art prompt and feedback review](docs/art-direction-review.md) for the 18 October consolidation, workflow findings, validation and remaining image-quality limits.
