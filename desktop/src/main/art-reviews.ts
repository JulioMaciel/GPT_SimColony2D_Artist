import fs from "node:fs";
import path from "node:path";
import { atomicJson, hash, id, pngHeader, type ImageCodec } from "./library";
import type { Library } from "../shared/types";
import { ART_REVIEW_FORMAT, ART_REVIEW_VERDICTS, reviewVerdictLabel, type ArtReviewBundle, type ArtReviewCase, type ArtReviewImage,
  type ArtReviewJudgment, type ArtReviewOption, type ArtReviewSet, type CreateArtReviewInput, type SaveArtReviewInput } from "../shared/art-reviews";

const MAX_IMAGE = 12 * 1024 * 1024, MAX_FILE = 120 * 1024 * 1024;
const record = (value: unknown): value is Record<string, any> => !!value && typeof value === "object" && !Array.isArray(value);
function text(value: unknown, label: string, limit = 12000, optional = false): string {
  if (typeof value !== "string" || value.length > limit || (!optional && !value.trim())) throw Error(`${label} is missing or too long.`);
  return value;
}
function identity(value: unknown, label: string) {
  const result = text(value, label, 160);
  if (!/^[\w.-]+$/.test(result)) throw Error(`${label} must contain letters, numbers, dots, underscores or hyphens.`);
  return result;
}
const imageIdentity = (image?: ArtReviewImage) => image ? {
  sha256: image.sha256, width: image.width, height: image.height,
  revision_id: image.revision_id || "", scene_id: image.scene_id || "",
} : null;
const optionIdentity = (option: ArtReviewOption) => ({ label: option.label, text: option.text || "", image: imageIdentity(option.image) });
export function artReviewCaseHash(item: Omit<ArtReviewCase, "sha256" | "judgments">) {
  return hash(JSON.stringify({ id: item.id, title: item.title, kind: item.kind, request: item.request,
    source_image: imageIdentity(item.source_image), a: optionIdentity(item.a), b: optionIdentity(item.b),
    details: item.details.map(detail => ({ label: detail.label, image: imageIdentity(detail.image) })), criteria: item.criteria }));
}
function setHash(value: Pick<ArtReviewSet, "title" | "provenance" | "cases">) {
  return hash(JSON.stringify({ title: value.title, provenance: Object.fromEntries(Object.entries(value.provenance).sort()),
    cases: value.cases.map(item => ({ id: item.id, sha256: item.sha256 })) }));
}
export function artReviewImages(item: ArtReviewCase) {
  return [item.source_image, item.a.image, item.b.image, ...item.details.map(detail => detail.image)].filter((image): image is ArtReviewImage => !!image);
}

