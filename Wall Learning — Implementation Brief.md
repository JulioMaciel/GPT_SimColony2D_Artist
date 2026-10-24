# Wall Learning — Implementation Brief

Oct 22, 2026 · @Juketo

**What this is.** The implementation instructions for making Stronghold Art Studio learn the user's wall style and refine scenes faster. It holds *what to build*: steps, files, tests, limits. The reasoning and evidence behind it are in the Claude Doc **"V2 Post-mortem — Desecrated Cathedral Close · 30"**; you do not need it to implement a step.

## How to use this brief

1. You do **one step**. Take the lowest-numbered step whose row in the Progress log is *Not started* and whose *After* steps are *Done*. Optional steps (11, 12) only when the user asks.
2. Read this section, **Shared rules**, and your step. Read another step only if yours lists it under *After*.
3. Each step has the same parts: **Goal**, **After**, **Facts checked in the code**, **Do**, **Files**, **Do not**, **Done when**.
4. Stop when *Done when* is met and the package built. Add your Progress log row. Do not start the next step.
5. If something in the code contradicts a step, stop, record it in the Progress log *Notes*, and tell the user. Do not guess.

## Goal

The generated scenes are never shipped. The user lifts single assets (a wall, plant, object or terrain piece) from them as bases for SVG-style game assets. So the aim is **not** a perfect wall in one scene: the app must **keep learning the wall style the user prefers and draw better walls in later scenes and versions**, at lower cost and iteration time.

## Decisions already made by the user (binding)

- Region 02 of the Cathedral scene means **constructed walls match**: perimeter, garden and chapel outer walls share height, thickness and block style. The chapel's ruined top edge and rubble stay. It must not be narrowed to "the chapel's left and right walls" and must not ask to rebuild the ruin.
- The instruction the app derives from a note is **editable** before Generate.
- The wall rule in Step 2 is approved **exactly as written**. The footprint limit stays in its own protected seed line (the rule is split, not merged).
- The first style anchor is a clean wall the user picks in the app, from any scene generated in this app or an image they attach or paste into Learn from reference (extension requested on 2026-10-23). Catacombs · 11 was considered and rejected (its walls are not clean enough). No agent picks or saves anchors. Until the user finds a good example, Step 5 stays *Waiting for user crop*; the code is complete. If the chosen wall shows one face only, it is captioned as a right-face reference to mirror on the left.
- Pixel-exact preservation and scene-wide wall perfection are **not** goals. Both opposite faces stay required; cap-to-face proportions may vary. On 2026-10-23 the user asked to compare wall modes, including broader faces, before choosing a preferred approach. About 3:1 is one selectable mode, not a universal preference. Ratios belong in the selected convention, checker and captions, never as a number in the guide rule.

## Shared rules (every step)

1. Repository `C:\Users\User\Documents\GPT_SimColony2D_Artist`; app code in `desktop/src/{main,renderer,shared}`, tests in `desktop/tests`. Run commands from `desktop/`. Line numbers in this brief are from 2026-10-22 and drift: **search by the quoted symbol**.
2. **Package after your last change**: `npm.cmd run package` from `desktop/` (AGENTS.md). Wait for success and report any failure.
3. **No paid calls.** Test with the fake provider, fixtures and a copy of the library. Any live call needs the user's explicit approval and a cost estimate first.
4. **Do not edit `data/library` by hand** and never copy it into version control. It is git-ignored runtime evidence. Guide changes go through the app's own guide path (`LibraryStore.saveGuide`, IPC `saveGuide`), so history and hashes stay valid.
5. **Frozen jobs stay frozen.** Saved jobs keep their prompt, references and check policy. New behavior reaches new jobs through a new payload version or policy value, never by rewriting old records.
6. **Keep behavior selectable.** Put new behavior behind a policy value, setting or experiment flag. Do not change global defaults silently. Old records must still load.
7. **Preserve uncommitted work.** The workspace already had uncommitted application changes. Do not revert or reformat them; keep your diff focused.
8. **Do not run the work-order queue** (`desktop/docs/work-orders-2026-10-21/`, `$simcolony-next-task`). Existing cards there overlap Steps 5 and 8; read them as context only and do not mark them done.
9. **Test decisions, not implementation.** Add tests for the behavior each step decides. Run isolated UI checks on temporary libraries.

**Test commands** (from `desktop/`): `npm test` (all unit tests), `npm run test:ui`, `npm run test:generation`, `npm run test:reviews`, `npm run test:walls`, `npm run rules:report`, `npm run corrections:replay`, `npm run frozen:report`. Every step runs `npm test` and `npm run test:ui`, plus the ones its *Done when* names.

## Step index

| # | Step | Size | After | Needs the user |
| --- | --- | --- | --- | --- |
| 1 | Baseline fixtures | S | — | No |
| 2 | One consistent wall rule | S | 1 | To run the apply script on the real library |
| 3 | "Remember for all future scenes" control | S–M | 2 | No |
| 4 | Editable instruction, no re-interpretation | S–M | 1 | No |
| 5 | Wall style anchors | M | 2 | To pick a clean wall and save it in the app (waiting for a good example) |
| 6 | Track rules that are repeated | S–M | 3 | No |
| 7 | Scope sliders to the submitted notes | S–M | 1 | No |
| 8 | Clean crops for multi-note runs | M | 7 | No |
| 9 | Parallel scoped checks | S | 7, 8 | No |
| 10 | Measure whether it works | S (+ paid part) | 2, 5, 6 | Approval for the paid part |
| 11 | Next action when a review stops (optional) | M | 10 | No |
| 12 | Wall convention `two-face-wall/v1` (optional) | S | 2, 5 implementation | Two slider sentences approved; compare selectable proportions |

## Step 1 — Baseline fixtures

**Goal.** Capture the V2 run and the learning situation as small offline fixtures, so later steps can assert exact before/after numbers.

**After.** Nothing.

**Facts checked in the code.**

- `tests/` already has `studio.test.ts`, `corrections.test.ts`, `correction-replay-report.test.ts`, `frozen-payloads.test.ts`, `rules.test.ts` and `preference-review-fixture.ts`. Reuse their helpers (fake provider, temporary library) before writing new ones.
- The V2 evidence is runtime data and git-ignored: scene `ded1ec6f455f469ebcc653a3c52e33cf`; V1 job `650159c75b3d408fb91f6cd8a18e22c5`, revision `0e05f1bb1ee24f6fa7bb08ba637114fb`; V2 job `3a72cace06f24eeb811a77e84cd265af`, revision `a7ec599db2f249be9f671579b79b1517`; annotations Region 01 `30af0c3d…`, Region 02 `6e1d16fd…`, Region 03 `e3e51dea…`. Files: `data/library/jobs/3a72cace…/{request.json,response.json,correction-review.json,references/00–08.png}`.

**Do.**

1. Read the records above **read-only**. Write small hand-made JSON fixtures under `tests/fixtures/cathedral-30/`: the scene and parent revision, the three annotations (comment, instruction, turns, points, status), V1 and V2 `targets`, and a reduced `correction-review.json`. Take the exact slider keys and values from the real V2 `control_requests`; do not retype them from memory.
2. Use tiny generated PNGs of the right dimensions (1536×1024) with correct hashes. Do not copy real artwork.
3. Add `tests/cathedral-30-baseline.test.ts` with three tests, following the Studio-with-fake-provider pattern of `studio.test.ts`:
   - **Request:** preparing the V2 refinement produces **21** checklist items (3 notes + 18 controls) and **9** reference images.
   - **Review:** the reduced review has **2** assessments and **9** disagreements, and the stop reason is `review_required`.
   - **Learning:** a guide fixture containing the six wall rules and the Output check line (exact texts in Step 2) plus the three annotations whose review outcomes are `completed_no_change`.
4. Keep every number in one constants block at the top of the file. Later steps change those constants and say so in their *Done when*.

**Files.** `tests/cathedral-30-baseline.test.ts`, `tests/fixtures/cathedral-30/*`. No application code.

**Do not.** Do not change app code, copy real images, read the network, or write into `data/library`.

**Done when.**

- `npm test` passes and the baseline test asserts 21 / 9 / 2 / 9 / `review_required`.
- The fixture folder is under 1 MB and `git status` shows only new test files.
- Package built. Progress log row added.

## Step 2 — One consistent wall rule

**Goal.** Replace the contradictory wall rules in the guide with one rule, and stop asking the image model to check its own wall faces.

**After.** Step 1.

**Facts checked in the code.**

