# REVIEW-01 — Human art comparisons inside the desktop app

User-selected implementation, 22 October 2026. One scoped deliverable: extend the existing viewer with a Reviews workspace so human judgments can be recorded in the app.

## Scope

- Reuse the comparison viewer for frozen image pairs; show original requests, optional source/crop evidence, and paired interpretation text.
- Create a comparison from library versions and import a documented self-contained review-set JSON containing PNGs. Do not read external evaluation folders automatically.
- Save explicit A/B/tie/neither/unsure judgments and optional notes, with exact case/image identities, progress, resume and export.
- Keep review records separate from generation scores and model assessments, with verified local image copies and stale-case rejection. Keep per-library review files outside library.json; no library-format migration.
- Add focused persistence/import tests and an isolated desktop interaction check. No paid calls.

## Exclusions

No guide activation, learning calls, rating inference, automatic work-order gate release, source-art changes, storage recovery repair, or rollout of GUIDE-02/HIL-01. Missing historical review materials remain missing until supplied through a supported import; no substitute results or ratings.

## Completion

Document import/export and use. Finish this card through the normal checkpoint/handoff command, which packages the desktop app and Windows portable executable after the last workspace edit.
