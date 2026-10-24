import fs from "node:fs";
import { studioProfilePath } from "../src/main/app-paths";
import path from "node:path";
import { LibraryStore, atomicJson, hash, now } from "../src/main/library";
import { Studio } from "../src/main/studio";
import { OpenAIProvider } from "../src/main/provider";
import { repaintBitmap, clearRepaintPixels } from "../src/main/repaint";

// One image and its two normal text-only checks, saved outside the active library.
// Running again never retries a failed or completed paid request implicitly.
export async function main({ app, safeStorage, nativeImage }: any) {
  const folder = path.resolve(process.argv.includes("--canvas") ? "output/feudal-wall-canvas-2026-10-19" : process.argv.includes("--masked") ? "output/feudal-wall-masked-2026-10-19" : "output/feudal-wall-target-2026-10-19");
  const root = path.join(folder, "library");
  const resultFile = path.join(folder, "verification.json");
  if (fs.existsSync(path.join(root, "library.json"))) throw Error("This proof already has saved work. Inspect it before explicitly preparing another paid request.");
  const dataRoot = studioProfilePath(app);
  const settings = JSON.parse(fs.readFileSync(path.join(dataRoot, "settings.json"), "utf8"));
  const manifest = path.join(settings.libraryPath, "library.json");
  const original = fs.readFileSync(manifest);
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, "library.json"), original, { flag: "wx" });
  const codec = {
    inspect(bytes: Buffer) {
      const image = nativeImage.createFromBuffer(bytes);
      if (image.isEmpty()) throw Error("Invalid PNG");
      return { ...image.getSize(), thumbnail: image.resize({ width: 480 }).toPNG() };
    },
    crop(bytes: Buffer, rect: any) { return nativeImage.createFromBuffer(bytes).crop(rect).toPNG(); },
    mask(width: number, height: number, regions: any[]) { return nativeImage.createFromBitmap(repaintBitmap(width, height, regions), { width, height }).toPNG(); },
    clearRegions(bytes: Buffer, regions: any[]) {
      const image = nativeImage.createFromBuffer(bytes), size = image.getSize();
      return nativeImage.createFromBitmap(clearRepaintPixels(image.toBitmap(), size.width, regions), size).toPNG();
    },
  };
  const store = new LibraryStore(root, path.resolve("resources"), codec);
  try {
    const scene = store.data.scenes.find((scene) => scene.id === "cbbe58a5e61948c99cd9e7ff4c6c5e66")!;
    const parent = store.revision("f95143a40fcf4120853c14210ff46a37");
    if (parent.scene_id !== scene.id) throw Error("Unexpected proof parent");
    const key = process.env.OPENAI_API_KEY?.trim() || safeStorage.decryptString(fs.readFileSync(path.join(dataRoot, "api-key.encrypted")));
    if (!key) throw Error("The studio credential could not be unlocked");
    const provider = new OpenAIProvider(() => key);
    let images = 0;
    let stage = "";
    const studio = new Studio(store, { async request(input, options) {
      if (options.image && ++images > 1) throw Error("The single-image proof budget was reached");
      return provider.request(input, options);
    } }, () => {
      if (studio.busy?.label && stage !== studio.busy.label) {
        stage = studio.busy.label;
        console.log(stage);
      }
    }, () => {});
    const job = studio.prepare({ sceneId: scene.id, parentId: parent.id, targets: parent.targets, annotationIds: [],
      note: "Visible faces on BOTH sides: show a distinct LEFT masonry face AND a distinct RIGHT masonry face flanking a narrow central top cap on every north–south wall, like the supplied construction target. Keep the doors visible. Both sides must be structural wall surfaces, not bevels, outlines or ground shadows.",
    }, { root_job_id: "single-image-feudal-proof", attempt: 0, limit: 0 });
    atomicJson(resultFile, { created_at: now(), source_manifest_sha256: hash(original), parent_id: parent.id, job_id: job.id, maximum_paid_images: 1 });
    studio.runJob(job.id);
    await studio.pending;
    if (!job.result_revision_id) throw Error(job.generation_error || "The proof did not save a result");
    const image = path.join(folder, "feudal-wall-target.png");
    store.exportRevision(job.result_revision_id, image);
    const verification = { created_at: now(), source_manifest_sha256: hash(original), source_manifest_unchanged: hash(fs.readFileSync(manifest)) === hash(original),
      parent_id: parent.id, job_id: job.id, revision_id: job.result_revision_id, image, paid_images: images,
      strategy: job.generation_strategy, review: job.correction_review, usage: job.usage, image_usage: job.image_usage,
    };
    atomicJson(resultFile, verification);
    console.log(JSON.stringify({ image, review: job.correction_review?.status, corrections: job.correction_review?.corrections.map((item) => ({ id: item.annotation_id, status: item.status, features: item.features })) }));
  } finally { store.close(); }
}
