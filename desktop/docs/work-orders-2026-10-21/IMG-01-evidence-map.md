# IMG-01 — Saved locator and crop evidence map

## Scope and sources

Offline audit only. No provider calls were made. The retained image jobs are under:

`C:\Users\User\Documents\Stronghold Art Evaluations\2026-10-21\token-feedback-full-143221\`

The wall records are in `art-learning/benchmark.json`; their frozen request bundles and ordered reference PNGs are in `art-learning/library/jobs/<job-id>/`. The rock records are in `prompt-structure/benchmark.json` and `prompt-structure/library/jobs/<job-id>/`. The reports in each pilot folder provide the correction-check outcomes. Hashes below are from the manifests and were checked against the corresponding job reference PNGs.

## Wall correction — Catacombs · 11

The three returned wall candidates share parent revision `b58cf14374b94094b123a7b443f10493`, parent SHA-256 `3fad84b8985e6df05f1ceffb492a0eb877053c265f9b8b73697bcb812c7e3a9c`, correction `876b0343655a4854958030ab1857d61c`, and the same four-reference order.

| Candidate | Condition / repetition | Job bundle | Result | Correction check |
| --- | --- | --- | --- | --- |
| `dde46b06700f82` | consolidated / 1 | `art-learning/library/jobs/829631febc774c3d8b40cbcf6f83645e/` | `dde46b06700f82.png` | `needs_changes` |
| `6617d04e0d785a` | consolidated / 2 | `art-learning/library/jobs/5810039257914b7ebd9a68a2c5e85fcc/` | `6617d04e0d785a.png` | `needs_changes` |
| `5adcd49d0592ea` | original / 2 | `art-learning/library/jobs/9e85b4f1aaf2474785739c691746b5a6/` | `5adcd49d0592ea.png` | `needs_changes` |

One planned original-guide repetition-1 send (`990d205a3e32ce`, job `f0b16af6bbce4b9f9d3eafe8b9463fd9`) is `interrupted_unresolved`; it has no returned image or revision. It is not one of the three visual candidates and was not retried.

Each returned request records these references, in order:

1. **Parent image:** `Catacombs · 11`, SHA-256 `3fad84b8…c7e3a9c`.
2. **Master style:** `seed-source-726933baaedbc6b141ec6d6c21b0d55d`, SHA-256 `cbfeea97…4f73790`.
3. **Target region guide:** correction `876b0343…`, SHA-256 `cdb6c2d3…c0d857`; title says it is a parent locator for correction only, not the starting canvas.
4. **Clean correction close-up:** SHA-256 `737608a0…de9325`, derived from the same parent revision/hash. Crop rectangle is `{x:0, y:538, width:97, height:130}` in the 1536×1024 parent.

The annotation’s normalized bounds are `x=0.0107456..0.0470791`, `y=0.5490872..0.6286672`. The original comment asks to draw the left side like the existing right side. Its saved interpretation targets the highlighted left vertical wall segment and says to preserve the adjacent floor and other details. Thus the full scene remained available for context and matching review, while the explicit correction itself was local to that segment; the evidence does not establish a request to change every wall in the scene.

No positive wall-construction reference is present in these four-reference requests. The saved requests contain the full parent, master style, locator and crop only.

### Amber outline observation

In the original-guide repetition-2 candidate (`5adcd49d0592ea.png`), a thin amber outline appears along the left edge of the target wall; it is absent from the clean parent and the corresponding consolidated repetition-2 candidate (`6617d04e0d785a.png`). The parent locator is an amber filled polygon over the highlighted wall. The output outline resembles that marker in color and location but is not the same shape. This is a **suspected locator/reference leak**, not demonstrated causation: the original and consolidated prompts also differ in guide text, and no controlled marker-only comparison exists.

## Rock correction — Graveyard Vale · 10

All four returned candidates use parent revision `85bb57b3aba04ff9b3194f9526c50f43`, parent SHA-256 `e6c84c07a1569cd880ed0e99804e4bf5941868f947c2fb629b778902dd13862a`, and correction `3cfc06415310478588f834621cb5c347`. All four correction checks report `needs_changes`; the pilot has no human visual ratings.

| Candidate | Condition / repetition | Composer commit | Result |
| --- | --- | --- | --- |
| `b03df75ad92faf` | legacy / 1 | `eed292729ef9e104f2f48637d1a87fa29b3ac737` | `prompt-structure/b03df75ad92faf.png` |
| `a15b375522411e` | structured / 1 | `4a869a1d7115d38c30f3dc651abaff2b1803b87c` | `prompt-structure/a15b375522411e.png` |
| `01ea4850c7f992` | structured / 2 | `4a869a1d7115d38c30f3dc651abaff2b1803b87c` | `prompt-structure/01ea4850c7f992.png` |
| `5123261c2b7723` | legacy / 2 | `eed292729ef9e104f2f48637d1a87fa29b3ac737` | `prompt-structure/5123261c2b7723.png` |

Their identical reference order is:

1. **Parent image:** `Graveyard Vale · 10`, SHA-256 `e6c84c07…dd13862a`.
2. **Master style:** same master as the wall requests, SHA-256 `cbfeea97…4f73790`.
3. **Target region guide:** correction `3cfc0641…`, SHA-256 `a1f5a3e4…e71dda26`; parent locator, not the starting canvas.
4. **Clean correction close-up:** SHA-256 `57cfe768…ea7bc6a3`, source is the same parent revision/hash. Crop rectangle is `{x:1014, y:842, width:272, height:182}` in the 1536×1024 parent.

The annotation bounds are normalized `x=0.6872128..0.8101205`, `y=0.8628534..1`. The comment says the prior attempt blurred the rock surface instead of reducing its texture. The saved interpretation explicitly applies across the image to the highlighted lower-right boulder and comparable rocks along borders and waterways, while preserving crisp silhouettes, facets and material edges. It leaves masonry, terrain and vegetation unchanged. The full scene is still the parent reference; the close-up is detail evidence, not the scope boundary.

The legacy and structured prompt texts differ, but the four requests retain the same parent, locator, crop and master reference hashes in the same order. No positive rock-construction reference is present. The historical composer commit is recorded for all four rock jobs; it is absent (`null`) for the wall benchmark entries, so the wall request bundles prove the sent roles and text, but do not identify an exact source commit.

## Separate closed-door redraw example

The parent-controls records retain `parent-10-parent.png` and the first repetition’s unchanged and adjusted children: `8f07b503c8cff1.png` and `a840657e491bd2.png`. Comparing the actual parent and outputs, the unchanged child adds a closed wooden door across the open entrance; the adjusted sibling retains the opening. This is a redraw-regression example, not evidence about a shading control or the wall/rock crop treatment. The benchmark has no human ratings.

## Request-builder trace

- The saved `request.json` files preserve the actual parent ID, reference roles/titles, annotation snapshots, crop rectangle and crop source hash. The recorded first reference hashes match the actual first reference PNGs in each job bundle.
- In the current [job builder](../../src/main/studio.ts), the parent is inserted before the other references, the locator and parent-derived crop are appended after it, and `generateJob()` maps the ordered references into the outgoing image content. The [image helper](../../src/main/studio.ts) emits each role caption immediately before that image. The saved prompts also say the full Parent supplies composition and that the target guide is correction-only.
- [Prompt construction](../../src/main/prompts.ts) stores normalized annotation bounds and asks the model to inspect the full parent for matching instances unless the user explicitly narrows the edit. For these saved requests, the wall interpretation is one highlighted segment; the rock interpretation explicitly covers comparable rocks throughout the image.
- The seven requests do not show an old-version locator: both annotations are from the same revision as the designated parent, and both close-up source hashes equal that parent’s hash. They retain the full parent alongside the local locator/crop. The output records do not prove that every matching wall/rock instance was corrected; all seven checks remained `needs_changes`.
- The pilot manifests leave reference `detail` unset. The legacy rock composer snapshots call `inputImage` without an explicit detail value; the wall pilot has no recorded composer commit. Treat exact historical detail values as unavailable rather than inferring them from today’s implementation.

## IMG-02 recommendation and reproducible fixtures

Add the opt-in frozen treatment at the request assembly in `generateJob()` immediately before `this.images(job.references...)` in [studio.ts](../../src/main/studio.ts). When the clean crop’s parent revision/hash, crop rectangle and crop bytes validate, send the **full Parent first**, then the other required full-scene references, followed by a text caption containing that correction’s normalized bounds and the clean crop. Omit the tinted locator image only on this validated path. If any provenance or bounds check fails, retain the current locator fallback. Include the treatment mode, bounds and crop/source hashes in the frozen payload identity so retries preserve the same inputs. Keep wall-construction constraints/references when the current request requires them. This leaves the full scene available for matching-instance checks while the crop localizes detail.

Use these retained fixtures in focused request-building coverage:

1. **Wall parent/crop:** `art-learning/library/jobs/829631febc774c3d8b40cbcf6f83645e/` (same fixture identity in jobs `5810039257914b7ebd9a68a2c5e85fcc` and `9e85b4f1aaf2474785739c691746b5a6`). Assert parent revision/hash remains first; validate locator bounds `0.0107456, 0.5490872, 0.0363335, 0.0795800`; crop `{0,538,97,130}` is sourced from that parent; a valid treatment keeps full-scene matching wording and wall constraints.
2. **Rock matching-instance scope:** `prompt-structure/library/jobs/a8a54ed957144dfe95e991ba807fbd21/` (same fixture identity in jobs `92984731ed4d40feb4df01dc4121b558`, `809767c63783485197ba9386b6e4007d` and `9accf5b8366c42eea0ea9fc47be4c50a`). Assert parent revision/hash remains first; bounds `0.6872128, 0.8628534, 0.1229077, 0.1371466`; crop `{1014,842,272,182}` matches the parent hash; the instruction still targets comparable rocks across the image.
3. For each fixture, add invalid/missing-crop and stale-source variants. They must fall back to the locator without removing the full parent. Keep the door pair above as an unrelated-redraw sentinel, not as a correction-scope target.

The treatment stays opt-in. This audit supplies evidence and an insertion point; it does not implement the treatment or approve rollout.