- The wall lines are guide **data** stored in the library; none of them is in `src`. Check whether `resources/ART_DIRECTION.md` (the seed for new libraries) contains the same lines and, if so, update it identically.
- `reviewPreferences` (`main/studio.ts`) already sends **every** editable rule to the model as `editable_rules`, and the v2 contract already has a `conflict` decision (`PreferenceReviewDecision` in `shared/types.ts`; `parsePreferenceReviewV2` in `main/rules.ts`). The conflict check therefore needs a test, not a new mechanism.
- `protectedEditableRule` in `main/rules.ts` is a word regex (`footprint`, `cell footprint`, `orthographic`, `excluded?`, `identity`, …). A rule that matches it can never be `replace`d by an automatic review: the decision turns into `conflict`. **Decision (user): split the rule.** The approved wall rule below carries no footprint sentence, so it stays replaceable by later reviews. The footprint limit lives only in the seed line "Keep caps and faces within wall footprints…" (table: Keep), which stays protected and changes by manual edit only. Add a test that the approved text does not match `protectedEditableRule` and the footprint seed line does. If the approved text matches, stop and tell the user; do not change the regex or the rule text.
- Precedent for a safe guide change: `tools/apply-reviewed-guide.ts` (dry run by default, `--expected-guide <id>` check, `--apply`, asserts all other collections are unchanged, writes before/after files).
- `mergeLearnedRules(base, accepted, { source, scopes, superseded, previousRules })` already records `superseded` rules (old text → new text). `consolidateLearnedRules` only merges per-source blocks, not meaning.

**Today's wall text in the guide:**

| Where | Text | Action |
| --- | --- | --- |
| Seed, Materials | "Stone walls: simple, consistent blocks, a narrow continuous capstone plane, darker faces, interlocking corners and selective wear." | Keep (material description) |
| Seed, Materials | "Show restrained left and right lateral faces on north–south wall runs." | Remove (covered by the new rule) |
| Seed, Materials | "Keep caps and faces within wall footprints so they do not cover neighboring gameplay cells." | Keep (the footprint limit; stays a separate, protected rule) |
| Learned, highlight | "Keep masonry walls low-profile and avoid exaggerated vertical faces that overpower their caps and surrounding ground." | Supersede |
| Learned, highlight | "For walls, retain a narrow cap and show two readable masonry faces, including at gameplay size." | Supersede |
| Learned, highlight | "Keep wall tops thin and show clear side faces from top to ground on vertical wall runs." | Supersede |
| Seed, Output check | "Before finishing the single requested PNG, check the camera, cardinal prop orientation, shared grid anchors including perimeter objects, wall faces, quiet natural terrain…" | Remove only the words "wall faces, " |

**Approved wall rule. Save exactly as written.**

> Walls: keep masonry walls low-profile. Every wall run, vertical or horizontal, shows a narrow continuous cap and two short, readable lateral faces (left and right on vertical runs, north and south on horizontal runs) with visible block courses. Faces stay thin and never grow tall enough to overpower the cap or hide the cell above. Walls follow whole cells and straight cardinal axes, with no diagonal runs.

**Do.**

1. Write `tools/apply-wall-rule.ts` on the pattern of `apply-reviewed-guide.ts`: arguments `--library`, `--expected-guide`, optional `--apply`. Without `--apply` it prints the wall lines it found (match the exact texts above; stop with a clear message if one is missing or changed) and the planned new guide text.
2. With `--apply` it builds the new text with `mergeLearnedRules` (the three highlight rules go in `superseded`, mapped to the approved rule), removes the one seed line and the words "wall faces, " as in the table, and saves with `store.saveGuide(text, "global", "", { summary, superseded_rules, rule_scopes })`. It asserts that every other collection is unchanged, like the precedent.
3. Add a test for the conflict path in the style of `tests/rules.test.ts` and `preference-review-fixture.ts`: a catalog containing the approved rule and the kept seed lines; proposal "Show clear side faces from top to ground on vertical wall runs"; a fake provider answers `conflict` citing the approved rule. Assert the request's `editable_rules` lists **all** active wall rules, the parsed decision is `conflict` with `existing_rule` equal to the approved text, and a citation of a rule that is not in the catalog throws.
4. Add the action **Merge rules on this topic** to the guide view: the user selects two or more active rules; the app makes one text-only request for a single merged rule; the user sees it next to the originals and approves or discards. Approval saves a guide version with the old rules in `superseded`. It never runs automatically.

**Files.** `tools/apply-wall-rule.ts` (new), `src/main/rules.ts`, `src/shared/learned-rules.ts`, `src/main/studio.ts` (`reviewPreferences`; new merge-request method), `src/renderer/App.tsx` (guide view), `resources/ART_DIRECTION.md` (only if it holds the lines), `tests/rules.test.ts`.

**Do not.** Do not run `--apply` on the user's real library yourself. Do not edit other sections of the Output check line (camera, grid anchors and the rest need their own review). Do not change protected policy text.

**Done when.**

