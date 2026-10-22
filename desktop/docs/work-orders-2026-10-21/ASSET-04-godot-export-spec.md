# Retired — ASSET-04 Godot TileSet export

Discarded at the user's request on 2026-10-22. No Godot integration is wanted for now. This historical brief is not active work and must not be selected or implemented unless the user later reopens it.

---

# ASSET-04 — Specify one Godot TileSet export target (retired)

Priority: P3 · Type: Specification only · Planning status: retired.

Read the [single-task execution contract](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/docs/work-orders-2026-10-21/README.md) first. This file is one assignment; linked prerequisites are read-only context, not additional assignments.

## Prerequisites and readiness

No earlier code work order required. Requires target Godot version, terrain mode and one selected tile asset family.

## One deliverable

One version-specific TileSet export specification and reimport acceptance checklist.

## Allowed scope

- Document the selected engine version, terrain mode, tile dimensions, atlas mapping and resource/output contract.
- Map the current cardinal masks N=1, E=2, S=4, W=8 to the selected target and specify corners, junctions and transitions needing additional evidence.
- Define one first export slice and an engine reimport check for that slice.

Start in [types.ts](C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/src/shared/types.ts). These are navigation points, not permission to refactor their other responsibilities. A small adjacent helper or focused test is allowed only when necessary for this deliverable; report why.

## Explicit exclusions

- Implementing an exporter, supporting several engine versions, redesigning tile generation and generating images.
- Declaring the cardinal masks alone sufficient for an engine-ready resource.

## Acceptance and validation

- The spec makes target version/mode explicit and names an actual engine reimport test.
- The proposed first implementation is restricted to one asset family; unsupported cases remain explicit.

Paid-call budget: **0 image calls; 0 text calls.**

## Stop and handoff

Stop at the specification. Do not build the exporter or broaden engine support.

Before finishing after any workspace edit, run `npm.cmd run package` from `C:/Users/User/Documents/GPT_SimColony2D_Artist/desktop/` and wait for success, as required by [AGENTS.md](C:/Users/User/Documents/GPT_SimColony2D_Artist/AGENTS.md). Report a packaging failure clearly. For source changes, first run focused tests and the affected integration/interface checks; record pre-existing failures without expanding this assignment.

Hand off the selected ID, deliverable/artifact, changed files, checks and outcomes, package outcome, actual paid-call counts if any, and unresolved findings. A next work-order ID is a suggestion for the owner, not permission to continue. Do not mark this card complete if a required gate or check is still missing.
