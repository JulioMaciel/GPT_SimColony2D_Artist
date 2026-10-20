import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { LibraryStore, hash, pngHeader, writeNew } from "../src/main/library";

// Explicit maintenance operation, never run on startup or silently migrate user edits.
const args = process.argv.slice(2);
const option = (name: string) => args[args.indexOf(name) + 1];
if (!args.includes("--library") || !args.includes("--expected-guide"))
  throw Error("Supply --library <existing library> and --expected-guide <reviewed guide ID>. Add --apply to save.");
const root = path.resolve(option("--library"));
if (!fs.existsSync(path.join(root, "library.json"))) throw Error("The existing library manifest was not found.");
const store = new LibraryStore(root, path.resolve("resources"), {
  inspect: (bytes) => ({ ...pngHeader(bytes), thumbnail: bytes }),
});
try {
  const current = store.guide();
  if (!current || current.id !== option("--expected-guide"))
    throw Error("The current guide changed since this review. Review the new guide before applying.");
  const replacement = fs.readFileSync(path.resolve("resources/ART_DIRECTION.md"), "utf8").replace(/^\uFEFF/, "").trim() + "\n";
  const before = structuredClone(store.data);
  const summary: Record<string, unknown> = {
    previous_guide_id: current.id, previous_guide_sha256: hash(current.text),
    before_characters: current.text.length, after_characters: replacement.length,
    reduction_percent: Math.round((1 - replacement.length / current.text.length) * 100),
    collections_before: Object.fromEntries(Object.entries(before).filter(([, value]) => Array.isArray(value))
      .map(([key, value]) => [key, (value as unknown[]).length])),
  };
  if (args.includes("--apply")) {
    const folder = path.resolve("docs/art-review-2026-10-18");
    writeNew(path.join(folder, "guide-before.md"), current.text);
    const record = store.saveGuide(replacement, "global", "", {
      source_art_direction_review: "2026-10-18",
      consolidated_from_guide_id: current.id,
      summary: "Consolidated saved preferences and recent explicit corrections; clarified invisible terrain cells, crisp texture simplification, wall faces, cardinal props and even illumination.",
      review_path: path.resolve("docs/art-direction-review.md"),
    });
    for (const [key, value] of Object.entries(before))
      if (key !== "guides") assert.deepEqual(store.data[key], value, `Unexpected change to ${key}`);
    assert.deepEqual(store.data.guides.slice(0, -1), before.guides);
    assert.equal(store.data.guides.length, before.guides.length + 1);
    writeNew(path.join(folder, "guide-after.md"), record.text);
    summary.applied_guide_id = record.id;
    summary.after_guide_sha256 = hash(record.text);
    summary.other_records_unchanged = true;
    writeNew(path.join(folder, "result.json"), JSON.stringify(summary, null, 2) + "\n");
  }
  process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
} finally { store.close(); }
