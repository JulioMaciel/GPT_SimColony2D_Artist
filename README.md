# Stronghold Art Studio

A desktop art studio built with **Electron, React, and TypeScript**. The app, shared art resources, tests, and Windows packaging are in [`desktop/`](desktop/README.md).

The active image library is stored in the repository's `data/library` folder. Local artwork data is excluded from Git.

To start the app on Windows, install Node.js 24 or later and run:

```powershell
.\tools\start-desktop.ps1
```

For development, run `npm run dev` from `desktop/`. Build the portable Windows app with `npm run package`. See [the desktop guide](desktop/README.md) for workflows, library migration, packaging, and security details.
