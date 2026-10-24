import fs from "node:fs";
import { studioProfilePath } from "../src/main/app-paths";
import path from "node:path";
import { chromium } from "playwright";
import { atomicJson, hash, now } from "../src/main/library";
import { OpenAIProvider, inputImage, inputText, jsonObject } from "../src/main/provider";
import { IMAGE_MODEL, MAIN_MODEL } from "../src/shared/art";

const FOLDER = path.resolve("output/feudal-wall-crop-tests-2026-10-19");
const PARENT = "f95143a40fcf4120853c14210ff46a37";
const RECT = { x: 128, y: 576, width: 128, height: 192 };
const PROMPT = `Edit this enlarged crop from a hand-inked medieval colony game. Reconstruct ONLY the vertical stone wall near the center, which continues beyond the top and bottom edges.
Use a deliberate two-sided 2D wall sprite convention: a narrow central TOP CAP, a broad LEFT masonry wall face and a broad RIGHT masonry wall face. Both faces show the wall's height through separate stone courses, meeting the cap along two continuous vertical edges. Each face must have real visible surface area; thin bevels, outlines and cast shadows do not count. The cap should occupy about 28% of the wall width and each face about 36%.
The two opposing faces are intentionally visible together in this game sprite. Keep the ground view top-down and the wall axis vertical; this is a wall-only stylization, with no global camera change. Keep the wall footprint and centerline, and match the existing muted gray stone, dark ink and matte shading. Preserve the bed, floor, grass and crates. Any existing three-band construction in the input is the intended geometry to finish in the same scene style. Return one PNG at exactly the input dimensions, with no labels or guides.`;
const REVIEW = `Assess this wall-construction diagnostic from visual evidence, without assuming that a requested edit succeeded. Image 1 is the actual generated enlarged crop; image 2 is the same output reduced to its native 128 by 192 gameplay size. The intended wall is the vertical one near the center, continuing past both image edges.
Required: a distinct LEFT masonry face and distinct RIGHT masonry face, each with visible surface area and stone courses, flanking a separate narrow central TOP CAP. An outline, narrow bevel or ground shadow does not count as a wall face. The deliberate two-sided 2D sprite convention is allowed; judge its clarity rather than physical camera consistency. Cap should be narrower than each face. Check actual gameplay image separately; enlargement alone cannot establish gameplay readability. Also inspect whether the bed, floor, grass or crates were altered.
Return JSON { enlarged: {left_lateral_face:{status,evidence},right_lateral_face:{status,evidence},narrow_top_cap:{status,evidence}}, gameplay:{left_lateral_face:{status,evidence},right_lateral_face:{status,evidence},narrow_top_cap:{status,evidence}}, unrelated_changes:string, summary:string }. Status must be satisfied, unmet or uncertain. Describe visible boundaries and masonry surfaces; do not merely repeat the requirement.`;
const COMPARE = `Compare two wall repair candidates with an explicit construction target. Image 1 is the target schematic: narrow top cap flanked by two distinct wall-height masonry faces. Image 2 is candidate A enlarged; image 3 is candidate B enlarged; image 4 is candidate A at native gameplay size; image 5 is candidate B at native gameplay size. The candidates are anonymous and either, both or neither may succeed.
Judge the wall near the center. Three columns of stones viewed as coplanar tops are insufficient: the left and right surfaces must read as wall-height faces, distinct from the top cap. Look at course direction, connections across the two plane boundaries, surface shading and width. Describe what each candidate actually depicts and which aspects do or do not correspond to the schematic. Do not infer success from the presence of three strips alone. The deliberate two-sided sprite convention is allowed; do not demand physically consistent perspective.
Return JSON { A:{geometry_status:string,enlarged_evidence:string,gameplay_status:string,gameplay_evidence:string}, B:{geometry_status:string,enlarged_evidence:string,gameplay_status:string,gameplay_evidence:string}, preferred:string, reason:string }. Statuses must be satisfied, unmet or uncertain. preferred must be A, B, both or neither. No knowledge of how either candidate was made is available.`;

