# Art prompt and feedback workflow review

Reviewed 18 October 2026 against the active desktop library and application source.

## Assessment

The foundation is strong: a specific master drawing language, fixed camera, one shared construction grid, immutable image versions, frozen requests, branch-aware highlights and reversible guide history. Feedback is being retained. The weak point is converting that growing history into a concise, consistent set of instructions and proving that requested changes actually appeared.

The active library contained 18 scenes, 39 image versions, 57 guide revisions, 58 highlights, 12 Keep/Discard records, 11 reference discussions and 3 practice sessions. I inspected the current guide and saved feedback, traced every update path in the code, and visually compared the original and latest Graveyard Vale and Catacombs images with the master character sheet. This is a qualitative sample, not a measured success rate across all images.

## What was reducing effectiveness

1. **Conflicting instructions.** The live guide requested dense scattered terrain debris in an older reference block while newer feedback requested quiet surfaces and compact rubble. Earlier wording allowed local lighting while later feedback prohibited glow and cast illumination. A control explicitly requested more visible square ground patterns even after the user prohibited visible world tiles on natural terrain. Storage-prop wording about a three-quarter view also left room for diagonal geometry despite the cardinal camera rule.
2. **Accumulation and repetition.** The current guide had reached 14,958 characters. Similar contour, material and texture advice appeared in the seed, multiple reference blocks, highlight learnings and the score-inferred section. Old application instructions still described a subscription handoff and optional extra pass. Those instructions did not belong in the current image brief.
3. **Incomplete scene-learning evidence.** Scene review received final revision status and the final score, but omitted earlier scene scores and decision history. It received the generic job note but omitted frozen highlighted requests, their clarifications, and correction-check outcomes. Comments made directly on a result were also absent. A model could therefore reinforce a defect the user had already complained about.
4. **Overinterpreting acceptance.** A kept image may be the best available attempt and still score 4/10. Neither Keep nor a higher overall score identifies which of several simultaneous changes the user approved. Unrated branches do not represent dislikes.
5. **Irreversible interpretations within an otherwise reversible history.** Highlight analysis appended a rule to one shared block. Reinterpreting that same highlight could leave its older rule behind. An image-wide edit scope could also be mistaken for a preference governing all future scenes.
6. **Weak auditability of automatic learning.** Score reviews did not require image-specific support for new preferences, and their complete inputs and returned reasoning were not retained as individual attempts. Failed output validation could hide the request's usage from the usage screen.

## Effectiveness by workflow

| Workflow | Useful behavior | Evidence and practical limit |
| --- | --- | --- |
| Region feedback → refinement | Original user wording and clarifications survive; highlights follow the selected ancestor branch; targeted geometry can be redrawn. | In the Graveyard pair, rock microtexture is reduced and the river is more orthogonal. In the Catacombs pair, chest geometry and lateral wall treatment remain largely unchanged, despite general surface cleanup. More detailed prose alone did not ensure compliance. |
| Visual correction check | Separately inspects the parent and result, records each correction, preserves failed PNGs and carries unmet edits into the next request. | This is the right mechanism for detecting missed edits. The reviewed historical requests had no saved correction-check outcomes, so there is no defensible automated pass-rate claim. The implementation is covered by simulated workflow tests. |
| Keep + style score → guide | Compares all scene branches and preserves explicit user selection. | Earlier scores and original corrections were missing from that comparison. The retained numeric scores do not show a controlled improvement experiment across scenes. |
| Fixed-setting practice → guide | Separates style iteration from new scene selection and retains ordered scores and notes. | The completed practice scored 5, 6, 6, 5, 6. Its final note said the best attempt was still insufficient. This supports partial progress, not a learned target style. Two other sessions had no ratings. |
| Reference discussion → confirmed guide | Preferences remain drafts until explicitly saved; discussion and visual references are retained. | This is the strongest consent boundary. Independent blocks can still overlap or conflict over time, and a model must distinguish reference features from user-approved preferences. |
| Manual guide editing and restore | Every saved revision and earlier image prompt remains available. | Provides recovery, but does not itself detect contradictions. The new consolidation is another version and can be restored through the existing history. |

## Improvements implemented

