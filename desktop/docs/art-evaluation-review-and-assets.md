# Evaluation review and combined asset previews

## Unified human review

The saved-evaluation review builder combines completed image comparisons, highlight-interpretation pairs and checker disagreements into one local review page. It copies and hashes the PNG evidence into a new output folder, keeps ratings in browser storage between visits, supports left/right keyboard navigation, and exports only after every item is rated and the reviewer confirms the judgments are their own. Candidate conditions stay hidden while rating and are included in the confirmed export for later analysis. The builder reads evaluation JSON and copied evidence only; it does not call a model or modify the source library.

Run it from `desktop/` with a new output folder outside the evaluation source folders:

```powershell
node tools/prepare-unified-review.mjs --out "<new-empty-folder>" "C:\Users\User\Documents\Stronghold Art Evaluations\2026-10-20"
```

It discovers `benchmark.json` and `review.json` files under the provided folders. It refuses to overwrite an existing output folder or place review output inside its sources. Keep the exported human ratings separate from model assessments and production learning until they are explicitly reviewed.

## Combined layout preview

The studio's Combined layout preview uses saved terrain, path and wall images. Select the asset and version for each layer, then click cells to place or remove connected paths and walls in a 16 × 16 map. The sample layout includes a crossroad and a walled courtyard with gates. The preview reads saved PNGs and does not alter them or apply art-quality judgments.

## Selected score learning

Learn from selected scores allows a user to choose up to eight kept scene versions with saved style scores. Reviews run one at a time, report recorded response usage and use the existing evidence signature to skip a review when the branch and guide have not changed. The batch does not retry failed attempts. Each selected item can make paid text requests and may add supported preferences to the shared art guide through the existing rule checks.
