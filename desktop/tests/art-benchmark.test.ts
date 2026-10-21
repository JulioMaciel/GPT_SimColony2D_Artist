import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renderBenchmark, summarizeBenchmark, summarizeControlMetric, validateRatings } from "../tools/benchmark-report";

function controlRun() {
  const jobs = [
    { id: "a-low", case_id: "a", title: "A", repetition: 1, condition: "flatter", image_file: "a-low.png", image_sha256: "hash-a-low" },
    { id: "a-high", case_id: "a", title: "A", repetition: 1, condition: "deeper", image_file: "a-high.png", image_sha256: "hash-a-high" },
    { id: "a2-low", case_id: "a", title: "A", repetition: 2, condition: "flatter", image_file: "a2-low.png", image_sha256: "hash-a2-low" },
    { id: "a2-high", case_id: "a", title: "A", repetition: 2, condition: "deeper", image_file: "a2-high.png", image_sha256: "hash-a2-high" },
    { id: "b-low", case_id: "b", title: "B", repetition: 1, condition: "flatter", image_file: "b-low.png", image_sha256: "hash-b-low" },
    { id: "b-high", case_id: "b", title: "B", repetition: 1, condition: "deeper", image_file: "b-high.png", image_sha256: "hash-b-high" },
    { id: "b2-low", case_id: "b", title: "B", repetition: 2, condition: "flatter", image_file: "b2-low.png", image_sha256: "hash-b2-low" },
    { id: "b2-high", case_id: "b", title: "B", repetition: 2, condition: "deeper", image_file: "b2-high.png", image_sha256: "hash-b2-high" },
  ];
  const ratings = [
    { id: "a-low", image_sha256: "hash-a-low", score: 8, direction_score: 2, note: "" },
    { id: "a-high", image_sha256: "hash-a-high", score: 4, direction_score: 8, note: "" },
    { id: "a2-low", image_sha256: "hash-a2-low", score: 8, direction_score: 4, note: "" },
    { id: "a2-high", image_sha256: "hash-a2-high", score: 4, direction_score: 4, note: "" },
    { id: "b-low", image_sha256: "hash-b-low", score: 5, direction_score: 7, note: "" },
    { id: "b-high", image_sha256: "hash-b-high", score: 7, direction_score: 3, note: "" },
  ];
  return {
    id: "run-control",
    design: "Matched control test",
    config: {
      maximum_paid_images: jobs.length,
      repetitions: 2,
      control_metric: { key: "shading", label: "Visible shading depth", lower_condition: "flatter", higher_condition: "deeper", lower_label: "Flatter", higher_label: "Deeper" },
      conditions: [{ id: "flatter" }, { id: "deeper" }],
      cases: [{ id: "a", title: "A" }, { id: "b", title: "B" }],
    },
    jobs,
    blind_reviews: [],
    human_ratings: ratings,
  };
}

test("control-direction rating import requires valid style and direction scores with matching image hashes", () => {
  const run = controlRun();
  const exported = { run_id: run.id, source: "human_gallery", human_confirmed: true, ratings: [
    { id: "a-low", image_sha256: "hash-a-low", score: 8, direction_score: 2, note: "" },
  ] };
  assert.equal(validateRatings(exported, run)[0].direction_score, 2);
  assert.throws(() => validateRatings({ ...exported, ratings: [{ ...exported.ratings[0], direction_score: undefined }] }, run), /invalid image/);
  assert.throws(() => validateRatings({ ...exported, ratings: [{ ...exported.ratings[0], direction_score: 11 }] }, run), /invalid image/);
  assert.throws(() => validateRatings({ ...exported, ratings: [{ ...exported.ratings[0], image_sha256: "wrong" }] }, run), /invalid image/);
});

test("direction summaries classify paired appearance separately from overall style scores", () => {
  const run = controlRun();
  const result = summarizeControlMetric(run);
  assert.ok(result);
  assert.equal(result.label, "Visible shading depth");
  assert.deepEqual(result.results, { aligned: 1, tied: 1, reversed: 1, unrated: 1 });
  assert.equal(result.conditions.find((condition: any) => condition.condition === "flatter").mean, 13 / 3);
  assert.equal(result.conditions.find((condition: any) => condition.condition === "deeper").mean, 5);
});

test("parent direction comparisons use the case-specific ordering and pending setup cannot complete human review", () => {
  const run = controlRun();
  Object.assign(run.config.cases[1], { direction: { lower_condition: "deeper", higher_condition: "flatter" } });
  assert.deepEqual(summarizeControlMetric(run)!.results, { aligned: 2, tied: 1, unrated: 1 });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-parent-summary-"));
  try {
    summarizeBenchmark(folder, { ...run, jobs: [], human_ratings: [], setup_parents: [{ state: "prepared" }] });
    const result = JSON.parse(fs.readFileSync(path.join(folder, "summary.json"), "utf8"));
    assert.equal(result.preference_evaluation_complete, false);
    assert.equal(result.setup_parents.length, 1);
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});

test("paired gallery keeps direction and style ratings separate and writes separate report results", () => {
  const run = controlRun();
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-benchmark-report-"));
  try {
    renderBenchmark(folder, run);
    const gallery = fs.readFileSync(path.join(folder, "gallery.html"), "utf8");
    assert.match(gallery, /Overall drawing-style fit/);
    assert.match(gallery, /Visible shading depth \(1 = Flatter, 10 = Deeper\)/);
    assert.match(gallery, /direction_score/);
    assert.match(gallery, /Complete both style and direction ratings/);
    summarizeBenchmark(folder, run);
    const summary = JSON.parse(fs.readFileSync(path.join(folder, "summary.json"), "utf8"));
    assert.deepEqual(summary.control_direction.results, { aligned: 1, tied: 1, reversed: 1, unrated: 1 });
    const report = fs.readFileSync(path.join(folder, "report.md"), "utf8");
    assert.match(report, /Mean human style score/);
    assert.match(report, /## Visible control direction/);
    assert.match(report, /Paired direction results/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test("prepared shading benchmark varies only shading under one shared guide", () => {
  const config = JSON.parse(fs.readFileSync(path.resolve("tools/art-benchmark-control-direction.config.json"), "utf8"));
  assert.equal(config.control_metric.key, "shading");
  assert.equal(config.maximum_paid_images, config.cases.length * config.conditions.length * config.repetitions);
  assert.equal(config.conditions[0].guide_file, config.conditions[1].guide_file);
  assert.ok(config.conditions.every((condition: any) => condition.guide_source === "active"));
  assert.equal(config.maximum_paid_image_calls, 12);
  assert.equal(config.maximum_paid_text_calls, 0);
  assert.equal(config.automatic_corrections, 0);
  assert.deepEqual(config.conditions.map((condition: any) => condition.targets.shading), [15, 60]);
  assert.ok(config.conditions.every((condition: any) => Object.keys(condition.targets).length === 1));
});