- On a **copy** of the library: the dry run prints the table above; `--apply` creates one new guide version with exactly one active wall rule (the approved text) plus the kept seed lines, and the three highlight rules show as superseded with `superseded_by` pointing to it. All other collections are unchanged.
- `npm run rules:report` on that copy shows the wall rule stated once. Record the share of the active rule text that is about walls, before and after (free, computed from the guide). The share of the rewritten image prompt (`revised_prompt`, about 25% in the Oct 20 review) needs an image request, which this step forbids; it moves to Step 10, Part B (paid, needs the user's approval).
- The conflict test and the merge-action test pass. A test shows the approved wall rule does not match `protectedEditableRule` and the footprint seed line does. No image request is made anywhere in this step.
- Already applied on 2026-10-22 (guide `9319d43d…`) and verified; see the Progress log. Rollback if ever needed: save guide `537628a3…` as the current global guide. Do not apply again; the script refuses when the approved rule is already present.
- Package built. Progress log row added.

## Step 3 — Show what was remembered, and let the user force it

**Goal.** For each note the user sees what happened to its reusable preference, and can say "remember this for all future scenes" without waiting for the model's guess about scope.

**After.** Step 2.

**Facts checked in the code.**

- After a highlight is analysed (`analyzeAnnotation` in `main/studio.ts`, around the `reviewPreferences(base, annotation.global_rule …)` call), the app **already** reviews the proposed rule and saves a guide version when the decision is `add` or `replace`. It stores `global_rule`, `global_rule_review_decision`, `global_rule_review_reason`, `global_guide_revision_id` and `global_guide_learning_status` (`completed`, `completed_no_change`, `failed`) on the annotation (type in `shared/types.ts`, near `global_rule?`).
- Every review is also pushed to `annotation.guide_rule_reviews[]` with `decision`, `reason`, `existing_rule`, `existing_rule_id` and `proposal`.
- The review prompt says that image-wide scope in one scene does not establish a universal preference. That is why "dont draw windows on the walls" came back `local`, and why the user's explicit wish cannot override it today.
- IPC calls live in the map in `shared/types.ts` (`analyzeAnnotation`, `applyAnnotation`, `saveGuide`, …). `src/main/main.ts` registers them.

**Do.**

1. On each saved highlight card (search `renderer/App.tsx` for `global_guide_learning_status`) show the outcome in plain words, from `global_rule_review_decision`: `add` → "Added to the guide"; `covered` → "Already covered by: \<rule>"; `local` → "Kept for this scene only"; `replace` → "Replaced: \<rule>"; `conflict` → "Conflicts with: \<rule>"; `uncertain` → "Needs your decision"; empty/`unchanged` → "No reusable rule proposed". Add the one-line reason. Take the rule text from the last entry of `guide_rule_reviews`.
2. Add the button **Remember for all future scenes**. New IPC call `rememberAnnotation { id }`, handled by a new `Studio.rememberAnnotation`:
   - Proposal = the annotation's `global_rule`, or its `instruction` if there is none.
   - Call `reviewPreferences` with feedback `{ comment, clarifications, explicit_user_request: true }`. The flag flows into the frozen request through `source_evidence`.
   - In `preferenceReviewPromptV2` (`main/rules.ts`) add one sentence, **only when the flag is true**: the user explicitly asked to remember this for all future scenes, so do not return `local` for scope alone; still return `covered`, `replace`, `conflict` or `uncertain` as the evidence requires. Without the flag the prompt must stay byte-identical.
   - Save and record the result exactly like the analysis path. Move the shared commit block into one private method used by both.
3. Add a short list on the scene view: guide versions created from this scene's notes (`global_guide_revision_id` of its annotations), so the user can see the loop working.

**Files.** `src/main/studio.ts`, `src/main/rules.ts`, `src/shared/types.ts`, `src/main/main.ts` (IPC), `src/main/preload.ts` if it lists calls, `src/renderer/App.tsx`.

**Do not.** Do not change which notes are remembered by default; analysis keeps working as today. Do not start an image request. Do not bump `PREFERENCE_REVIEW_CONTRACT_VERSION`.

**Done when.**

- Region 01 fixture (decision `local`): the card says "Kept for this scene only" with the reason. Clicking the button makes **one** text review with `explicit_user_request: true`; a fake provider answering `add` creates a new guide version and updates the annotation fields.
- Region 03 fixture with a fake provider answering `covered`: the card shows "Already covered by:" and the rule text.
- The prompt for an annotation-analysis review is byte-identical to before (`npm run frozen:report` shows no change).
- No image request in either action. `npm test`, `npm run test:ui` pass. Package built. Progress log row added.

## Step 4 — Editable instruction, no re-interpretation

**Goal.** The instruction the app derives from a note can be corrected by the user before Generate, and the model that writes it stops replacing relative wording with a narrower scope.

**After.** Step 1.

**Facts checked in the code.**

- The user's literal wording is **already** sent. `correctionPayload()` in `main/prompts.ts` returns `original_user_comment` (the annotation `comment`), `user_clarifications` and `reviewed_instruction`; `correctionRequests()` blanks `reviewed_instruction` when it equals the comment or a clarification. **Do not add a `user_text` field.** Confirm that `correctionReviewPrompt` builds its notes from `correctionRequests` too; if not, fix that.
- The derived instruction is written when a highlight is analysed (`analyzeAnnotation`; start in `main/highlight-analysis.ts`) and stored in `annotation.instruction` with `status` `ready`. The user can answer a clarifying question (`analyzeAnnotation { id, answer }`) but cannot edit the instruction itself.
- Region 02 in V2: the comment said "the walls should keep the same height and style and width through the whole image. the left one here is quite different from the right one highlighted". The stored instruction became "Correct the mismatch between the left and right outer walls of the chapel, using the highlighted right wall as a reference". The lasso actually spans the ruined chapel wall on the left and the intact garden wall on the right.
- `sameCorrection` (`main/corrections.ts`) decides whether an earlier review still applies to a note.

**Do.**

1. Find where the instruction-writing prompt lives and write its file and function in the Progress log.
2. Add one rule to that prompt: never replace a relative reference ("the left one", "the highlighted one") with a named object or a narrower scope the user did not state; keep the relative words and offer the candidate reading as a suggestion.
3. Add the field `instruction_source` (`generated` | `user_edited`; missing means `generated`) to the annotation type, and a new IPC call `editAnnotationInstruction { id, instruction }` that sets `instruction` and `instruction_source = "user_edited"`. Do not add a `turns` entry (a user turn would be sent as a clarification). Re-analysis must not overwrite an instruction whose source is `user_edited`.
4. Check `sameCorrection`: if it ignores instruction text, include it, so an edit invalidates the earlier review of that note. Jobs already saved keep the instruction they were submitted with.
5. On the highlight card show the original comment and the instruction together, the instruction editable, labelled "Edited by you" after an edit. Editing makes no provider request. No extra confirmation step for clear notes.

**Files.** `src/main/highlight-analysis.ts`, `src/main/studio.ts`, `src/main/prompts.ts`, `src/main/corrections.ts`, `src/shared/types.ts`, `src/main/main.ts`, `src/renderer/App.tsx`.

**Do not.** Do not add a second copy of the user's text. Do not encode the Region 02 reading into the prompt; it goes only into the test fixture. Do not touch frozen job records.

**Done when.**

- With the Region 02 fixture the generation request and the check prompt both contain `original_user_comment` verbatim.
- A fixture note with a relative reference produces an analysis prompt that contains the new rule (the model's answer is not tested offline).
- Edit → save → reopen → re-analyse leaves the edited instruction intact; the next job's prompt uses it; an existing job's prompt does not change.
- An old annotation without `instruction_source` loads as `generated`.
- `npm test`, `npm run test:ui` pass. Package built. Progress log row added.

## Step 5 — Wall style anchors

**Goal.** Let the user save a wall they like as an image reference, and send it with future wall work, so style is learned from a picture and not only from sentences.

**After.** Step 2.

**Facts checked in the code.**

- A reference is a `Reference` record (`shared/types.ts`): `scene_id`, `role` (a free-text string), `title`, `image_path`, `active?`, `generation_use?`. Global references use `scene_id: ""`; the **Master style** reference is one. `LibraryStore.addReference(sceneId, file, role)` creates them. `LibraryStore.crop(bytes, rect)` and `main/regions.ts` already crop regions.
- `prepare()` in `main/studio.ts` builds the reference list (around `refs.unshift({ ...parent, role: "Parent image" … })`, then the wall construction target, the correction locators and the clean close-ups) and removes duplicates into `unique`. **The Parent image is first**, and the clean-crop treatment throws if `fullSceneRefs[0]` is not the Parent image. So anchors must go **after** the Parent image.
- The wall tile sheet is built by `composeWalls(scene, parent, targets, note, guides, annotations)` in `main/walls.ts`, selected by `scene.walls` in `prepare()`.
- Existing work-order card `desktop/docs/work-orders-2026-10-21/ASSET-02-style-anchor-spec.md` is a spec-only card, not started. Read it for its rubric ideas. This step supersedes it; do not mark it done.
- Evidence for the first source: a note on Catacombs · 11 (Oct 18) reads "great drawing of the wall right side. try doing the same to the left side as well".
- **Global references are filtered at the top of `prepare()`**: a reference with `scene_id: ""` is included only for ordinary scenes, or when its role matches `/master/i`. Wall tile scenes (`scene.walls`), paths, terrain and creatures therefore **drop** a global `Style anchor` unless that filter is extended. Extend it for active anchors, then apply the per-topic choice in Do 3.

**Do.**

1. **Save as style anchor.** On a selected region or highlight in the viewer, add an action with a topic (`wall`, `plant`, `terrain`, `prop`) and a name. It stores a clean crop of that region of the saved revision as a global reference with role `Style anchor`, plus `anchor_topic`, `source_scene_id`, `source_revision_id`, `source_sha256` and normalized `bounds`. In Learn from reference, offer the same action on the original attached or pasted reference, with manual crop selection, a clean preview and `source_learning_session_id` instead of scene/revision provenance. It makes no provider request and requires no discussion or guide save. The user picks the region; nothing is saved automatically.
2. **Manage anchors.** A small list lets the user rename, remove or disable an anchor (use `active`).
3. **Choose anchors per request.** In `prepare()`, include an anchor only when its topic is mentioned by the brief or by an included note (a small keyword table per topic is enough). At most **1 per topic and 3 in total**. Insert them after the Parent image and the Master style, before the correction references. Send each as a small high-detail crop.
4. **Caption.** "STYLE ANCHOR — \<topic>: match this asset's construction, proportions and drawing style. Do not copy its layout or surroundings. It does not override the Parent image or the user's corrections." Put the caption text next to the other reference captions in `main/prompts.ts`.
5. **Wall tile workflow.** Pass the wall anchor to `composeWalls` jobs as a style reference, so a wall liked in a scene becomes the style source for a wall tile sheet.
6. **Freeze.** Record the ordered anchor ids, hashes, source and bounds on the job, so a retry sends the same images.
7. **Eligible sources.** Images generated in this app and images deliberately attached or pasted into Learn from reference may become anchors. The latter exception was requested by the user on 2026-10-23. Ordinary imported revisions remain ineligible. Anchor management, topic selection, crop limits and frozen retries work the same for both eligible sources.
8. **First anchor.** The user saves it in the app from a clean wall they pick in any generated scene or learning reference (not Catacombs · 11). Do not choose or save it for them, and do not wait on it to finish the code. If the wall shows both faces, the note "Cap about 3× one face." is enough. If it shows one face only, the user types "Right face only: draw the left face as its mirror. Cap about 3× one face." Add an optional `anchor_note` field to the save dialog, stored on the reference and appended to the caption.

**Files.** `src/shared/types.ts` (`Reference`), `src/main/library.ts` (`addReference`, crop), `src/main/studio.ts` (`prepare()`), `src/main/walls.ts`, `src/main/prompts.ts`, `src/main/regions.ts`, `src/main/main.ts` (IPC), `src/renderer/App.tsx` and `src/renderer/Viewer.tsx`.

**Do not.** Do not exceed 3 anchors or add more than one per topic. Do not put anchors before the Parent image. Do not change how Master style works. Do not make a paid call.

**Done when** (fake provider).

- Saving an anchor creates the reference record and file with no provider request.
- Learn from reference offers manual cropping, naming, optional notes and anchor management without a discussion or guide save. Learning-source provenance survives restart and frozen retries, including after the original reference is removed.
- A brief that mentions walls sends the wall anchor with its caption after the Parent image and Master style; a brief without walls sends none.
- With three anchors saved (wall, plant, terrain) and a request that mentions two topics, exactly two are sent; a fourth anchor is refused with a visible message.
- A wall tile job includes the anchor as a style reference.
- Existing jobs retry byte-identically (`npm run frozen:report` unchanged).
- `npm test`, `npm run test:ui`, `npm run test:walls` pass. Package built. Progress log row added.

## Step 6 — Track rules that exist but are repeated

**Goal.** Show which guide rules the user keeps repeating in new notes. A rule that keeps coming back is a rule the image model is not following, and that points to what to fix next (an anchor, the tile workflow).

**After.** Step 3.

**Facts checked in the code.**

- `learnedRuleOccurrenceCounts(text)` in `shared/learned-rules.ts` counts **duplicate rule sentences inside the guide text**. `main/rule-report.ts` uses it to compare a guide before and after consolidation. It knows nothing about notes. **Do not extend or repurpose it.**
- The right signal is already stored. Each rule review pushed to `guide_rule_reviews[]` on an annotation (also on feedback and style sessions) has `decision`, `existing_rule`, `existing_rule_id`, `proposal`, `source_kind`, `source_id` and `created_at`. A `covered` review means the guide already held a rule when the user wrote the note again.
- An annotation has `scene_id` and `revision_id` (`shared/types.ts`).
- `npm run rules:report` runs `tools/rule-render-report.ts`; `main/rule-report.ts` holds the report logic.

**Do.**

1. Add a pure function, for example `ruleRepeatReport(data)`, in `shared/learned-rules.ts` or a new `main/rule-repeats.ts`. For every completed review with decision `covered` (and, separately, `conflict`) group by `learnedRuleKey(existing_rule)`. For each rule return the notes (annotation id, scene id, revision id, date, comment), the number of **distinct scenes** and of distinct scene + revision pairs. Two notes on the same scene and revision count once.
2. Add a section to the rule report: "Rules repeated after being saved", sorted by distinct scenes: rule text, scenes, versions, latest date. Flag a rule at **3 or more distinct scenes** with "Not changing the result. Consider a style anchor or the tile workflow." Report notes with decision `unchanged` or no rule cited separately as "No rule proposed".
3. Show the same count and flag next to the rule in the guide view (match by rule key).
4. Take no automatic action. The report reads the library and writes nothing to it; follow how `tools/rule-render-report.ts` opens the library.

**Files.** `src/shared/learned-rules.ts`, `src/main/rule-report.ts`, `tools/rule-render-report.ts`, `src/renderer/App.tsx`.

**Do not.** Do not change `learnedRuleOccurrenceCounts`. Do not backfill or write into the library. Do not hard-code counts.

**Done when.**

- A unit test with synthetic reviews of one rule from scene A (two notes, same revision), scene B, then scene C: after A and B the count is 2 and not flagged; after C it is 3 and flagged.
- `npm run rules:report` on a copy of the current library lists the wall rules with their counts and scenes. Record the numbers in the Progress log (an earlier read of the data found about 4 `covered` and 5 `unchanged` wall notes; verify, do not assume).
- `npm test`, `npm run test:ui` pass. Package built. Progress log row added.

## Step 7 — Scope sliders to the submitted notes

**Goal.** A slider the user moved but did not write a note about must not enter the request next to the notes that were written. In V2, 3 notes plus 18 slider changes made a 21-item checklist, and the edit model did the cheap global part (a recolor) and kept the wall geometry.

**After.** Step 1.

**Facts checked in the code.**

- In `prepare()` (`main/studio.ts`): `controls = pendingControlRequests(…)` (from `main/control-outcomes.ts`) and `requests = [...annotations, ...controls]`. `controls` is used again in three more places: the `strategyParent` filter of the parent job's `control_requests`; `carriedControls`, which adds the "CONTROL OUTCOMES STILL TO VERIFY" text to the prompt; and `checkContent` / `frozenChecks`, built from `requests`.
- Filtering `controls` is **not enough**: `compose(scene, parent, input.targets, …)` in `main/prompts.ts` also derives slider instructions by comparing `input.targets` with the parent's targets (`controlInstructions` in `main/direction-parameters.ts`).
- Controls are annotation-like (`id: "control-<key>"`, `comment`, `instruction`). A wall control is "named by a wall target" when `usesWallSideTarget(control, note)` (`shared/wall-target.ts`) is true; `wallTargetIds` in `prepare()` is built the same way from `requests`. In V2 the wall target listed `control-wall_height` and `control-wall_faces`.
- Controls use absolute, unbounded units; a change of 0→1 can activate an inherited option. Never discard a control, only defer it.

**Do.**

1. In `prepare()`, when the job has one or more included notes (`annotations.length > 0`), split `controls` into **applied** and **deferred**. Applied = an included note is a wall-side target (`usesWallSideTarget(note)`) and the control itself passes `usesWallSideTarget(control, note)`. Everything else is deferred. With no notes, nothing changes: all controls apply. **Check on the V2 fixture that exactly `wall_height` and `wall_faces` are applied. If the predicate gives a different set, stop and report it.**
2. Add the opt-in `includeStyleChanges` to the generate input (default off when notes exist) that keeps today's combined behavior.
3. Use the applied list instead of `controls` in all four places above. Build an `effectiveTargets` object where every deferred key is reset to the parent's value, and pass it to `compose`, `composeWalls`, `composePaths` and `composeTerrain` instead of `input.targets`.
4. Persist `deferred_controls` on the job, each with `control_key`, `from_value`, `to_value` and `revision_id`. They must survive restart and branching and must not be reported as implemented.
5. The result revision's saved targets must reflect what was actually applied (`effectiveTargets`). Read how `renderer/App.tsx` initializes slider state (from the revision's targets or from separate state) and make sure a deferred choice stays visible as pending and does not silently reset. The next `prepare()` without notes must propose the deferred controls with their original baselines.
6. Show the list "Not applied this run" on the job. When `wall_height` decreases while `wall_faces` increases in one job, show a warning; do not pick a winner.
7. Do not decide relevance with a model call. Water sliders on a scene without water are deferred like any other non-applied control.

**Files.** `src/main/studio.ts`, `src/main/control-outcomes.ts`, `src/main/prompts.ts`, `src/main/direction-parameters.ts`, `src/shared/wall-target.ts`, `src/shared/types.ts`, `src/renderer/App.tsx`, `src/renderer/DirectionSliders.tsx`.

**Do not.** Do not rewrite saved jobs. Do not drop one-unit changes. Do not change behavior for a job with notes and no slider changes, or sliders and no notes.

**Done when** (V2 fixture from Step 1; update its constants: checklist 21 → 5).

- Applied controls are exactly `wall_height` and `wall_faces`; `deferred_controls` holds the other 16.
- The frozen prompt contains no saturation, warmth, texture, gradient, accent, contact-shadow, water or lighting instruction. The frozen checklist has 5 entries (3 notes + 2 wall controls).
- A following `prepare()` from the resulting revision with no notes proposes the 16 deferred controls with their original baselines.
- A notes-only job produces a request byte-identical to one stored before this step; a sliders-only job still applies all sliders; saved jobs open and retry unchanged (`npm run frozen:report`).
- `npm test`, `npm run test:ui`, `npm run test:generation` pass. Package built. Progress log row added.

## Step 8 — Clean crops for multi-note runs

**Goal.** Stop sending the model several tinted copies of the same scene; send one clean close-up per correction. V2 sent 9 images, four of them near-identical full scenes, and image input tokens rose from 896 (V1) to 9,203 (V2).

**After.** Step 7 (fewer corrections per request keeps the rules simple).

**Facts checked in the code.**

- `prepareImageTreatment(input, refs, annotations, parent, strategy)` in `main/studio.ts` runs only when `input.imageTreatmentExperiment === "clean-crop-bounds/v1"` and falls back with `one_current_correction_required` unless exactly one correction is present. Types: `imageTreatmentExperiment?: "clean-crop-bounds/v1"` and `experiment: "clean-crop-bounds/v1"` in `shared/types.ts`.
- Per correction `prepare()` builds a reference with role `Target region guide` (the tinted locator, with `annotation_id`) and one with role `Clean correction close-up`. For wall targets `archiveLocator` sets `generation_use` to false on the locator.
- Retries rebuild the payload from the frozen treatment (code that checks that `fullSceneRefs[0]` is the Parent image, then adds the crop caption "CLEAN CORRECTION CROP AND NORMALIZED BOUNDS…"). Existing fallback reasons include `locator_reference_unavailable`, `clean_crop_not_available_for_generation` and `annotation_bounds_are_not_from_current_parent`.
- The existing card `docs/work-orders-2026-10-21/IMG-02-crop-bounds-treatment.md` describes v1. Read it for context; do not mark it done.

**Do.**

1. Add `clean-crop-bounds/v2` next to v1 in the generation-input and saved-treatment types, with a per-run opt-in in the refinement panel. v1 behavior and its retries stay unchanged.
2. Split the validation that v1 does for one correction into a function that runs **per correction**: the annotation belongs to the current parent revision; normalized bounds and pixel rect are valid; crop provenance matches (`source_sha256`, `sameRect`); the crop bytes reproduce from the parent; parent hash and dimensions match.
3. For each correction that passes: mark its tinted locator `generation_use = false` and keep the clean crop with the correction id and normalized bounds. For one that fails: retain that correction's established locator fallback and any valid approximate crop, and record `fallback_reason` for it only. Withhold invalid crop bytes from generation while preserving their source file for provenance. One invalid correction must never remove the parent or another correction's evidence.
4. Keep the archived locator files for provenance and for the checker; only the generation payload changes.
5. Treat inherited locations (a note made on an earlier revision) as approximate, with the existing reason `annotation_bounds_are_not_from_current_parent`.
6. A crop locates an example; it does not limit scope. Keep the caption text that says bounds do not change the correction's explicit matching-instance scope, and keep "across the full image" in instructions that say it.
7. Freeze the ordered reference identities, captions, hashes, bounds and the per-correction treatment on the job in the v2 treatment payload, so a retry replays the same images. Preserve the selected policy in automatic follow-ups. Changes to evidence after freezing must stop a retry before it sends a provider request.
8. This checkout has no existing v1 UI selector. Add **Use clean close-ups for corrections (experimental)** beside the style-slider option in `RefinementPanel`, shown when a parent and included highlights exist. It selects v2 for the next refinement and starts unchecked for each newly selected version. Keep v1 available internally.

**Files.** `src/main/studio.ts`, `src/main/regions.ts`, `src/main/prompts.ts`, `src/shared/types.ts`, `src/renderer/App.tsx`, `tests/studio.test.ts`.

**Do not.** Do not change v1. Do not claim a token or quality saving; this step only changes the payload, and savings are measured in Step 10.

**Done when** (fake provider; update the Step 1 submitted-image constant: 9 → 6; retain a separate archived-reference count of 9).

- A fully valid V2-style job with 3 current corrections sends 6 images: Parent image, wall construction target, master style, 3 clean crops. All 9 reference records and the 3 locator files remain archived; assert the actual provider payload image count.
- One inherited and two current corrections: two locators dropped, the third kept, with the reason recorded on that correction only.
- Corrupting one cached crop before preparing a job triggers fallback for that correction only. Corrupting a frozen job image or changing its saved bounds, captions, order or treatment stops the retry before any provider request.
- Existing v1 single-correction tests pass unchanged; saved jobs retry byte-identically.
- `npm test`, `npm run test:ui`, `npm run test:generation` pass. Package built. Progress log row added.

## Step 9 — Parallel scoped checks

**Goal.** Cut the time spent checking an image. V2 ran the overview pass (73 s) and then the detail pass (95 s). They do not depend on each other, so running them together should take about as long as the slower one (about 95 s instead of 168 s). Measure that live in Step 10; do not claim it before.

**After.** Steps 7 and 8 (smaller checklists, fewer images per check).

**Facts checked in the code.**

- In `prepare()` the policy is read as `input.correctionCheckPolicy ?? "dual"` and validated: anything other than `dual` or `conditional` throws "Choose a supported correction-check policy." The mode is frozen on the job (`{ version: 1, mode: correctionCheckMode }`).
- The checks run in a loop `for (const pass of ["overview", "detail"] as const)` in `main/studio.ts`. It skips the detail pass under `conditional` when `review.skipped_passes` says so, and it **already recovers a saved assessment** (`savedAssessment`, using `provider_response_file`) instead of re-requesting it.
- Results are combined by `reconcileCorrections` (`main/corrections.ts`), called after the loop (also with `{ conditionalOverviewOnly: true }`). Stop reasons are computed by `nextAutomaticCorrection` (`check_failed`, `passed`, `feedback_changed`, `review_required`, `stalled`, `limit`) using `automaticRepairNeedsReview` and `correctionsStalled` from `shared/corrections.ts`.
- The shared state both passes touch: the `review` object, `atomicJson(reviewFile, review)`, `this.store.commit` and `this.busy.label`.
- The only reason for the serial order is that the detail pass reuses about 5K cached tokens from the overview pass. Parallel passes lose that: expect about 5K more input tokens at full price. Accepted; record it, do not try to avoid it.

**Do.**

1. Add the policy value `parallel` to the policy types in `shared/types.ts` (the job's `CorrectionCheckPolicy.mode` and the generate input's `correctionCheckPolicy`), to the validation in `prepare()`, and freeze it on the job like the others. There is no policy selector in the UI today (`conditional` is reachable only through the generation API and tests), so add one **unchecked** checkbox in the refinement panel, "Run the two correction checks in parallel (experimental)", beside the Step 7 and Step 8 options; checking it sends `correctionCheckPolicy: "parallel"`, and the choice carries into automatic follow-up redraws the way the Step 8 option does. Do not add a selector for `dual` or `conditional`. `dual` stays serial and stays the default. `parallel` always runs both passes (it is not combined with `conditional`).
2. In `parallel` run the overview and detail requests together (`Promise.all`). Each stays independent; neither receives the other's verdict.
3. Make the shared state safe for two writers: serialize the `atomicJson` and `commit` writes with a small queue, write results in a fixed order (overview, then detail), and show both passes active in `busy.label`.
4. Persist each assessment as soon as it completes, through the existing saved-assessment path. A failed sibling, a cancellation or a restart must not discard a completed, billed response and must not resend it.
5. Run `reconcileCorrections` once, after both have settled. If one pass failed, record the failure and end with `check_failed`; never report `passed` from half the evidence.
6. For `parallel` only, add one sentence to the check policy text: "evidence: one sentence per item; repair direction only for unmet items". Do not set an output-token cap that could cut a checklist mid-JSON. The checklist is already scoped by Step 7; do not grade deferred controls.

**Files.** `src/main/studio.ts`, `src/main/corrections.ts`, `src/shared/corrections.ts`, `src/main/prompts.ts` (`CORRECTION_CHECK_POLICY`), `src/shared/types.ts`, `src/renderer/App.tsx`.

**Do not.** Do not change `dual` or `conditional` behavior or prompts. Do not make a live call. Do not add an output cap.

**Done when** (fake provider).

- With a fake provider that delays each pass by 50 ms, `parallel` finishes in under 100 ms and `dual` in over 100 ms; both produce identical saved review contents for the same answers, also when the passes complete in reversed order.
- One failing pass leaves the other saved and visible; a retry re-requests only the failed pass; the job ends `check_failed`.
- Cancelling in flight saves any completed pass and starts no new request. Restarting with one saved pass requests only the missing one.
- A job saved with `dual` or `conditional` still runs as before with its original prompts (`npm run frozen:report` unchanged). The checkbox is off by default; unchecked sends no `correctionCheckPolicy`, and checked saves `mode: "parallel"` on the job and on its automatic follow-ups.
- `npm test`, `npm run test:generation`, `npm run test:reviews` pass. Package built. Progress log row added.

## Step 10 — Measure whether it works

**Goal.** Know, with numbers, whether the app is learning (fewer wall notes per new scene) and whether runs got faster and cheaper.

**After.** Steps 2, 5 and 6; Steps 8 and 9 for the timing comparison.

**Facts checked in the code.**

- Reusable tooling exists: `npm run usage:report` (`tools/usage-report.ts`, `main/usage-report.ts`) for tokens and cost; the art benchmark (`tools/art-benchmark.ts`, `tools/run-art-benchmark.mjs`, configs `tools/art-benchmark*.config.json`, `tests/art-benchmark.test.ts`); `tools/paid-art-comparison.ts`; `tools/learning-proof.ts`. Read them before adding anything; extend rather than duplicate. Do not run the work-order cards that mention them.
- Provider settings that stay fixed for comparisons: image quality `medium`, size 1536×1024 (`main/provider.ts`).

**Part A — free metric. Build it now.**

1. Add a read-only report (`npm run learning:report`, or a section of `rules:report`) that, for each scene in creation order and by week, counts: wall-related notes (comment or user turns matching `\bwalls?\b`, case-insensitive), and how many of them ended `completed_no_change`. Use `global_guide_learning_status` and `global_rule_review_decision`.
2. Print the baseline from the current library: **28 wall notes across 18 scenes** (Oct 16–22, 2026). If your count differs, explain why in the Progress log.
3. The success signal is a downward trend in wall notes per new scene after Steps 2 and 5. Judge it over at least five scenes; one scene proves nothing.

**Part B — paid checks. Only with the user's explicit approval and a cost estimate.**

1. *Wall benchmark.* Reuse the art benchmark. The user chooses 3 fixed scene briefs that contain walls. Generate each once with the guide before Step 2 and once after Steps 2 and 5, everything else identical: 6 image calls, no checks. The user rates each wall 1–5 on three questions: both sides visible, low profile, consistent along the run. Compare averages.
2. *Refinement check.* One refinement from the V1 parent (`0e05f1bb…`) with the same three notes and V2's slider state, using Steps 4, 7, 8 and `parallel` checks: 1 image call and 2 text calls. Record actual call counts, total latency, image and text tokens, cache hits and checklist size. Compare with V2: 3 min 45 s, 9 images, 21 checklist items.
3. Decide nothing from the model's own checks; the user judges by eye.

   *Prompt share (moved from Step 2).* In the wall benchmark generations above, read each `revised_prompt` and record the share of it that is about walls, before and after the new guide (the Oct 20 review measured about 25%). It needs no extra call.

**Files.** `src/main/rule-report.ts`, `tools/rule-render-report.ts` or a new `tools/learning-report.ts`, `package.json` (script), `tests/`.

**Do not.** Do not write to the library. Do not start Part B without approval. Do not promote any default from these results; report them.

**Done when.**

- Part A prints the per-scene and per-week table and the 28 / 18 baseline from the real library (read-only), with a test on a small synthetic library.
- Part B is either run with approval and the numbers written in the Progress log, or marked *waiting for user approval* with the estimated cost.
- `npm test` passes. Package built. Progress log row added.

## Optional steps

Take these only after Steps 1–10 are Done and the user asks for them. Neither blocks anything above.

## Step 11 — Optional: a next action when a review stops

**Goal.** When an automatic correction run stops, tell the user what they can do next. V2 ended with stop reason `review_required` and nothing on screen suggested a step. Not auto-repairing was the right call; leaving the user without a next step was not.

**After.** Step 10.

**Facts checked in the code.**

- `nextAutomaticCorrection` (`main/studio.ts`) returns the stop reasons `check_failed`, `passed`, `feedback_changed`, `review_required` (when `automaticRepairNeedsReview(review)`), `stalled` (`correctionsStalled`) and `limit`. The helpers are in `shared/corrections.ts` (`currentUnresolvedCorrections`, `MAX_AUTOMATIC_CORRECTIONS`).
- A focused repair already exists as `focusAnnotationId` in the generate input.

**Do.**

1. Do not queue a repair just because the aggregate status is `needs_changes`. Keep every protection: uncertainty handling, the attempt limit, the defect-location requirement, cancellation.
2. Count disagreements and unmet items only over the submitted contract. After Step 7 the control disagreements are gone and only genuine ambiguity remains.
3. On the job show, for each stop reason, a one-line cause and its actions: `review_required` → open the disputed items; `stalled` → edit the instruction (Step 4); `limit` → focused repair of one named unmet correction (`focusAnnotationId`); `check_failed` → recheck.
4. A recheck is text-only and says so. A focused repair is a new image request and starts only on an explicit click. Satisfied corrections stay protected.
5. An item on which the two passes disagree is shown as *uncertain* with both pieces of evidence, never as satisfied or failed.

**Files.** `src/main/studio.ts`, `src/shared/corrections.ts`, `src/shared/types.ts`, `src/renderer/App.tsx`.

**Do not.** Do not start any request when the view opens or on a stop. Do not raise the automatic attempt limit.

**Done when** (the saved V2 review from Step 1 as fixture).

- The job view states the stop reason, lists Region 02 as disputed and Region 03 as unmet, and offers: edit the Region 02 instruction, focused repair of Region 03, recheck (labelled text-only).
- Opening it creates no provider request; deferred controls never appear as disagreements.
- `npm test`, `npm run test:ui` pass. Package built. Progress log row added.

## Step 12 — Optional: name the wall convention in wall-target jobs

**Goal.** Put one named, versioned wall convention into the generation prompt, the check prompts and the wall reference caption, so the generator and the checker follow the same rule.

**After.** Steps 2 and 5 implementation. The user explicitly started this step while Step 5's first real anchor still awaits a user crop. The two slider sentences were approved on 2026-10-23. The later user decision below supersedes the fixed-ratio assumption.

**Facts checked in the code.**

- `shared/wall-target.ts` defines `WALL_TARGET_ID = "north-south-wall-faces-v1"`, `WALL_FEATURES` (`left_lateral_face`, `right_lateral_face`, `narrow_top_cap`), the horizontal equivalents, `CARDINAL_WALL_INSTRUCTION` and `WALL_TARGET_INSTRUCTION` ("BOTH left and right masonry side faces flanking a narrower central top cap"). `wallTargetSpec` also adds `orientation_height_consistency` and `corner_junction_continuity`.
- The protected camera text (`GENERATION_AUTHORITY_POLICY`, `LOCKED` in `main/prompts.ts`) says orthographic top-down with one consistent sprite perspective, and the earlier guide allowed only "a small front face". Nothing declares the two-face wall as an exception. Step 2 already aligned the guide rule.
- **Updated user decision, 2026-10-23:** proportions may vary, and broader faces may be preferred; offer different wall modes with both opposite faces required so the user can compare. The earlier 3:1 proportion (Catacombs · 11: cap about 27 px, one face 8–9 px) is one selectable option. Compare thin faces (3:1 cap to one face), equal planes (1:1), and broad faces (2:3, matching the existing tile template). Use approximate ratios in the selected convention, check prompts and reference captions. The guide stays qualitative. The convention states a requested target, not evidence that current output satisfies it.

**Do.**

1. Define `two-face-wall/v1` once in `shared/wall-target.ts`.
2. Add a per-run mode choice with local comparison diagrams; Existing wall behavior stays selected by default. When the user selects a mode and the job has a wall target (`wallTargetIds.length` in `prepare()`), put the named convention and selected proportion into the generation prompt, both frozen check prompts and the `Wall construction target` reference caption. Use the matching mode diagram. Include the same exception sentence: wall construction uses the two-face convention shown in the wall construction reference and overrides "one consistent sprite perspective" for walls only; ground, props, roofs and paths stay orthographic top-down. Do not expand the requested orientation or matching-instance scope.
3. Let `WALL_INSTRUCTIONS` in `main/walls.ts` read the shared tile-specific form of the broad-face convention. Keep the established 32 px tile wall, 8 px cap and both 12 px faces; its prompt bytes remain unchanged. The three comparison modes apply to scene wall-target refinements.
4. For selected convention jobs make `wall_height` and `wall_faces` compose instead of conflict, using the two user-approved sentences: “Set the combined projected height of the cap and both faces in cell units, consistently on every wall orientation.” and “Within that combined height, control how clearly both symmetric side faces are exposed while keeping their proportions balanced.” Existing behavior keeps its prior control wording. The new mode panel explains the meanings; the old opposing-slider warning does not apply to convention jobs.
5. Freeze the mode and ordered reference evidence on new jobs, and retain the mode in automatic follow-ups and explicit focused repairs. Jobs saved earlier keep their old wording. Selecting a mode with no wall target has no effect.

**Files.** `src/shared/wall-target.ts`, `src/main/prompts.ts`, `src/main/walls.ts`, `src/shared/control-semantics.ts`, `src/main/direction-parameters.ts`, plus the job/input types, preparation/storage and renderer mode controls, generated reference diagrams, `tests/walls.test.ts` and UI smoke checks.

**Do not.** Do not edit the guide in the library. Do not change jobs without a wall target.

**Done when.**

- An opted-in wall-target job's generation prompt, both check prompts and reference caption contain the same convention id, selected mode and exception sentence; a job without a wall target is byte-identical to before. The mode-specific reference images differ. Existing behavior and saved retries keep their previous wording.
- The rendered `wall_height` and `wall_faces` texts no longer contradict each other when both change in one job.
- `npm test`, `npm run test:walls`, `npm run test:ui` pass. Package built. Progress log row added.

## Out of scope

Do not implement, even if it looks useful: a masked repaint of scene walls (`input_image_mask`); raising image quality to `high`; a scene-level wall compositor; a benchmark of serial vs parallel vs conditional checks; an editable contract UI with revision hashes; any change to global defaults. Their reasons are in the post-mortem doc.

## Verification and hand-off

1. **Per step:** the tests named in the step, then `npm.cmd run package`. Add the Progress log row before stopping.
2. **After Step 9:** replay the V2 fixture end to end with the fake provider. Expected: 5 checklist items, 6 images, `parallel` checks, no deferred control text in the request, and every saved job still retrying byte-identically (`npm run frozen:report`).
3. **Live checks** are in Step 10 Part B only, and need the user's approval and a cost estimate.
4. **Human review decides.** The user judges the wall look, the Region 02 reading, window removal, unrelated changes and gameplay readability. Pixel measurements and model checks support that review; they do not replace it.
5. **Hand-off message** from each agent: step number, what shipped, tests run and results, package result, paid calls made (expected zero), anything that contradicted this brief, and how to turn the behavior off (policy value, flag or setting).

## Progress log

Keep the table short. When you finish or block a step, update its row here and add an entry under **Log entries** below with tests, package result and notes. Do not edit another agent's row or entry.

| Step | Status | Agent | Date |
| --- | --- | --- | --- |
| 1 | Done | Codex | 2026-10-22 |
| 2 | Done | Codex | 2026-10-22 |
| 3 | Done | Codex | 2026-10-22 |
| 4 | Done | Codex | 2026-10-22 |
| 5 | Waiting for user crop | Codex | 2026-10-22 |
| 6 | Done | Codex | 2026-10-22 |
| 7 | Done | Codex | 2026-10-22 |
| 8 | Done | Codex | 2026-10-23 |
| 9 | Done | Codex | 2026-10-23 |
| 10 | Part A done; Part B setup ready, waiting on anchor and custom briefs | Codex | 2026-10-23 |
| 11 (opt.) | Done | Codex | 2026-10-23 |
| 12 (opt.) | Done — selectable two-face modes | Codex | 2026-10-23 |

## Log entries

One entry per finished or blocked step, newest last. Put tests, package result and notes here, not in the table.

### Step 1 — Done (Codex, 2026-10-22)

- **Tests:** `npm test` (223 passed); `npm run test:ui` passed standalone.
- **Package:** Pass; final rebuild after this log update.
- **Notes:** Offline 56 KB fixtures; no application code or runtime library changes; zero provider calls. A concurrent UI run timed out once; standalone rerun passed.

### Step 2 — Done (Codex, 2026-10-22; blocker resolved in review)

- **Tests:** `npm test` (228 passed); `npm run test:ui` passed; reduced-copy and live-library `rules:report` passed.
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** Applied with approval through `LibraryStore.saveGuide`, creating guide `9319d43d207b49d6b809b9dcfe79b038`; all other collections were unchanged. The migration recognizes only the exact first-rule wording variant in the reviewed guide, creates one active approved wall convention, marks the three prior learned wall rules superseded, preserves the material and footprint lines, and removes only the side-face seed line and ` wall faces,  ` from Output Check. The merge control accepts same-topic rules only. The read-only report on the live manifest found the new guide, one occurrence of the approved wall rule and no lost active rule text; its source hash was unchanged during reporting. Historical rewritten-prompt wall share is about 25%; the after share remains unmeasured because Step 2 both requires a `revised_prompt` measurement and says no image request may be made anywhere in the step. No provider or image calls.
- **Review (Claude, 2026-10-22):** The agent marked this Blocked because the Done-when asked for the wall share of the rewritten image prompt, which needs an image request, while the step forbids image requests. Resolved by amending Done-when: the free rule-text share is recorded here and the image-prompt share moves to Step 10, Part B. Independent check on a cloud copy of the code: `tsc --noEmit` clean; 104 of 104 pass in the 6 test files that touch this code (rules, wall-rule-migration, learning, studio, corrections, cathedral-30-baseline). Live library vs `library.json.bak`: only the 5 intended rules changed (83 to 80 active), all other collections identical, 0 rules lost. Wall-related active rule text 14.8% before, 11.7% after. Step 3 may start.

### Step 3 — Done (Codex, 2026-10-22)

- **Tests:** `npm test` (230 passed); `npm run test:ui` passed; focused learning and rules tests passed (32).
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** Added the explicit **Remember for all future scenes** action through IPC. It makes one text-only review, freezes `explicit_user_request: true` in `source_evidence`, and asks the reviewer not to classify a scope-only example as local. The normal analysis prompt is byte-identical, checked against its prior literal prompt. Analysis still learns by its existing path. Cards show the review outcome and reason; the scene view lists guide revisions linked from its annotations. Region 01 and Region 03 fixture cases pass. No live provider calls; the explicit remember review was text-only, and the UI smoke used the fake provider for its image and text flows. The `frozen:report` command profiles payload storage and requires `--source`/`--out`; it does not compare review prompt bytes, so the exact prompt assertion covers that criterion. The behavior remains user-selected through the card button.

### Step 4 — Done (Codex, 2026-10-22)

- **Tests:** `npm test` (233 passed); `npm run test:ui` passed; focused annotation-instruction tests passed (3).
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** The instruction-writing prompt is `annotationPrompt` in `src/main/prompts.ts`. It now preserves relative wording and permits a likely referent only as a suggested reading. Highlight cards show the original comment beside an editable instruction; Save stores `instruction_source: "user_edited"` without adding a clarification turn or making a provider request. Re-analysis preserves that instruction. `sameCorrection` already compared ready/applied instruction text; it now also accounts for user-edited instructions in other review statuses. New jobs use the edit, while saved jobs retain their frozen prompt and snapshot. Missing `instruction_source` on legacy annotations resolves to `generated`. The Region 02 fixture confirms the original comment appears in generation and both check prompts. Tests used local fixtures and the fake provider; zero paid or live calls. There is no new global setting: this remains user-selected by editing a highlight card.

### Step 5 — Implementation ready; first crop awaits user (Codex, 2026-10-22)

- **Tests:** `npm test`, `npm run test:ui`, `npm run test:walls`, and focused style-anchor tests passed. `npm run frozen:report` passed on an isolated copy and confirmed the source manifest stayed unchanged.
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** Added manual crop-to-anchor saving, global anchor management, topic-scoped selection, high-detail captions and frozen job provenance. Only images generated in this app qualify; up to three anchors can be active, one per topic. Wall tile jobs receive the matching wall anchor. No live or paid provider calls. The first anchor was deliberately not chosen or saved: the user selects a vertical run in Catacombs · 11 and supplies the requested note. Disable an anchor from the References tab to stop its use.
- **Review (Claude, 2026-10-22):** The first anchor no longer has to come from Catacombs · 11; its walls were judged not clean enough. The user will save an anchor from a better wall in any app-generated scene when one appears. Until then Step 5 stays *Waiting for user crop*, and Step 6 may start because it does not depend on the anchor.

### Step 5 extension — Learn from reference ready; first crop awaits user (Codex, 2026-10-23)

- **Tests:** `npm test -- --test-concurrency=1` passed (277 tests); `npm run test:ui`, `npm run test:walls`, TypeScript/build and diff-whitespace checks passed. The UI check saves a clean crop from a pasted reference before any discussion, verifies no provider call or guide/session changes, renames/disables/re-enables the anchor, and confirms its provenance after restart. Unit tests cover attached references, legacy sessions without a source hash, changed sources, invalid crops, active-topic limits, wall tile preparation and byte-identical frozen retries after removing both the anchor and original reference. `npm run frozen:report` profiled 443 payloads on an isolated copy and verified the live source manifest stayed unchanged.
- **Package:** Pass; final rebuild after this progress entry.
- **Notes:** At the user's request, Step 5 now also accepts references deliberately attached or pasted into Learn from reference. **Save as style anchor** opens manual region selection with a clean preview, topic, name and optional note. The same anchor manager is available below the reference and in scene References. Learning anchors store `source_learning_session_id`, the source hash and crop bounds; new jobs freeze that provenance and use the existing topic selection, captions, limits and retry behavior. Newly attached references retain their original hash; legacy sessions remain usable. Ordinary imported scene revisions remain ineligible. All calls used fixtures, fake providers and temporary libraries; no paid/live calls, no edits to the runtime library or guide, and no real anchor selected or saved for the user. The first user-selected wall anchor and live quality measurements remain pending.

### Step 6 — Done (Codex, 2026-10-22)

- **Tests:** `npm test` (239 passed); `npm run test:ui` passed; focused rule-repeat and report tests passed (14).
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** Added a read-only rule-repeat report and matching counts beside guide rules, grouped by cited rule and decision. The copied current-library report verified the source manifest stayed unchanged. Four wall-comment reviews were `covered`; two cited wall-specific rule texts, each from one scene and version, while two cited general axis/grid rules. Five wall comments had an explicit `unchanged` outcome. Six more wall comments had no recorded rule decision or proposal and appear under `No rule proposed`. The warning starts at three distinct scenes. No automatic guide or generation changes and no paid calls. The count and warning are informational; there is no setting to disable them.

### Step 7 — Done (Codex, 2026-10-22)

- **Tests:** `npm test` (241 passed); `npm run test:ui` passed; `npm run test:generation` passed; `npm run frozen:report` passed on an isolated copy and verified the source manifest stayed unchanged.
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** Notes now scope changed sliders by default. On the Cathedral 30 fixture, only `wall_height` and `wall_faces` join the three notes in the checklist; the other 16 controls are saved as deferred and omitted from both generation instructions and review. Deferred values and original baselines survive restart and appear in the next no-notes request; the result revision stores only the effective targets. The checkbox **Include all changed style sliders with these notes** opts back into the combined behavior. The job shows **Not applied this run** and warns when wall height decreases as side-face exposure increases. Frozen jobs remain unchanged. Tests and packaging used local fixtures, fake providers and an isolated library copy; zero paid calls and no edits to `data/library`.

### Step 8 — Done (Codex, 2026-10-23)

- **Tests:** `npm test` (254 passed); `npm run test:ui` passed; `npm run test:generation` passed. The existing v1 tests passed unchanged. Thirteen new behavior tests cover multi-note requests, standard and stable-prefix retries after restart, inherited locations, three kinds of corrupt crop, frozen-evidence changes, and policy propagation into automatic redraws. The Cathedral 30 fixture asserts five checklist entries and six actual provider images.
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** Added the unchecked **Use clean close-ups for corrections (experimental)** option beside the existing style-slider option. A fully valid three-note v2 run sends six images while retaining nine archived references. Each note has its own validated treatment and fallback; inherited locations remain approximate, invalid crop bytes are withheld, and changes after freezing stop a retry. Ordered reference identities, captions, hashes, bounds and per-note outcomes are saved under `clean-crop-bounds/v2` with payload version 2 and an integrity hash. Automatic follow-ups retain the selected v1/v2 policy and the existing strategy fallback. The stale UI-selector instruction and submitted-versus-archived reference count were corrected with the user's approval. Tests used temporary libraries, local fixtures and fake providers; zero live or paid calls and no edits to `data/library`. Leave the checkbox off to use the existing behavior. Step 9 was not started.

### Step 9 — Blocked (Codex, 2026-10-23)

- **Checks:** Inspected `GenerateInput`, `Studio.prepare()` and the refinement controls in `renderer/App.tsx`; no renderer correction-check policy selector exists. `conditional` is accepted through the generation API and exercised in tests, while the renderer only explains conditional results.
- **Package:** Pass; final rebuild after the progress-log update.
- **Notes:** Step 9 says to add `parallel` to the setting where `conditional` is chosen, but that setting is absent. The brief's shared rule says to stop on code contradictions rather than guess. No application code or tests changed; no provider calls were made. Resume after deciding whether to add a selector for all three policies (`dual`, `conditional`, `parallel`) or expose only the new `parallel` choice.
- **Review (Claude, 2026-10-23):** The block was an error in this brief, not in the code: the brief assumed a policy setting in the UI, but none exists. Resolved with the user's approval by amending Do 1 (add one unchecked "parallel" checkbox, no selector for the other policies) and the Done-when (checkbox off by default; `dual` and `conditional` jobs unchanged). The next agent resumes Step 9 from the amended text. The speedup claim still waits for the live measurement in Step 10.

### Step 9 — Done (Codex, 2026-10-23)

- **Tests:** `npm test` (259 passed); `npm run test:ui`, `npm run test:generation`, `npm run test:reviews`, and `npm exec -- tsc --noEmit` passed. The Cathedral 30 V2 fake-provider replay checked the five submitted corrections, sent six generation images, excluded deferred controls, then reopened and verified both frozen check inputs byte-identically. `npm run frozen:report` passed on an isolated output and confirmed the source library stayed unchanged.
- **Package:** Pass; final rebuild after this progress-log update.
- **Notes:** Added the unchecked **Run the two correction checks in parallel (experimental)** option. With it off, jobs retain the existing `dual` default and unchanged prompts; `conditional` remains unchanged and is not exposed in this UI. With it on, independent overview and detail checks run concurrently, retain a fixed assessment order, and serialize saved writes. An incomplete or failed pass remains visible; retry requests only the missing pass. Cancellation/restart and automatic redraw policy inheritance are covered. The UI notes the approximately 5K extra input tokens. The frozen storage report profiled 432 payloads and left the live source manifest unchanged. No live or paid provider calls.

### Step 10 — Part A done; Part B setup ready, waiting on human inputs (Codex, 2026-10-23)

- **Tests:** `npm test` (261 passed); `npm run test:ui` passed; the synthetic report checks passed. The read-only current-library report matched the required baseline: 28 wall notes across 18 scenes from Oct 16–22, with 16 `completed_no_change` outcomes. Review decisions: 4 `covered`, 5 `unchanged`, 3 `add`, 1 `local`, and 15 not recorded. Across scene-creation weeks, the report shows 15 notes / 18 scenes (0.83 per scene) and 13 / 20 (0.65); those historical rates do not establish an effect from Steps 2 and 5. The source-manifest hash was unchanged.
- **Package:** Pass; final rebuild after this progress-log update.
- **Part B estimate and approval:** About **$0.65** for 7 image-generation calls (6 wall benchmark images and 1 refinement image) plus 2 text checks, using the saved V2 usage as a proxy: one image generation plus two checks measured about $0.099, including about $0.091 per generation and $0.0076 for both checks. The estimate uses the current `gpt-6-luna` and `gpt-image-2.5-sunburst` standard rates ([GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [GPT Image 2.5 Sunburst](https://developers.openai.com/api/docs/models/gpt-image-2.5-sunburst), [image-generation cost guidance](https://developers.openai.com/api/docs/guides/image-generation)). It assumes V2-like token and reference-image usage, medium quality, 1536×1024 output, and no failed or retried calls; actual billing may vary with the chosen briefs and references. The user explicitly approved about $0.65 on 2026-10-23. No paid calls have been made.
- **Part B setup:** Extended the existing art benchmark with strict six-image/no-check wall comparison and one-image/two-parallel-check refinement modes. The first mode freezes the pre-Step-2 guide `537628a3733649fca54cd8feb9945437`, excludes the style anchor from that arm, uses the active post-Step-2 guide plus the active user-picked anchor in the other arm, records revised-prompt wall share, and collects all three human 1–5 ratings for each image. The refinement config freezes the V1 parent, the three Cathedral 30 note IDs and V2 slider state, Step 8 crops, and parallel checks. The bounded evaluation recorder now permits the two check calls to run concurrently and retains both receipts. Runs require output outside the production library and a saved active wall anchor. No benchmark run or provider call has started.
- **Still waiting on:** The user said they will provide custom prompts; the three fixed briefs have not arrived. Read-only inspection found zero active wall style anchors. No causal wall-quality or speed conclusion is drawn yet.
- **Checks:** Full `npm test` passed (268 tests); focused benchmark/provider tests passed (21); `npm run test:ui` passed. The package pass above followed this Step 10 progress entry.

### Step 11 — Done (Codex, 2026-10-23)

- **Tests:** `npm test -- --test-concurrency=1` passed (270 tests); `npm run test:ui` passed; `npm run build` passed. The default parallel `npm test` run had one timing-sensitive failure in the existing parallel-check elapsed-time assertion; that test passed in its focused 73-test file run and in the serialized full run.
- **Package:** Pass; final rebuild after this progress entry.
- **Notes:** The job view now opens disputed/unmet evidence on `review_required`, shows both observations for uncertain items, and filters disagreements and statuses to the frozen submitted checklist. Deferred sliders do not appear as disagreements or unresolved corrections. `stalled` opens the instruction editor; `limit` offers a named focused repair that submits only that correction; `check_failed` offers an explicit text-only recheck. Opening any stop starts no request, satisfied corrections remain outside focused repairs, and the automatic attempt limit remains three. No new setting was added; image repair and recheck remain explicit clicks. The Cathedral 30 fixture test confirms Region 02 is disputed, Region 03 is unmet, and deferred controls are excluded. Step 10 Part B remains waiting for the selected wall anchor and three custom briefs; this optional step was started at the user's explicit direction using the saved fixture. No live or paid calls.

### Step 12 — Blocked (Codex, 2026-10-23)

- **Tests:** Not run; the step's required tile-workflow behavior contradicts its existing fixed geometry, so implementation stopped as instructed.
- **Package:** Pass; final rebuild succeeded after this progress-log update.
- **Notes:** The user approved these two slider sentences: `wall_height` — “Set the combined projected height of the cap and both faces in cell units, consistently on every wall orientation.” `wall_faces` — “Within that combined height, control how clearly both symmetric side faces are exposed while keeping their proportions balanced.” A separate Step 12 requirement says `WALL_INSTRUCTIONS` must read the `two-face-wall/v1` convention, whose cap is about 3× one face. The standalone tile sheet currently fixes a 32 px wall width and an 8 px cap (`WALL_WIDTH` / `WALL_CAP_WIDTH` in `src/shared/walls.ts`), leaving two 12 px faces in the symmetric template. Applying the convention to this workflow conflicts with those fixed dimensions; changing the template and exported geometry is outside the step's listed files and acceptance criteria. No application code changed and no provider calls were made. Waiting for the user's choice on whether tile sheets keep their current proportions as an exception or adopt the 3:1 ratio.

### Step 12 — Done: selectable two-face modes (Codex, 2026-10-23)

- **Tests:** `npm test -- --test-concurrency=1` passed (275 tests); `npm run test:ui`, `npm run test:walls`, TypeScript/build and diff-whitespace checks passed. An additional unit run during portable compression tripped the existing 100 ms parallel-check timing assertion (154 ms); the final full run after compression passed all 275. The UI smoke caught overlapping sticky content; the wall-mode controls and target preview now scroll with the instruction panel, and the final smoke verifies all previews plus a selected Broad faces job reaching the frozen generation and check prompts.
- **Package:** Pass; final rebuild after this progress entry.
- **Notes:** The user resolved the earlier blocker by asking to compare variable proportions while retaining both faces. The brief now reflects that decision. Scene wall-target refinements offer Thin faces (cap about 3× one face), Equal planes (1:1), and Broad faces (one face about 1½× the cap), with matching local diagrams. `two-face-wall/v1` supplies the same mode, ratio and wall-only sprite-perspective exception to generation, check prompts and reference captions. Per-correction feature instructions also follow the selected mode. The approved height/exposure sentences compose within the selected mode; legacy cap-feature names assess a separate cap at the chosen proportion. Saved jobs freeze `wall_convention` and reference evidence; automatic follow-ups and explicit focused repairs retain it. Tests verify byte-identical legacy/new retries after restart and unchanged ordinary-scene, ordinary-check and tile-sheet prompt hashes. The fixed tile template remains the broad-face form and reads its established instruction from the shared convention. Select **Existing wall behavior** (the default for each selected version) to leave the experiment off; selecting a mode without a wall target has no effect. All checks used temporary libraries, local diagrams and fake providers: zero live/paid calls, no edits to the runtime library or guide. The first user-selected style anchor and live quality measurements remain pending; no preferred ratio was inferred or saved. Only Step 12 was completed.
