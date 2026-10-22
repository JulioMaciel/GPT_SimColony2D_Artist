import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ArtReviewStore } from "../src/main/art-reviews";
import { hash, pngHeader, type ImageCodec } from "../src/main/library";
import { ART_REVIEW_FORMAT, type ArtReviewBundle } from "../src/shared/art-reviews";
import type { Library } from "../src/shared/types";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlSAAAAAASUVORK5CYII=", "base64");
const codec: ImageCodec = { inspect: bytes => ({ ...pngHeader(bytes), thumbnail: bytes }) };
function temp(context: test.TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "stronghold-review-test-"));
  context.after(() => {
    assert.equal(path.dirname(path.resolve(root)).toLowerCase(), path.resolve(os.tmpdir()).toLowerCase());
    assert.ok(path.basename(root).startsWith("stronghold-review-test-"));
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}
function bundle(): ArtReviewBundle {
  return { schema: ART_REVIEW_FORMAT, title: "Two review kinds", provenance: { run_id: "offline-fixture" },
    assets: { original: { png_base64: png.toString("base64"), sha256: hash(png) } },
    cases: [
      { id: "image-pair", title: "Low wall", kind: "images", request: "Lower only this wall; keep its cap and both faces.", a: { label: "Before", image: "original" }, b: { label: "After", image: "original" }, criteria: ["Both wall faces remain readable."] },
      { id: "interpretation-pair", title: "Matching crops", kind: "interpretations", request: "Fit all matching crop plants inside their tiles.", source_image: "original", a: { label: "Overview", text: "Change just the selected plant." }, b: { label: "Detail", text: "Change all matching crop plants." }, details: [{ label: "Crop locator", image: "original" }] },
    ] };
}
const bytes = (value: unknown) => Buffer.from(JSON.stringify(value));
function save(store: ArtReviewStore, setId: string, at = 0, extra: Record<string, unknown> = {}) {
  const item = store.list().find(set => set.id === setId)!.cases[at];
  return store.save({ setId, caseId: item.id, caseSha256: item.sha256, previousJudgmentId: item.judgments.at(-1)?.id || "", verdict: "b", note: "B preserves all matching instances.", ...extra });
}

test("mixed reviews retain explicit answer history through reopen and export; imported results never infer new answers", context => {
  const root = temp(context), store = new ArtReviewStore(root, codec), source = bundle();
  const id = store.importBytes(bytes(source)), initial = store.list()[0];
  assert.deepEqual(initial.cases.map(item => item.judgments), [[], []]);
  const first = save(store, id, 1);
  const reopened = new ArtReviewStore(root, codec);
  assert.deepEqual(reopened.list()[0].cases[1].judgments, [first]);
  const second = save(reopened, id, 1, { verdict: "unsure", note: "The source is too small to decide." });
  assert.deepEqual(reopened.list()[0].cases[1].judgments.map(item => item.verdict), ["b", "unsure"]);
  assert.throws(() => save(reopened, id, 1, { previousJudgmentId: first.id }), /newer answer/);
  assert.throws(() => save(reopened, id, 0, { caseSha256: "0".repeat(64) }), /comparison changed/);
  const exported = reopened.export(id);
  assert.equal(exported.results.cases[1].case_sha256, initial.cases[1].sha256);
  assert.equal(exported.results.cases[1].judgments.at(-1)?.id, second.id);
  assert.equal(exported.results.cases[1].verdict_meanings.b, "Only B preserves my request");
  assert.equal(exported.results.cases[0].verdict_meanings.b, "B is better");
  assert.equal(reopened.importBytes(bytes(exported)), id);
  const other = new ArtReviewStore(temp(context), codec);
  other.importBytes(bytes(exported));
  assert.deepEqual(other.list()[0].cases.map(item => item.judgments.length), [0, 0]);
  assert.deepEqual(other.list()[0].cases.map(item => item.sha256), initial.cases.map(item => item.sha256));
});

test("incomplete, changed, duplicate and remote evidence is rejected before publishing a review", context => {
  const root = temp(context), store = new ArtReviewStore(root, codec);
  const missing = bundle(); missing.cases[0].b.image = "missing";
  assert.throws(() => store.importBytes(bytes(missing)), /image is missing/);
  const wrong = bundle(); wrong.assets.original.sha256 = "0".repeat(64);
  assert.throws(() => store.importBytes(bytes(wrong)), /hashes/);
  const duplicate = bundle(); duplicate.cases.push(duplicate.cases[0]);
  assert.throws(() => store.importBytes(bytes(duplicate)), /Duplicate/);
  const noSource = bundle(); delete noSource.cases[1].source_image;
  assert.throws(() => store.importBytes(bytes(noSource)), /evidence changed/);
  const remote = bundle(); remote.assets.original = { png_base64: "https://example.test/image.png" };
  assert.throws(() => store.importBytes(bytes(remote)), /embedded PNGs/);
  assert.equal(fs.existsSync(path.join(root, "art-reviews")), false);
});

test("changed or missing frozen pixels and external record edits cannot receive a saved judgment", context => {
  const root = temp(context), store = new ArtReviewStore(root, codec), id = store.importBytes(bytes(bundle()));
  const image = store.list()[0].cases[0].a.image!;
  fs.writeFileSync(image.image_path, Buffer.from("damaged"));
  assert.throws(() => save(store, id), /changed or is damaged/);
  assert.equal(store.list()[0].cases[0].judgments.length, 0);
  fs.writeFileSync(image.image_path, png);
  const manifest = path.join(root, "art-reviews", id, "review.json"), disk = JSON.parse(fs.readFileSync(manifest, "utf8"));
  disk.created_at = "2026-01-01T00:00:00.000Z";
  fs.writeFileSync(manifest, JSON.stringify(disk));
  assert.throws(() => save(store, id), /changed outside/);
  assert.equal(store.list()[0].cases[0].judgments.length, 0);
});

test("one damaged review is preserved without hiding another set or changing library.json", context => {
  const root = temp(context), manifest = path.join(root, "library.json");
  fs.writeFileSync(manifest, "untouched library sentinel");
  const before = fs.readFileSync(manifest), store = new ArtReviewStore(root, codec), first = store.importBytes(bytes(bundle()));
  const another = bundle(); another.title = "Unaffected review"; store.importBytes(bytes(another));
  fs.writeFileSync(path.join(root, "art-reviews", first, "review.json"), "broken");
  const reopened = new ArtReviewStore(root, codec);
  assert.equal(reopened.warnings.length, 1);
  assert.deepEqual(reopened.list().map(set => set.title), ["Unaffected review"]);
  assert.deepEqual(fs.readFileSync(manifest), before);
  assert.equal(fs.readFileSync(path.join(root, "art-reviews", first, "review.json"), "utf8"), "broken");
});

test("library comparisons preserve distinct version identities even when the PNG pixels match, including relocation", context => {
  const root = temp(context), aPath = path.join(root, "a.png"), bPath = path.join(root, "b.png");
  fs.writeFileSync(aPath, png); fs.writeFileSync(bPath, png);
  const library = { scenes: [{ id: "scene", title: "Keep" }], revisions: [
    { id: "first", scene_id: "scene", image_path: aPath, sha256: hash(png) },
    { id: "second", scene_id: "scene", image_path: bPath, sha256: hash(png) },
  ] } as Library;
  const store = new ArtReviewStore(root, codec), id = store.create({ title: "Keep comparison", request: "Retain the capstones.", revisionA: "first", revisionB: "second" }, library);
  save(store, id);
  const exported = store.export(id), otherRoot = temp(context), imported = new ArtReviewStore(otherRoot, codec);
  const otherId = imported.importBytes(bytes(exported)), otherCase = imported.list()[0].cases[0];
  assert.equal(otherCase.a.image?.revision_id, "first"); assert.equal(otherCase.b.image?.revision_id, "second");
  assert.equal(otherCase.sha256, store.list()[0].cases[0].sha256);
  const relocatedRoot = temp(context); fs.cpSync(path.join(root, "art-reviews"), path.join(relocatedRoot, "art-reviews"), { recursive: true });
  const relocated = new ArtReviewStore(relocatedRoot, codec);
  assert.equal(relocated.list()[0].cases[0].judgments.length, 1);
  assert.ok(relocated.list()[0].cases[0].a.image?.image_path.startsWith(relocatedRoot));
  save(relocated, id, 0, { verdict: "tie" });
  assert.equal(imported.list()[0].id, otherId);
});

test("oversized PNG headers are rejected before decoding and saved verdicts are constrained", context => {
  const root = temp(context); let decoded = 0;
  const store = new ArtReviewStore(root, { inspect: value => { decoded++; return codec.inspect(value); } });
  const source = bundle(), oversized = Buffer.from(png); oversized.writeUInt32BE(20000, 16);
  source.assets.original = { png_base64: oversized.toString("base64") };
  assert.throws(() => store.importBytes(bytes(source)), /image is too large/);
  assert.equal(decoded, 0);
  const id = store.importBytes(bytes(bundle()));
  assert.throws(() => save(store, id, 0, { verdict: "pass" }), /Choose a verdict/);
  assert.equal(store.list()[0].cases[0].judgments.length, 0);
});

test("export cannot overwrite library-owned files and produces a portable evidence bundle outside the library", context => {
  const root = temp(context), store = new ArtReviewStore(root, codec), id = store.importBytes(bytes(bundle()));
  const manifest = path.join(root, "library.json"); fs.writeFileSync(manifest, "source sentinel");
  assert.throws(() => store.exportTo(id, manifest), /outside your library/);
  assert.throws(() => store.exportTo(id, path.join(root, "new-export.json")), /outside your library/);
  assert.equal(fs.readFileSync(manifest, "utf8"), "source sentinel");
  const target = path.join(temp(context), "results.json"); store.exportTo(id, target);
  const exported = JSON.parse(fs.readFileSync(target, "utf8"));
  assert.equal(exported.schema, ART_REVIEW_FORMAT);
  assert.equal(exported.results.cases.length, 2);
});
