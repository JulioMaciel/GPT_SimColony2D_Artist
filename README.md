# Stronghold Art Studio

A desktop art studio built with **Electron, React, and TypeScript**. The app, shared art resources, tests, and Windows packaging are in [`desktop/`](desktop/README.md).

This is a local app for this PC. Double-click **Start Studio.cmd** to open the built app immediately, without recompiling or unpacking an executable. Close the app and double-click **Rebuild Studio.cmd** after code changes.

All persistent data stays in the repository, outside the rebuild folders:

- `data/library/`: versioned artwork, guides, generation history and recovery files. PNGs use Git LFS.
- `data/profile/settings.json`: versioned UI and generation preferences.
- Other files in `data/profile/`: local encrypted API key and application caches; these stay out of Git.
- `build/win-unpacked/`: replaceable Windows app files.
- `desktop/`: source code, bundled resources, tests and build tools. `desktop/dist/` is intermediate output.

The artwork library and `settings.json` are synchronized through the repository. The encrypted key and runtime profile files remain local. Rebuilds preserve all of `data/`. On the first launch with this layout, the previous AppData profile is copied into `data/profile/`; the original remains as a migration backup. The saved library path is relative when it points inside this checkout, so synchronized preferences resolve in another clone.

Node.js 24 or later is needed to rebuild or develop the app. From the repository root, these commands also work:

```powershell
.\tools\start-desktop.ps1
.\tools\start-desktop.ps1 -Rebuild
```

For development, run `npm run dev` from `desktop/`. `npm run package` builds only the unpacked Windows app. See [the desktop guide](desktop/README.md) for workflows, library migration, rebuilding, and security details.