async function renderSvg(svg: string, file: string, width: number, height: number) {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<style>body{margin:0}</style>${svg}`);
    await page.screenshot({ path: file, omitBackground: true });
  } finally { await browser.close(); }
}

function scaffoldSvg(crop: Buffer) {
  // An in-place construction scaffold, not another separate reference diagram.
  // The 27px native wall becomes 216px: 78px face + 60px cap + 78px face.
  const courses: string[] = [];
  for (let y = -40, row = 0; y < 1600; y += 112, row++) {
    courses.push(`<path d="M392 ${y + 34} L470 ${y} M530 ${y} L608 ${y + 34} M470 ${y} H530"/>`);
    if (row % 2 === 0) courses.push(`<path d="M431 ${y + 17} V${y + 129} M569 ${y + 17} V${y + 129}"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536">
  <image href="data:image/png;base64,${crop.toString("base64")}" width="1024" height="1536"/>
  <g stroke="#302e27" stroke-width="8" stroke-linejoin="round">
    <path d="M392 -40 H470 V1576 H392Z" fill="#777568"/>
    <path d="M530 -40 H608 V1576 H530Z" fill="#626254"/>
    <path d="M470 -40 H530 V1576 H470Z" fill="#aaa796"/>
  </g>
  <g fill="none" stroke="#37372f" stroke-width="6">${courses.join("")}</g>
  </svg>`;
}

function assertUnchanged(manifest: any) {
  if (hash(fs.readFileSync(manifest.source_manifest)) !== manifest.source_manifest_sha256) throw Error("The active source library changed during the diagnostic; inspect before continuing.");
}

export async function main({ app, safeStorage, nativeImage }: any) {
  const command = process.argv.find((arg) => /^(prepare|plain|seeded|review-plain|review-seeded|compare|compose|board)$/.test(arg));
  if (!command) throw Error("Choose prepare, plain, seeded, review-plain, review-seeded, compare, compose or board. Each image command submits at most one paid image, without automatic retries.");
  const manifestFile = path.join(FOLDER, "experiment.json");
  const dataRoot = studioProfilePath(app);
  if (command === "prepare") {
    if (fs.existsSync(manifestFile)) throw Error("Inputs already frozen; inspect the existing experiment rather than replacing it.");
    const settings = JSON.parse(fs.readFileSync(path.join(dataRoot, "settings.json"), "utf8"));
    const source = path.join(settings.libraryPath, "library.json"), sourceBytes = fs.readFileSync(source);
    const library = JSON.parse(sourceBytes.toString()), parent = library.revisions.find((item: any) => item.id === PARENT);
    if (!parent || parent.scene_id !== "cbbe58a5e61948c99cd9e7ff4c6c5e66") throw Error("Unexpected parent scene");
    const parentBytes = fs.readFileSync(parent.image_path);
    if (hash(parentBytes) !== parent.sha256) throw Error("Parent image hash mismatch");
    fs.mkdirSync(FOLDER, { recursive: true });
    fs.writeFileSync(path.join(FOLDER, "parent.png"), parentBytes, { flag: "wx" });
    const crop = nativeImage.createFromBuffer(parentBytes).crop(RECT);
    const enlarged = crop.resize({ width: 1024, height: 1536, quality: "best" }).toPNG();
    fs.writeFileSync(path.join(FOLDER, "original-gameplay.png"), crop.toPNG());
    fs.writeFileSync(path.join(FOLDER, "plain-input.png"), enlarged);
    const svg = scaffoldSvg(enlarged);
    fs.writeFileSync(path.join(FOLDER, "seeded-input.svg"), svg);
    await renderSvg(svg, path.join(FOLDER, "seeded-input.png"), 1024, 1536);
    fs.writeFileSync(path.join(FOLDER, "generation-prompt.txt"), PROMPT);
    fs.writeFileSync(path.join(FOLDER, "review-prompt.txt"), REVIEW);
    atomicJson(manifestFile, { created_at: now(), source_manifest: source, source_manifest_sha256: hash(sourceBytes), parent_id: parent.id,
      parent_sha256: hash(parentBytes), crop_rect: RECT, scale: 8, main_model: MAIN_MODEL, image_model: IMAGE_MODEL, quality: "medium", action: "edit",
      maximum_paid_images: 2, prompt_sha256: hash(Buffer.from(PROMPT)),
      inputs: Object.fromEntries(["plain", "seeded"].map((name) => [name, hash(fs.readFileSync(path.join(FOLDER, `${name}-input.png`)))])),
      note: "Only the in-place wall scaffold differs. Same prompt/model/quality/dimensions. No active library writes; results are experimental crops, not scene revisions." });
    console.log(JSON.stringify({ prepared: FOLDER, crop: RECT, model: IMAGE_MODEL, quality: "medium", maximum_paid_images: 2 }));
    return;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  assertUnchanged(manifest);
  if (command === "compose") {
    const parent = nativeImage.createFromPath(path.join(FOLDER, "parent.png")), size = parent.getSize();
    const original = parent.toBitmap(), patch = { x: 176, y: 576, width: 30, height: 192 };
    const records = [];
    for (const variant of ["plain", "seeded"]) {
      const output = nativeImage.createFromPath(path.join(FOLDER, `${variant}-gameplay.png`)).toBitmap();
      const bitmap = Buffer.from(original);
      for (let row = 0; row < patch.height; row++) {
        const src = (row * RECT.width + patch.x - RECT.x) * 4, dest = ((patch.y + row) * size.width + patch.x) * 4;
        output.copy(bitmap, dest, src, src + patch.width * 4);
      }
      let outside = 0, inside = 0;
      for (let y = 0; y < size.height; y++) for (let x = 0; x < size.width; x++) {
        const offset = (y * size.width + x) * 4;
        if (bitmap.subarray(offset, offset + 4).equals(original.subarray(offset, offset + 4))) continue;
        if (x >= patch.x && x < patch.x + patch.width && y >= patch.y && y < patch.y + patch.height) inside++;
        else outside++;
      }
      if (outside) throw Error("Unexpected changes outside the wall patch");
      const bytes = nativeImage.createFromBitmap(bitmap, size).toPNG();
      fs.writeFileSync(path.join(FOLDER, `${variant}-scene-proof.png`), bytes);
      records.push({ variant, patch, changed_pixels_inside: inside, changed_pixels_outside: outside, sha256: hash(bytes) });
    }
    atomicJson(path.join(FOLDER, "composition.json"), { created_at: now(), records, source_manifest_unchanged: true, note: "Only one mid-wall section is replaced in these isolated scene proofs. Corners, ends and all other walls remain untested." });
    console.log(JSON.stringify(records)); return;
  }
  if (command === "board") {
    const data = (name: string) => `data:image/png;base64,${fs.readFileSync(path.join(FOLDER, name)).toString("base64")}`;
    const labels = ["Original", "Short brief", "In-place geometry"];
    const names = ["plain-input.png", "plain-output.png", "seeded-output.png"];
    const gameplay = ["original-gameplay.png", "plain-gameplay.png", "seeded-gameplay.png"];
    const panels = names.map((name, i) => `<text x="${i * 352 + 176}" y="32" text-anchor="middle" font-size="22">${labels[i]}</text><image href="${data(name)}" x="${i * 352 + 16}" y="48" width="320" height="480"/><text x="${i * 352 + 176}" y="562" text-anchor="middle" font-size="17">Gameplay size (128 × 192)</text><image href="${data(gameplay[i])}" x="${i * 352 + 112}" y="580" width="128" height="192"/>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1056" height="796"><rect width="100%" height="100%" fill="#e8e5dc"/><g font-family="Arial" fill="#292820">${panels}</g></svg>`;
    await renderSvg(svg, path.join(FOLDER, "comparison.png"), 1056, 796);
    console.log(path.join(FOLDER, "comparison.png")); return;
  }
  const key = process.env.OPENAI_API_KEY?.trim() || safeStorage.decryptString(fs.readFileSync(path.join(dataRoot, "api-key.encrypted")));
  if (!key) throw Error("The studio credential could not be unlocked");
  const provider = new OpenAIProvider(() => key);
  if (command === "compare") {
    const record = path.join(FOLDER, "comparison-review.json");
    if (fs.existsSync(record)) throw Error("A comparative review already exists; no implicit retry");
    fs.writeFileSync(path.join(FOLDER, "comparison-review-prompt.txt"), COMPARE);
    const names = [path.resolve("resources/references/north-south-wall-faces.png"), ...["plain-output.png", "seeded-output.png", "plain-gameplay.png", "seeded-gameplay.png"].map((name) => path.join(FOLDER, name))];
    atomicJson(record, { status: "running", started_at: now(), input_sha256: names.map((name) => hash(fs.readFileSync(name))) });
    const result = await provider.request([{ role: "user", content: [inputText(COMPARE), ...names.map((name) => inputImage(fs.readFileSync(name)))] }], { json: true, signal: new AbortController().signal });
    const { image: bytes, ...metadata } = result;
    atomicJson(record, { status: "completed", completed_at: now(), ...metadata, assessment: jsonObject(result.text), source_manifest_unchanged: hash(fs.readFileSync(manifest.source_manifest)) === manifest.source_manifest_sha256 });
    console.log(JSON.stringify({ stage: "comparison-review", assessment: jsonObject(result.text), usage: result.usage })); return;
  }
  const review = command.startsWith("review-"), variant = command.replace("review-", "");
  const record = path.join(FOLDER, `${variant}${review ? "-review" : ""}.json`);
  if (fs.existsSync(record)) throw Error("This paid request already has a record. Inspect it; retries must be explicit.");
  const input = fs.readFileSync(path.join(FOLDER, `${variant}-input.png`));
  if (hash(input) !== manifest.inputs[variant] || hash(Buffer.from(PROMPT)) !== manifest.prompt_sha256) throw Error("Frozen experiment input changed");
  let images: Buffer[];
  if (review) images = [fs.readFileSync(path.join(FOLDER, `${variant}-output.png`)), fs.readFileSync(path.join(FOLDER, `${variant}-gameplay.png`))];
  else images = [input];
  atomicJson(record, { status: "running", started_at: now(), variant, paid_image: !review });
  try {
    console.log(`${review ? "Reviewing" : "Generating"} ${variant}; same app provider, no automatic retry`);
    const result = await provider.request([{ role: "user", content: [inputText(review ? REVIEW : PROMPT), ...images.map(inputImage)] }],
      { image: !review, edit: !review, aspect: "1024x1536", json: review, signal: new AbortController().signal });
    const { image: bytes, ...metadata } = result;
    if (bytes) {
      const output = nativeImage.createFromBuffer(bytes), size = output.getSize();
      fs.writeFileSync(path.join(FOLDER, `${variant}-output.png`), bytes);
      if (size.width !== 1024 || size.height !== 1536) throw Error(`Unexpected image dimensions ${JSON.stringify(size)}`);
      fs.writeFileSync(path.join(FOLDER, `${variant}-gameplay.png`), output.resize({ width: RECT.width, height: RECT.height, quality: "best" }).toPNG());
    }
    atomicJson(record, { status: "completed", completed_at: now(), variant, ...metadata, ...(review ? { assessment: jsonObject(result.text) } : { output_sha256: hash(bytes!) }), source_manifest_unchanged: hash(fs.readFileSync(manifest.source_manifest)) === manifest.source_manifest_sha256 });
    console.log(JSON.stringify({ variant, stage: review ? "review" : "image", status: "completed", usage: result.usage, ...(review ? { assessment: jsonObject(result.text) } : {}) }));
  } catch (error) {
    atomicJson(record, { status: "failed", failed_at: now(), variant, error: String(error).replaceAll(key, "[redacted]").replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]") });
    throw error;
  }
}
