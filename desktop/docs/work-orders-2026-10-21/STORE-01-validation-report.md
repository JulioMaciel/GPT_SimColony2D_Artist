# STORE-01 — Copied-library storage and recovery proof

**Result:** Offline validation completed. The selected copy preserved the source data, migrated frozen payloads, and passed reopen, learning-history, retry, and export checks. Payload sidecar recovery through the ordinary `.bak` path failed after the profile's final no-op save; the explicit migration-preimage rollback succeeded on a disposable copy. This is evidence for the failure mode, not approval to migrate the production library.

## Scope and files

- Selected source, kept read-only: `C:\Users\User\Documents\GPT_SimColony2D_Artist\data\library`
- User-selected isolated destination: `C:\Users\User\Documents\SimColony-Library-Safety-2026-10-21`
- Migrated copy: `C:\Users\User\Documents\SimColony-Library-Safety-2026-10-21\migrated-library`
- Detailed machine-readable evidence and profile output: `C:\Users\User\Documents\SimColony-Library-Safety-2026-10-21\STORE-01-validation.json` and `frozen-payload-profile.json`
- No production code or source-library file was changed. Missing/corrupt payload injections were made only in disposable copies under the selected destination, then those probes were removed.

The source manifest was schema 4, 23,330,341 bytes. Its SHA-256 remained `3756d673918da59ada637754d6eb13c2ddf4e3f0a9cfb6017156cf62c5fe70fd`. The source tree remained at 1,596 files and 1,731,423,973 bytes during the validation. All 1,594 non-manifest source files copied to the migrated library matched by size and SHA-256. The inline preimage is schema 4 and semantically matches the source manifest; its different byte hash (`362a1d5d2a6308a88e5e7e3689fbd1006b230cc6d1d62399e7378342a89f8574`) reflects JSON key reserialization on the copy.

## Storage and compatibility results

- Externalized and independently verified every payload: **381 of 381**, totaling **8,918,860 bytes**. Recorded byte counts and SHA-256 values matched; JSON payloads parsed, and payload paths stayed inside the copy.
- Manifest size changed from **23,330,341** to **11,571,856 bytes**, a **50.4%** reduction.
- Total library size changed from **1,731,423,973** to **1,736,809,999 bytes**, a net increase of **5,386,026 bytes**. The manifest reduction is not a total-storage saving: external payload files and the retained preimage/backup contribute to the total. Existing prompt files are reused by the format.
- Reopening the migrated copy verified every payload. All **93** revision learning-history chains matched the inline preimage.
- A failed historical job was retried with an offline mock provider. Its request contained the exact saved prompt (SHA-256 `6f0b3bed6139c5acde6ad1e960faad155e73da97cc0eaeaca64f0791a12ac9ce`); the mock failure remained recorded as a failed retry. No paid provider calls were made.
- Revision `0932f1acca4dc1f7f66e689009a2546b` exported from the copied image file. The exported PNG hash matched the revision hash, the prompt sidecar matched, and the JSON metadata named the revision.

## Recovery outcomes

| Disposable-copy scenario | Observed outcome |
| --- | --- |
| Damaged `library.json`, payloads intact | `.bak` fallback reopened successfully as schema 5. The damaged manifest was preserved. This was identified as fallback, not primary reopen. |
| Missing frozen prompt sidecar | Automatic open and `.bak` fallback both failed. The `.bak` contained the same external references and needed the missing sidecar. The migration preimage remained intact. |
| Corrupt frozen prompt sidecar | Automatic open and `.bak` fallback both failed the same way because both manifests referenced that payload. The migration preimage remained intact. |
| Explicit rollback after a missing-sidecar injection | `restoreFrozenPayloadMigration()` restored the schema-4 inline preimage while the current manifest still matched the migration marker. Reopen recovered the exact prompt, and the post-migration manifest was preserved. |

After a later saved edit, the migration marker's current-manifest hash will no longer match; the existing rollback method then refuses automatic restoration. Keep the preimage and damaged manifest intact and use a separately reviewed recovery procedure. The failed `.bak` payload recovery is a bounded repair candidate; this proof does not modify that behavior.

## Repeated open/save measurements

Three sequential open and no-op-save repetitions per arm on disposable copies; milliseconds:

| Repetition | Legacy copy open | Legacy no-op save | Migrated copy open | Migrated no-op save |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 308.68 | 576.00 | 299.02 | 308.37 |
| 2 | 335.77 | 596.92 | 339.14 | 464.86 |
| 3 | 349.39 | 674.98 | 351.99 | 496.98 |
| Median | 335.77 | 596.92 | 339.14 | 464.86 |

Memory snapshots (RSS / heap / external, MiB; minimum–maximum across the three repetitions):

| Copy | After open | After no-op save |
| --- | --- | --- |
| Legacy | 304.9–627.0 / 178.5–436.7 / 26.7–26.8 | 483.7–738.5 / 253.3–545.0 / 49.0–49.0 |
| Migrated | 526.8–559.8 / 107.0–192.0 / 19.6–41.9 | 529.0–589.0 / 118.7–230.0 / 26.6–63.2 |

These are local process snapshots on sequential runs, not isolated allocation measurements or guarantees. File cache, runtime heap growth, and machine load affect them. The results do not establish a startup or memory improvement; the medians were similar for open time, and the no-op-save samples varied.

## Checks and rollout boundary

- `npm.cmd exec -- tsx --test tests/frozen-payloads.test.ts` — **passed, 5 tests** covering reopen, copy/retry/history/export, preimage rollback, interrupted writes, and missing/corrupt/escaping payload fallback.
- Actual selected-copy proof — **passed** for hashes, reopen, history, mocked retry, and export; **failed** for ordinary `.bak` recovery from a missing/corrupt sidecar after a subsequent no-op save.
- Paid calls: **0 text, 0 image**.
- The source library was not migrated. The conditional STORE-02 choice is not cleared by this report because sidecar-corruption recovery did not pass; repair and a new recovery proof are needed before that separate card can proceed.
