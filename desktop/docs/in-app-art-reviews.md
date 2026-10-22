# Art reviews in the desktop app

## Use the workspace

1. In a scene, select a version with a parent and choose **Review comparison**. The dialog starts with that pair and its saved correction comments, or the scene brief when no correction comments exist. Check the original request before creating the comparison.
2. Alternatively, open **Reviews** in the sidebar and choose **Review versions** to select two versions of the same scene. Scenes and creatures are supported.
3. Inspect the original request and criteria. Use **Compare**, **Wipe**, zoom and small-size preview in the existing viewer. Source and detail evidence can be enlarged there too.
4. Choose a verdict and optionally explain it. **Save answer** retains the comparison; **Save & next** opens the next unanswered case. **Unsure** is a saved answer and remains visibly identified.
5. Resume through the queue and unanswered filter. Draft notes are retained on this computer when navigating or closing the app. **Export reviews & answers** saves the evidence and complete answer history to a JSON file outside the library.

Creating, reviewing, importing, saving and exporting reviews make no provider requests. Review answers are separate from keeping/scoring a scene and learning guide preferences.

## Answer meanings

| Stored verdict | Image comparison | Interpretation comparison |
| --- | --- | --- |
| `a` | A is better | Only A preserves my request |
| `b` | B is better | Only B preserves my request |
| `tie` | Both work equally well | Both preserve my request |
| `neither` | Neither works | Neither preserves my request |
| `unsure` | Unsure | Unsure |

Interpretation judgments cover the whole original request: target, locality, qualifiers and matching instances. Image preference alone does not certify every acceptance condition. Missing and unsure answers supply no approval. Eligibility/fallback selections and rollout gates still require their own explicit evidence; the app does not release work-order holds automatically.

## Prepare a review import

**Import review set** accepts one self-contained JSON file with schema `stronghold-art-review/v1`. Preparation agents should use actual authorized evaluation artifacts and preserve original case IDs, complete request wording, source-run information, condition mapping and image identities. Do not substitute example art for missing comparisons or invent human ratings. Use neutral A/B labels where a blind review is required.

All PNGs are embedded in `assets`. The importer does not read image paths, HTML pages, URLs or external-file references. Example structure for a preparation agent; replace every PNG placeholder with actual base64 PNG bytes:

```json
{
  "schema": "stronghold-art-review/v1",
  "title": "Prepared art comparisons",
  "provenance": { "run_id": "actual-source-run-id" },
  "assets": {
    "parent": { "png_base64": "<actual base64 PNG>", "sha256": "<actual PNG SHA-256>" },
    "output-a": { "png_base64": "<actual base64 PNG>" },
    "output-b": { "png_base64": "<actual base64 PNG>" },
    "detail": { "png_base64": "<actual base64 PNG>" }
  },
  "cases": [
    {
      "id": "actual-image-pair-id",
      "title": "Wall construction",
      "kind": "images",
      "request": "<complete original request>",
      "source_image": "parent",
      "a": { "label": "A", "image": "output-a" },
      "b": { "label": "B", "image": "output-b" },
      "details": [{ "label": "Target detail", "image": "detail" }],
      "criteria": ["<actual review criterion>"]
    },
    {
      "id": "actual-interpretation-pair-id",
      "title": "Original feedback meaning",
      "kind": "interpretations",
      "request": "<complete feedback, including qualifiers>",
      "source_image": "parent",
      "a": { "label": "A", "text": "<complete first interpretation>" },
      "b": { "label": "B", "text": "<complete second interpretation>" },
      "details": [{ "label": "Feedback locator", "image": "detail" }],
      "criteria": ["Preserve target, locality, qualifiers and all matching instances."]
    }
  ]
}
```

Image cases require both option images. Interpretation cases require a source image and both texts. Either kind may have additional option text/images, up to eight labeled detail images and up to eight criteria. Optional `revision_id` and `scene_id` asset fields preserve version identities; they never cause another file to be read. Distinct versions remain distinct even if their PNG pixels match.

`provenance` accepts up to 20 string entries, with 100-character keys and 2,000-character values. Include source configuration/candidate identities and class information when needed by the evaluation. Limits: 200 cases, 400 assets, 120 MB JSON, 80 MB decoded PNG bytes total, 12 MB per PNG, at most 8,192 px per side and 32 million pixels per image. Requests allow 12,000 characters, interpretation texts 40,000 per option, and answer notes 8,000. Split larger sets without dropping context.

An identical import opens its existing local set and preserves its local answers. A changed request, option, image identity or criterion creates distinct evidence. Imported `results` do not create human judgments in a fresh library; only explicit saves inside the app do that. Preserve or transfer the library itself to continue its local answer history.

## Persistence and evidence

Per-library records live at `art-reviews/<set-id>/review.json` with frozen PNG copies in `assets/<sha256>.png`. The app validates the whole import before publishing its staging directory. Review actions do not change `library.json`, its schema, existing art, scores, jobs or guide versions. Draft notes and the last selected comparison are also kept in the app's local browser storage.

Case hashes include requests, kind, option labels/text, image hashes/dimensions, version identities, details and criteria. Absolute paths are excluded so a library can move. Saving checks that identity, the previous answer ID, the on-disk record and all evidence hashes. A stale window or changed image cannot silently receive a judgment. Answer revisions append history instead of erasing it.

Export includes the original cases and PNGs plus `results` with set/case hashes, case kinds, explicit verdict meanings, notes, timestamps and answer history labeled `human_desktop`. Consumers must match the expected source run/case identities and apply the relevant acceptance rules. An answered queue is not automatically a passed experiment.

A damaged set is reported with its files preserved while other sets remain available. This feature does not repair the separate frozen-payload recovery failure. Normal backups must include the whole library, including `art-reviews`.

## Validation

Run `npm.cmd run test:reviews` from `desktop/`. It builds the app, runs seven storage/import tests, and exercises the desktop on an isolated temporary library. It covers version comparisons, the existing viewer's default mode, interpretation imports, source/detail images, explicit/unsure answers, export, reopening, draft resume and an unchanged main library manifest. No provider calls occur; test judgments never enter the production library.

Screenshots and the interaction-check result are in `desktop/test-results/reviews/`. The final desktop/Windows portable package is still required after workspace edits.