/** Per-library review evidence. It never modifies library.json, scores, guides or generation jobs. */
export class ArtReviewStore {
  readonly folder: string;
  readonly warnings: string[] = [];
  private sets: ArtReviewSet[] = [];
  constructor(readonly root: string, private codec: ImageCodec) {
    this.folder = path.join(root, "art-reviews");
    if (!fs.existsSync(this.folder)) return;
    this.inside(this.folder);
    for (const entry of fs.readdirSync(this.folder, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^[a-f0-9]{32}$/.test(entry.name)) continue;
      const file = path.join(this.folder, entry.name, "review.json");
      try {
        this.inside(file);
        if (fs.statSync(file).size > 8 * 1024 * 1024) throw Error("Review record is too large.");
        this.sets.push(this.readSaved(JSON.parse(fs.readFileSync(file, "utf8")), entry.name));
      } catch {
        this.warnings.push(`A saved review could not be opened (${entry.name.slice(0, 8)}). Its files were preserved.`);
      }
    }
  }
  private inside(file: string) {
    const relative = path.relative(fs.realpathSync(this.root), fs.realpathSync(file));
    if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw Error("Review files must stay inside the library.");
  }
  private imagePath(setId: string, digest: string) { return path.join(this.folder, setId, "assets", digest + ".png"); }
  private manifest(setId: string) { return path.join(this.folder, setId, "review.json"); }
  private readSaved(value: any, setId: string): ArtReviewSet {
    if (!record(value) || value.schema !== ART_REVIEW_FORMAT || value.id !== setId || !Array.isArray(value.cases) || !value.cases.length || value.cases.length > 200)
      throw Error("Invalid review record.");
    const normalizeImage = (image: any): ArtReviewImage | undefined => {
      if (image === undefined) return undefined;
      if (!record(image) || !/^[a-f0-9]{64}$/.test(image.sha256) || !Number.isSafeInteger(image.width) || !Number.isSafeInteger(image.height) || image.width < 1 || image.height < 1 || image.width * image.height > 32_000_000)
        throw Error("Invalid review image identity.");
      return { image_path: this.imagePath(setId, image.sha256), sha256: image.sha256, width: image.width, height: image.height,
        ...(image.revision_id ? { revision_id: identity(image.revision_id, "Revision ID") } : {}),
        ...(image.scene_id ? { scene_id: identity(image.scene_id, "Scene ID") } : {}) };
    };
    const normalizeOption = (option: any): ArtReviewOption => {
      if (!record(option)) throw Error("Missing review option.");
      return { label: text(option.label, "Option label", 200), ...(option.text !== undefined ? { text: text(option.text, "Interpretation", 40000, true) } : {}),
        ...(option.image !== undefined ? { image: normalizeImage(option.image) } : {}) };
    };
    const ids = new Set<string>();
    const cases: ArtReviewCase[] = value.cases.map((raw: any) => {
      if (!record(raw) || !["images", "interpretations"].includes(raw.kind) || !Array.isArray(raw.details) || raw.details.length > 8 || !Array.isArray(raw.criteria) || raw.criteria.length > 8 || !Array.isArray(raw.judgments) || raw.judgments.length > 1000)
        throw Error("Invalid review case.");
      const item: ArtReviewCase = {
        id: identity(raw.id, "Case ID"), title: text(raw.title, "Case title", 250), kind: raw.kind,
        request: text(raw.request, "Original request"), source_image: normalizeImage(raw.source_image),
        a: normalizeOption(raw.a), b: normalizeOption(raw.b),
        details: raw.details.map((detail: any) => ({ label: text(detail.label, "Detail label", 200), image: normalizeImage(detail.image)! })),
        criteria: raw.criteria.map((criterion: any) => text(criterion, "Review criterion", 1000)), sha256: raw.sha256, judgments: [],
      };
      if (ids.has(item.id)) throw Error("Duplicate review case ID.");
      ids.add(item.id);
      if (!artReviewImages(item).length || item.details.some(detail => !detail.image) ||
        (item.kind === "images" && (!item.a.image || !item.b.image)) ||
        (item.kind === "interpretations" && (!item.source_image || !item.a.text?.trim() || !item.b.text?.trim())) ||
        artReviewCaseHash(item) !== item.sha256) throw Error("Review evidence changed.");
      item.judgments = raw.judgments.map((judgment: any) => {
        if (!record(judgment) || judgment.source !== "human_desktop" || judgment.case_sha256 !== item.sha256 || !ART_REVIEW_VERDICTS.includes(judgment.verdict) || !Number.isFinite(Date.parse(judgment.reviewed_at))) throw Error("Invalid saved judgment.");
        return { id: identity(judgment.id, "Judgment ID"), case_sha256: item.sha256, verdict: judgment.verdict,
          note: text(judgment.note, "Review note", 8000, true), reviewed_at: judgment.reviewed_at, source: "human_desktop" };
      });
      return item;
    });
    const result: ArtReviewSet = { id: setId, title: text(value.title, "Review title", 250), created_at: text(value.created_at, "Creation date", 50),
      provenance: this.provenance(value.provenance), content_sha256: value.content_sha256, cases };
    if (setHash(result) !== result.content_sha256) throw Error("Review set changed.");
    return result;
  }
  private provenance(value: unknown): Record<string, string> {
    if (value === undefined) return {};
    if (!record(value) || Object.keys(value).length > 20) throw Error("Invalid review source information.");
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [text(key, "Source key", 100), text(entry, "Source value", 2000, true)]));
  }
  list(): ArtReviewSet[] { return structuredClone(this.sets).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)); }
  private get(setId: string) {
    const set = this.sets.find(item => item.id === setId);
    if (!set) throw Error("The review set was not found.");
    return set;
  }
  private readImage(image: ArtReviewImage) {
    this.inside(image.image_path);
    if (fs.statSync(image.image_path).size > MAX_IMAGE) throw Error("A review image is too large.");
    const bytes = fs.readFileSync(image.image_path);
    if (hash(bytes) !== image.sha256) throw Error("A review image changed or is damaged. The judgment was not saved.");
    return bytes;
  }
  imageBytes(file: string): Buffer | undefined {
    const image = this.sets.flatMap(set => set.cases.flatMap(artReviewImages)).find(image => path.resolve(image.image_path) === path.resolve(file));
    return image ? this.readImage(image) : undefined;
  }
  importBytes(bytes: Buffer): string {
    if (bytes.length > MAX_FILE) throw Error("The review file exceeds 120 MB. Split it into smaller sets.");
    let bundle: any;
    try { bundle = JSON.parse(bytes.toString("utf8")); } catch { throw Error("Choose a valid review-set JSON file."); }
    if (!record(bundle) || bundle.schema !== ART_REVIEW_FORMAT || !record(bundle.assets) || !Array.isArray(bundle.cases) || !bundle.cases.length || bundle.cases.length > 200 || Object.keys(bundle.assets).length > 400)
      throw Error("This is not a supported art review set.");
    const setId = id(), images = new Map<string, ArtReviewImage>(), files = new Map<string, Buffer>();
    let totalBytes = 0;
    for (const [key, raw] of Object.entries(bundle.assets)) {
      if (!record(raw) || typeof raw.png_base64 !== "string" || raw.png_base64.length > Math.ceil(MAX_IMAGE / 3) * 4 || raw.png_base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(raw.png_base64)) throw Error("Review assets must be embedded PNGs.");
      const png = Buffer.from(raw.png_base64, "base64"), digest = hash(png);
      if (png.toString("base64") !== raw.png_base64) throw Error("A review PNG is not valid base64.");
      totalBytes += png.length;
      if (!png.length || totalBytes > 80 * 1024 * 1024 || (raw.sha256 !== undefined && raw.sha256 !== digest)) throw Error("Review assets exceed the size limit or do not match their hashes.");
      const header = pngHeader(png);
      if (header.width > 8192 || header.height > 8192 || header.width * header.height > 32_000_000) throw Error("A review image is too large.");
      const { width, height } = this.codec.inspect(png);
      images.set(key, { image_path: this.imagePath(setId, digest), sha256: digest, width, height,
        ...(raw.revision_id ? { revision_id: identity(raw.revision_id, "Revision ID") } : {}),
        ...(raw.scene_id ? { scene_id: identity(raw.scene_id, "Scene ID") } : {}) });
      files.set(digest, png);
    }
    const imageFor = (key: any) => {
      if (typeof key !== "string" || !images.has(key)) throw Error("A review image is missing. Include every image in the review file.");
      return images.get(key)!;
    };
    const optionFor = (raw: any) => {
      if (!record(raw)) throw Error("Both review options are required.");
      return { label: text(raw.label, "Option label", 200), ...(raw.text !== undefined ? { text: text(raw.text, "Interpretation", 40000, true) } : {}),
        ...(raw.image !== undefined ? { image: imageFor(raw.image) } : {}) };
    };
    const cases = bundle.cases.map((raw: any) => {
      if (!record(raw) || (raw.details !== undefined && (!Array.isArray(raw.details) || raw.details.length > 8)) || (raw.criteria !== undefined && (!Array.isArray(raw.criteria) || raw.criteria.length > 8))) throw Error("Invalid review case.");
      const item: ArtReviewCase = { id: identity(raw.id, "Case ID"), title: text(raw.title, "Case title", 250), kind: raw.kind,
        request: text(raw.request, "Original request"), ...(raw.source_image !== undefined ? { source_image: imageFor(raw.source_image) } : {}),
        a: optionFor(raw.a), b: optionFor(raw.b), details: (raw.details || []).map((detail: any) => ({ label: text(detail.label, "Detail label", 200), image: imageFor(detail.image) })),
        criteria: (raw.criteria || []).map((criterion: any) => text(criterion, "Criterion", 1000)), judgments: [], sha256: "" };
      item.sha256 = artReviewCaseHash(item);
      return item;
    });
    const candidate = { schema: ART_REVIEW_FORMAT, id: setId, title: text(bundle.title, "Review title", 250),
      created_at: new Date().toISOString(), provenance: this.provenance(bundle.provenance), cases, content_sha256: "" };
    candidate.content_sha256 = setHash(candidate);
    const set = this.readSaved(candidate, setId);
    const existing = this.sets.find(item => item.content_sha256 === set.content_sha256);
    if (existing) return existing.id;
    // Validate the complete bundle before writing; publish a set by renaming its staging directory.
    fs.mkdirSync(this.folder, { recursive: true }); this.inside(this.folder);
    const staging = path.join(this.folder, `.draft-${setId}`);
    fs.mkdirSync(staging); this.inside(staging);
    fs.mkdirSync(path.join(staging, "assets"));
    for (const [digest, png] of files) fs.writeFileSync(path.join(staging, "assets", digest + ".png"), png, { flag: "wx" });
    atomicJson(path.join(staging, "review.json"), { schema: ART_REVIEW_FORMAT, ...set });
    fs.renameSync(staging, path.join(this.folder, setId));
    this.sets.push(set);
    return set.id;
  }
  create(input: CreateArtReviewInput, library: Library) {
    if (!record(input)) throw Error("Choose two saved versions.");
    const a = library.revisions.find(item => item.id === input.revisionA), b = library.revisions.find(item => item.id === input.revisionB);
    if (!a || !b || a.id === b.id || a.scene_id !== b.scene_id) throw Error("Choose two different versions from the same scene.");
    const scene = library.scenes.find(item => item.id === a.scene_id);
    const assets: ArtReviewBundle["assets"] = {};
    for (const [key, revision] of [["a", a], ["b", b]] as const) {
      this.inside(revision.image_path);
      if (fs.statSync(revision.image_path).size > MAX_IMAGE) throw Error("The saved version is too large for a review.");
      const png = fs.readFileSync(revision.image_path);
      if (hash(png) !== revision.sha256) throw Error("A saved version changed. Reopen the scene before creating a review.");
      assets[key] = { png_base64: png.toString("base64"), sha256: revision.sha256, revision_id: revision.id, scene_id: revision.scene_id };
    }
    return this.importBytes(Buffer.from(JSON.stringify({ schema: ART_REVIEW_FORMAT, title: text(input.title, "Review title", 250),
      provenance: { origin: "library_versions", scene_id: a.scene_id, scene_title: scene?.title || "Scene" }, assets,
      cases: [{ id: `${a.id}-${b.id}`, title: input.title, kind: "images", request: text(input.request, "Original request"),
        a: { label: "Version A", image: "a" }, b: { label: "Version B", image: "b" } }] } satisfies ArtReviewBundle)));
  }
  save(input: SaveArtReviewInput): ArtReviewJudgment {
    if (!record(input)) throw Error("Choose a verdict first.");
    const current = this.get(input.setId), next = structuredClone(current), item = next.cases.find(item => item.id === input.caseId);
    if (!item || item.sha256 !== input.caseSha256 || artReviewCaseHash(item) !== item.sha256) throw Error("This comparison changed. Reopen it before saving.");
    if ((item.judgments.at(-1)?.id || "") !== input.previousJudgmentId) throw Error("A newer answer is already saved. Reopen this review before changing it.");
    if (!ART_REVIEW_VERDICTS.includes(input.verdict)) throw Error("Choose a verdict first.");
    if (item.judgments.length >= 1000) throw Error("This review has reached its answer-history limit.");
    for (const image of artReviewImages(item)) this.readImage(image);
    // Detect external record edits before replacing the manifest.
    const file = this.manifest(current.id); this.inside(file);
    const disk = this.readSaved(JSON.parse(fs.readFileSync(file, "utf8")), current.id);
    if (JSON.stringify(disk) !== JSON.stringify(current)) throw Error("The saved review changed outside this window. Reopen the app before saving.");
    const judgment: ArtReviewJudgment = { id: id(), case_sha256: item.sha256, verdict: input.verdict,
      note: text(input.note, "Review note", 8000, true), reviewed_at: new Date().toISOString(), source: "human_desktop" };
    item.judgments.push(judgment);
    atomicJson(file, { schema: ART_REVIEW_FORMAT, ...next });
    this.sets[this.sets.indexOf(current)] = next;
    return structuredClone(judgment);
  }
  export(setId: string) {
    const set = this.get(setId), assets: ArtReviewBundle["assets"] = {};
    const assetKey = (image: ArtReviewImage) => hash(JSON.stringify(imageIdentity(image)));
    for (const image of set.cases.flatMap(artReviewImages)) assets[assetKey(image)] = {
      png_base64: this.readImage(image).toString("base64"), sha256: image.sha256,
      ...(image.revision_id ? { revision_id: image.revision_id } : {}), ...(image.scene_id ? { scene_id: image.scene_id } : {}),
    };
    const option = (value: ArtReviewOption) => ({ label: value.label, ...(value.text !== undefined ? { text: value.text } : {}), ...(value.image ? { image: assetKey(value.image) } : {}) });
    return { schema: ART_REVIEW_FORMAT, title: set.title, provenance: set.provenance, assets,
      cases: set.cases.map(item => ({ id: item.id, title: item.title, kind: item.kind, request: item.request,
        ...(item.source_image ? { source_image: assetKey(item.source_image) } : {}), a: option(item.a), b: option(item.b),
        details: item.details.map(detail => ({ label: detail.label, image: assetKey(detail.image) })), criteria: item.criteria })),
      results: { source: "human_desktop", exported_at: new Date().toISOString(), set_id: set.id, content_sha256: set.content_sha256,
        cases: set.cases.map(item => ({ id: item.id, kind: item.kind, case_sha256: item.sha256,
          verdict_meanings: Object.fromEntries(ART_REVIEW_VERDICTS.map(verdict => [verdict, reviewVerdictLabel(item.kind, verdict)])), judgments: item.judgments })) } };
  }
  exportTo(setId: string, file: string) {
    const target = fs.existsSync(file) ? fs.realpathSync(file) : path.join(fs.realpathSync(path.dirname(file)), path.basename(file));
    const relative = path.relative(fs.realpathSync(this.root), target);
    if (relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)))
      throw Error("Choose an export location outside your library to keep saved artwork and reviews intact.");
    atomicJson(target, this.export(setId));
  }
}
