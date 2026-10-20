# Art benchmark

Three cases: one focused historical refinement and two fresh biomes, two repetitions of each guide. Within each pair only guide text differs. Alternating execution and blind-label order. No seed control. Same production composer/provider/medium image settings. Model assessments and actual human ratings are separate. No scores or Keep choices are written to the source library.

Completed 12/12 paid images and 6 blind pair comparisons.

Model pair preferences: {"original":5,"consolidated":1}. These are evaluator judgments, not user scores. Two repetitions per case expose variability but are too few to establish broad superiority.

Human ratings received: 12/12. Actual imported ratings are recorded separately in benchmark.json.

| Guide | Rated images | Mean human style score | Range |
|---|---:|---:|---|
| original | 6 | 5.83/10 | 4–7 |
| consolidated | 6 | 4.83/10 | 4–6 |

Paired human choices inferred only from the user's numeric ratings: {"consolidated":1,"original":4,"tie":1}. These descriptive means and pair counts summarize this small sample; they do not isolate which visual trait caused a rating.

Explicit human notes:

- marsh, repetition 1, consolidated, 4/10: is not aligned to the world grid

| Case | Repetition | Guide | Correction check | Human rating |
|---|---:|---|---|---|
| Catacombs wall correction | 1 | original | needs_changes | 4 |
| Catacombs wall correction | 1 | consolidated | needs_changes | 5 |
| Catacombs wall correction | 2 | consolidated | needs_changes | 5 |
| Catacombs wall correction | 2 | original | uncertain | 6 |
| Marsh crossing | 1 | consolidated | No highlighted corrections | 4 |
| Marsh crossing | 1 | original | No highlighted corrections | 6 |
| Marsh crossing | 2 | original | No highlighted corrections | 6 |
| Marsh crossing | 2 | consolidated | No highlighted corrections | 6 |
| Tundra storehouse | 1 | original | No highlighted corrections | 7 |
| Tundra storehouse | 1 | consolidated | No highlighted corrections | 4 |
| Tundra storehouse | 2 | consolidated | No highlighted corrections | 5 |
| Tundra storehouse | 2 | original | No highlighted corrections | 6 |

Healthy expansion controls: a historically confirmed missing water preference created 1 version; repeat save created 0 with 0 extra requests; the same preference from another source created 0. Learning from actual historical feedback (7/10) returned completed_no_change. No new candidate received a fabricated rating.

Usage returned by the API: 205138 input and 29177 output tokens across 31 recorded calls (19 text calls). Image usage is retained as returned; dollar cost is unavailable.

The original library is checked for changes after the run. Unchanged since preparation: true. All experiment images, frozen prompts, references, correction crops and raw review responses are retained in this folder. No generated candidate is treated as a kept image. Human benchmark ratings remain separate from production learning until explicitly incorporated.
