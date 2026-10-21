import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateHighlightConfiguration, validateHighlightRatings, renderHighlightBenchmark } from "../tools/highlight-benchmark";

test("highlight pilots reject mixed treatments and require an exact bounded text budget", () => {
  const config = JSON.parse(fs.readFileSync("tools/highlight-benchmark.config.json", "utf8"));
  validateHighlightConfiguration(config);
  const mixed = structuredClone(config);
  mixed.conditions[1].policy.guide = "targeted";
  assert.throws(() => validateHighlightConfiguration(mixed), /exactly one policy axis/);
  assert.throws(() => validateHighlightConfiguration({ ...config, limits: { images: 0, text: 25 } }));
  const context = JSON.parse(fs.readFileSync("tools/highlight-guide-context.config.json", "utf8"));
  validateHighlightConfiguration(context);
  assert.ok(context.conditions.every((condition: any) => condition.policy.overview === "high"));
  assert.deepEqual(context.conditions.map((condition: any) => condition.policy.guide), ["full", "targeted"]);
});
test("highlight galleries keep human judgments blank and validate their source and input hashes", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-highlight-gallery-"));
  const run: any = { id: "pilot", config: { cases: [{ id: "test", title: "Test" }], repetitions: 1, limits: { images: 0, text: 2 }, acceptance: "Pending human judgments" },
    jobs: [{ id: "one", case_id: "test", repetition: 1, condition: "a", input_sha256: "hash", state: "completed", response_text: "<script>untrusted</script>" }], human_ratings: [], accounting: {} };
  try {
    renderHighlightBenchmark(folder, run);
    const html = fs.readFileSync(path.join(folder, "gallery.html"), "utf8");
    assert.match(html, /<option value="">Unrated/);
    assert.match(html, /&lt;script&gt;untrusted/);
    assert.match(fs.readFileSync(path.join(folder, "report.md"), "utf8"), /Pending human review/);
    const exported = { run_id: "pilot", source: "human_gallery", human_confirmed: true, ratings: [{ id: "one", input_sha256: "hash", verdict: "uncertain", note: "Cannot establish matching coverage" }] };
    assert.equal(validateHighlightRatings(exported, run)[0].verdict, "uncertain");
    assert.throws(() => validateHighlightRatings({ ...exported, human_confirmed: false }, run));
    assert.throws(() => validateHighlightRatings({ ...exported, ratings: [{ ...exported.ratings[0], input_sha256: "changed" }] }, run));
    assert.throws(() => validateHighlightRatings({ ...exported, ratings: [...exported.ratings, ...exported.ratings] }, run));
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