- Replaced the seed guide and saved a consolidated version in the active library. The guide is now 6,282 characters, **58% shorter**. It reconciles old texture, lighting, terrain and prop-angle wording with the latest explicit feedback, preserves conditional material preferences, and removes obsolete application procedure.
- Made texture simplification concrete: remove marks and simplify interior color shapes while retaining crisp contours and facets. Distinguished an invisible placement grid from legitimate constructed paving seams. Kept both lateral wall faces and camera-aligned props explicit.
- Restricted the tile-pattern control to constructed paving. Clarified per-property parent/target comparisons and the precedence of explicit user corrections over inferred preferences and numerical emphasis.
- Supplied score learning with every scene branch, historical decision and score, actual parent relationships, requested target changes, frozen corrections, result comments and saved correction reviews. Added the master style reference to that visual review.
- Required concrete image evidence for every new or changed inferred preference. Reject invented image IDs, unsupported new bullets, repeated bullets and oversized replacements. Limit the inferred section to 12 bullets and 2,400 characters. Existing inferred preferences can be retained without pretending the current scene re-proves them.
- Made the learning prompt distinguish dissatisfaction from approval, intent from execution, and branch order from parentage. It must preserve explicit qualifiers and avoid converting a local object removal into a global ban.
- Gave new highlighted preferences their own source-specific sections. Re-review replaces or removes that highlight's earlier interpretation; exact existing rules do not create another guide version. The interface shows which reusable preference was saved.
- Retained each score-learning attempt's frozen prompt, history, base guide, response, evidence, summary, usage and outcome. Failed validation keeps the guide unchanged and remains retryable. Usage includes individual attempts. Guide history displays saved summaries and observations.
- Preserved the reference-learning review step and strengthened its instructions about conditional scope, duplicates and conflicts.

All previous guide revisions, images, frozen prompts, feedback, discussions and drafts remain unchanged. The maintenance operation verifies that only one guide record is appended. [Before/after evidence](art-review-2026-10-18/result.json) records guide IDs, hashes, counts and the reduction. The maintenance script requires an existing library and the exact reviewed guide ID; it is never run automatically on startup.

## Validation and remaining limits

The production build, 29 automated tests and real Electron UI workflow checks passed. Tests cover historical score transmission, branching, frozen and newly observed feedback, invalid evidence, failed-learning retries and usage, highlight rule replacement/removal, guide merging, signed control weights and terrain-pattern constraints. The history builder was also run read-only against all 18 real scenes; this exposed and fixed compatibility with older frozen highlights that predate conversation fields. Existing correction-check, image preservation and reference-consent tests continue to pass.

No paid image generation or live model learning was performed for this review. The tests establish that the right evidence reaches the workflows and that invalid responses cannot silently change the guide. They do not prove that model-written observations are true or that the revised prompts improve future artwork. Exact placement also remains a visual instruction, not a grid validated by the game engine.

The next useful evaluation is to score the next few real refinements against their frozen correction checklists: satisfied, unmet and uncertain counts per request; repeated defects; user style score; and guide changes supported by explicit feedback. Compare the same parent and requested edits when assessing prompt improvements. A small paired comparison is more informative than more accumulated rules or comparisons between unrelated biomes.

## Paid follow-up

With explicit authorization, four paid edits and live learning controls were subsequently run. The [paid comparison report](../output/paid-art-comparison-2026-10-18/report.md) records the mixed image results, reviewer disagreement, scope findings and additional fixes for whitespace-only revisions, repeated paraphrases and semantically duplicate preferences. The updated build passes 31 tests. The active guide was not expanded from automated judgments.

## Implemented follow-up: focused edits, consistent learning and repeated evaluation

All four proposed workflow improvements are implemented. Refinements can focus on one included highlight; other highlights remain available on that branch. Generation receives clean native-pixel close-ups alongside the full parent and the locator. Geometry remains a visible instruction, so focused requests are not a guarantee that an edit will succeed.

Correction verification now makes two independent text assessments: whole-image context and matching clean parent/result crops at their original resolution. Crops use the identical rectangle only when the locator belongs to the current parent and image dimensions match. Inherited locators do not justify copying old coordinates onto a changed canvas. The two assessments are retained separately, including raw responses and usage. Any disagreement becomes uncertain; agreement on an unmet correction remains unmet. Each paid assessment is saved as it completes, so recovery does not regenerate the PNG or silently repeat a saved check.

