# Stronghold Art Studio

**Stronghold Art Studio** is a local-first desktop application for generating, refining, reviewing, and exporting pixel-art assets for a fantasy colony and strategy game. It combines an Electron desktop shell with a React and TypeScript interface, an on-disk artwork library, and provider-backed image generation.

The app includes environment scenes, creature sheets, terrain textures, tiled paths and walls, reference learning, reusable art guides, version history, visual correction checks, and structured PNG exports. It is designed for repeated, evidence-based art direction rather than one-off image prompts.

## At a glance

- **Scenes:** generate and refine environment artwork, comparisons, and gameplay-scale previews.
- **Creatures:** produce adult pawn, wild-creature, and monster sheets with controlled families and anatomy.
- **Tiled assets:** create seamless terrain, transparent path pieces, and transparent cardinal wall tiles.
- **Library:** keep artwork, guides, generation history, retries, and recovery data together in the repository.
- **Art direction:** combine global, environment, and scene guides with references, highlights, controls, and learned rules.
- **Reviews:** inspect corrections, compare versions, run visual checks, and continue automatic refinements.
- **Portable Windows build:** run an unpacked Electron application directly from the repository checkout.

See the [desktop application guide](desktop/README.md) for detailed workflows, controls, provider behavior, verification, packaging, and security.

## Run the app

This repository is intended for local use on Windows.

### Start the existing build

Double-click **Start Studio.cmd** in the repository root. This opens the existing unpacked application without recompiling or unpacking another executable.

Close the app before rebuilding, then double-click **Rebuild Studio.cmd**.

PowerShell equivalents from the repository root are:

```powershell
.\tools\start-desktop.ps1
.\tools\start-desktop.ps1 -Rebuild
.\tools\start-desktop.ps1 -Dev
```

### Build and develop

Install **Node.js 24 or later**, then run:

```powershell
cd desktop
npm ci
npm run dev
```

`npm run dev` starts the development workflow with interface refresh. To build the unpacked Windows application:

```powershell
cd desktop
npm run package
```

The packaging command writes to `build/win-unpacked/`. It does not create a portable executable or installer.

## Repository layout

| Path | Purpose |
| --- | --- |
| `desktop/src/main/` | Electron main process, provider client, workflows, library persistence, and secure app bridge |
| `desktop/src/renderer/` | React interface, styles, canvas viewer, and workspace panels |
| `desktop/src/shared/` | Shared types, bridge contract, and art-direction definitions |
| `desktop/resources/` | Bundled art guide and reference assets |
| `desktop/tests/` | Unit and workflow regression tests |
| `desktop/tools/` | Development, build, smoke-test, reporting, and benchmark utilities |
| `desktop/docs/` | Implementation and evaluation documentation |
| `data/library/` | Artwork, guides, generation history, and recovery data |
| `data/profile/` | Synchronized settings plus local credentials and caches |
| `build/win-unpacked/` | Replaceable unpacked Windows application |

## Persistent data

All persistent application data stays under `data/`, outside replaceable build output:

- `data/library/` contains the active artwork library and version history. PNG files use Git LFS.
- `data/profile/settings.json` contains synchronized UI and generation preferences.
- `data/profile/` also may contain an Electron-encrypted API key and runtime caches. These local files are ignored by Git.
- `desktop/dist/` and `build/` are intermediate or replaceable build output.

Rebuilding never deletes `data/`. A fresh checkout restores synchronized settings and artwork, while local credentials and caches remain on the current machine. When the library or profile layout is first adopted, the app migrates the previous `%APPDATA%/Stronghold Art Studio Next` profile and retains the original as a backup.

Library paths inside this checkout are stored relatively where possible, so synchronized preferences remain usable in another clone. A deliberately selected external library still takes precedence.

## Development and verification

Run checks from `desktop/`:

```powershell
npm run build
npm test
npm run test:ui
npm run test:terrain
npm run test:paths
npm run test:walls
npm run package
```

The UI smoke suite uses an isolated temporary library and a mocked provider. It does not require a real API key or make billable generation requests. Screenshots and test output are written beneath `desktop/test-results/`.

Live provider behavior depends on account access and model availability. Cancelled or interrupted requests may already have been processed and billed by the provider, so retries are explicit and saved failures are never resubmitted automatically.

## Main workflows

### Generate and refine

Create scenes or creatures, freeze the request inputs, and save immutable PNG versions. Refinements branch from a selected version and can include highlights, comments, user instructions, global controls, and reusable guide rules.

### Review and learn

Compare generations side by side or with a wipe view. Review highlighted corrections, request a text-only visual check, and continue automatic corrections until the workspace reaches a pass or stops with preserved evidence. Saved reviews can add proposed rules only after an explicit novelty and scope check.

### Work with tiled assets

Generate seamless terrain by tracing a source region, or draw connected path and wall tile sheets with fixed cardinal geometry. Generated sheet requests retain source provenance, immutable references, and explicit retry behavior. Local previews help inspect edge continuity, but the provider-generated artwork should still be visually checked.

### Import and export

Open or copy a compatible Godot library, or use a directly supported legacy library in one application at a time. Artwork exports include PNG files plus provenance and frozen prompt information where applicable. Existing exports are not overwritten.

## Security and architecture

There is no separate hosted server or application database. Electron supplies the local runtime, while the React renderer communicates through a restricted preload bridge.

The renderer runs with context isolation and Node integration disabled. API credentials are stored outside the React interface using Electron's OS-backed encryption, and artwork records do not return the API key. External navigation and permission requests are blocked.

The main process validates provider PNG results and serves restricted local image paths from the active library. `STUDIO_DATA_DIR` redirects automated checks to an isolated temporary profile and library.

For implementation and provider details, official references include:

- [Electron security](https://www.electronjs.org/docs/latest/tutorial/security)
- [Electron clipboard](https://www.electronjs.org/docs/latest/api/clipboard)
- [OpenAI image-generation tools](https://developers.openai.com/api/docs/guides/tools-image-generation)

## Documentation

- [Desktop application guide](desktop/README.md)
- [Creature module](desktop/docs/creature-module.md)
- [Geometry controls](desktop/docs/geometry-controls.md)
- [In-app art reviews](desktop/docs/in-app-art-reviews.md)
- [Art direction review](desktop/docs/art-direction-review.md)
- [Source and benchmark history](desktop/docs/)