Highlights, score learning and reference saves share one semantic consistency check. It holds local, uncertain or conflicting proposals, skips covered rules, and permits replacements only when supported by an exact human replacement quote and exact old rule. Inference cannot replace explicit preferences; locked instructions are protected. A changed rule retains its source, applicability, confidence and replacement history in the guide catalog. The guide editor exposes this information. Repeated reference saves with identical proposals, human messages and guide text make no extra request. Interrupted learning remains recoverable and every workflow's check usage appears in the usage view.

The [repeatable benchmark](art-benchmark.md) now includes fresh Marsh and Tundra scenes plus a focused historical Catacombs wall correction, with two repetitions under each guide: 12 paid images. It preserves frozen inputs, raw results, a blind gallery, actual human rating export/import, and an isolated source snapshot. The [new report](../output/art-benchmark-2026-10-18/report.md) contains the current measurements. No experimental output was given a fabricated score or Keep decision, and the active library was unchanged.

Results limit the earlier qualitative optimism: the independent full-image evaluator preferred the original guide in five of six pairs, often for clearer geometry or less clutter. Both guides still produced surfaces busier than the master reference. Production checks found three wall edits unmet and one uncertain; full-image blind judgments of that small wall detail were more optimistic than the matching-crop checks. This disagreement reinforces the need to inspect actual details and retain uncertainty. A smaller guide is easier to maintain, but this small test does not establish better artwork. User ratings are pending; model choices have not been used to rewrite the live guide.

Live expansion controls used an actually saved reference preference and an actual historical 7/10 choice. Withholding one confirmed water preference in the isolated guide allowed one supported version to be added. Repeating Save added zero versions and made zero extra requests. The same proposal from a different source added zero versions. Historical score learning returned `completed_no_change` because the guide already covered the supported observations.

The current build passes 39 automated tests, the desktop UI workflow checks and the 12-image gallery checks. These establish workflow behavior and honest evidence handling. They do not establish human style satisfaction or guaranteed geometric compliance.

## Human ratings received

The user subsequently completed and exported all 12 blind style ratings. The import validates the benchmark identity, exact image hashes, unique entries, score bounds and human confirmation, and archives the original export. The original guide averaged **5.83/10** across six images; the consolidated guide averaged **4.83/10**. Matched numeric ratings favored the original in four pairs, the consolidated guide in one, with one tie. The highest rating was 7/10 for the original-guide Tundra image in repetition one. These are descriptive results from a small sample, and scores alone do not identify which rendering traits caused the difference.

The sole written note was “is not aligned to the world grid” on the consolidated-guide Marsh image in repetition one, rated 4/10. Grid alignment is already a locked instruction, so this is evidence of an execution failure, not a reason to append another paraphrase to the guide. The ratings do not support claiming that shortening the guide improved art quality. They remain benchmark evidence and have not been converted into production Keep decisions or automatic guide changes. No additional paid calls were needed to import or summarize these ratings.

## Highlight corrections and disputed checks

Inspection of the latest saved Cinderbound Infernal Forge refinement (`ebbdbf53f33e405dbe079e854553e894`) confirmed that all three comments reached the image generator's actual revised prompt, including the roughly 75-degree overhead camera, removal of upper levels and reduced wall height. The clean images show changed winch/hoist geometry and shorter central walls, with much of the original viewing angle retained. The overview check marked all three requests unmet; the detail check marked all three satisfied. Reconciliation correctly kept uncertainty, but discarded the overview's repair instructions. Prompt composition then forwarded repair evidence only for agreed unmet items, losing useful disputed observations in the next refinement.

Unresolved checks now retain repair suggestions and both observations without converting disagreement into success or failure. Older saved reviews recover suggestions directly from their retained assessments when displayed or used for refinement; no library rewrite or paid recheck is needed. Changed and excluded comments still filter out obsolete repair hints. The UI shows the original request, separate whole-image and detail observations, and explicitly unconfirmed repair suggestions.

Both checking prompts now require every requested outcome and the full intended scope. They distinguish progress from completion, cannot certify a global camera correction from a local beam adjustment, and must acknowledge an unmeasurable target angle. Identical crop hashes are disclosed so a checker cannot legitimately describe changed pixels in an unchanged crop. The final generation checklist repeats the original requests and latest note, and permits redrawing camera-dependent geometry while retaining the scene's content.

The build, 42 automated tests and isolated Electron UI checks pass, including a disagreement followed by another refinement and a check-only retry. No paid generation was performed for this fix. Workflow tests establish that evidence is carried correctly; improved geometric compliance still requires evaluation on future actual outputs.
