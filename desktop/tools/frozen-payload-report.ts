import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { LibraryStore, hash, pngHeader } from "../src/main/library";

const selectedFields: Record<string, string[]> = {
  jobs: ["prompt", "prompt_structure", "generation_instructions", "annotation_snapshots", "correction_review", "correction_review_runs", "repaint_plan", "repaint_plan_runs", "provider_response_runs"],
  revisions: ["prompt", "annotation_snapshots"],
  annotations: ["analysis_runs", "guide_rule_reviews"],
  feedback: ["guide_learning_runs", "guide_rule_reviews"],
  style_sessions: ["guide_learning_runs", "guide_rule_reviews"],
  learn_sessions: ["messages", "requests", "guide_text", "instruction_proposals"],
};
const minimumPayloadBytes = 8 * 1024;
const codec = { inspect: (bytes: Buffer) => ({ ...pngHeader(bytes), thumbnail: bytes }) };

type FieldMetric = { count: number; inline_bytes: number; eligible_count: number; eligible_bytes: number };
export function frozenPayloadMetrics(data: Record<string, unknown>) {
  const byCollection: Record<string, Record<string, FieldMetric>> = {};
  const hashes = new Map<string, { occurrences: number; bytes: number; field: string }>();
  let selectedBytes = 0, eligibleBytes = 0, eligibleCount = 0;
  for (const [collection, fields] of Object.entries(selectedFields)) {
    const records = Array.isArray(data[collection]) ? data[collection] as Record<string, unknown>[] : [];
    const collectionMetrics: Record<string, FieldMetric> = {};
    for (const field of fields) {
      const metric: FieldMetric = { count: 0, inline_bytes: 0, eligible_count: 0, eligible_bytes: 0 };
      for (const record of records) {
        const value = record?.[field];
        if (value === undefined) continue;
        const serialized = Buffer.from(JSON.stringify(value));
        const digest = hash(serialized);
        metric.count++;
        metric.inline_bytes += serialized.length;
        selectedBytes += serialized.length;
        const previous = hashes.get(digest);
        hashes.set(digest, { occurrences: (previous?.occurrences || 0) + 1, bytes: serialized.length, field });
        if (serialized.length >= minimumPayloadBytes && !(record?._frozen_payloads as Record<string, unknown> | undefined)?.[field]) {
          metric.eligible_count++;
          metric.eligible_bytes += serialized.length;
          eligibleBytes += serialized.length;
          eligibleCount++;
        }
      }
      if (metric.count) collectionMetrics[field] = metric;
    }
    if (Object.keys(collectionMetrics).length) byCollection[collection] = collectionMetrics;
  }
  const repeatedPayloads = [...hashes.entries()].filter(([, value]) => value.occurrences > 1)
    .map(([sha256, value]) => ({ sha256, ...value }));
  return { by_collection: byCollection, selected_field_bytes: selectedBytes, eligible_payload_count: eligibleCount,
    eligible_payload_bytes: eligibleBytes, repeated_payload_values: repeatedPayloads };
}
function memorySnapshot() {
  const memory = process.memoryUsage();
  return { rss_bytes: memory.rss, heap_used_bytes: memory.heapUsed, external_bytes: memory.external };
}
function copyLibrary(source: string, destination: string) {
  fs.cpSync(source, destination, {
    recursive: true,
    errorOnExist: true,
    force: false,
    filter: (file) => {
      const name = path.basename(file);
      if (name.startsWith(".electron-library.lock") || name.endsWith(".tmp")) return false;
      try { return !fs.lstatSync(file).isSymbolicLink(); }
      catch { return false; }
    },
  });
}
function payloadFileMetrics(root: string) {
  const data = JSON.parse(fs.readFileSync(path.join(root, "library.json"), "utf8")) as Record<string, unknown>;
  const paths = new Set<string>();
  for (const records of Object.values(data)) if (Array.isArray(records)) for (const record of records as Record<string, unknown>[]) {
    const refs = record?._frozen_payloads;
    if (refs && typeof refs === "object") for (const ref of Object.values(refs as Record<string, { path?: string }>))
      if (typeof ref?.path === "string") paths.add(ref.path);
  }
  let bytes = 0;
  for (const relative of paths) bytes += fs.statSync(path.join(root, relative)).size;
  return { file_count: paths.size, total_bytes: bytes };
}
function timed<T>(fn: () => T) {
  const start = performance.now();
  const result = fn();
  return { result, elapsed_ms: Math.round((performance.now() - start) * 100) / 100 };
}
function measurement(store: LibraryStore) {
  const save = timed(() => store.commit(() => undefined));
  return { manifest_bytes: fs.statSync(path.join(store.root, "library.json")).size,
    no_op_save_ms: save.elapsed_ms, memory_after_save: memorySnapshot() };
}
function formatReport(report: Record<string, unknown>) {
  const source = report.source as Record<string, unknown>;
  const before = report.before as Record<string, unknown>;
  const after = report.after as Record<string, unknown>;
  const delta = Number(before.manifest_bytes) - Number(after.manifest_bytes);
  const reduction = Number(before.manifest_bytes) ? 100 * delta / Number(before.manifest_bytes) : 0;
  const measurements = report.measurements as Record<string, unknown>;
  const migration = report.migration as Record<string, unknown>;
  const target = report.measured_target as Record<string, unknown>;
  const lines = [
    "# Frozen payload storage profile",
    "",
    `- Collected: ${report.collected_at_utc}`,
    `- Source manifest SHA-256: ${source.sha256}`,
    `- Source unchanged: ${source.unchanged}`,
    `- Source manifest size: ${source.manifest_bytes} bytes`,
    `- Isolated copy: ${report.migrated_library}`,
    `- Eligible payloads selected: ${migration.externalized_count}`,
    `- External payload bytes: ${migration.externalized_bytes}`,
    `- Manifest before / after: ${before.manifest_bytes} / ${after.manifest_bytes} bytes`,
    `- Manifest reduction: ${delta} bytes (${reduction.toFixed(1)}%)`,
    `- Payload files: ${JSON.stringify(report.payload_files)}`,
    `- Baseline copy open / no-op save: ${measurements.before_open_ms} / ${before.no_op_save_ms} ms`,
    `- Migrated copy reopen / no-op save: ${measurements.after_open_ms} / ${after.no_op_save_ms} ms`,
    `- Memory after baseline open: ${JSON.stringify(measurements.before_memory)}`,
    `- Memory after migrated reopen: ${JSON.stringify(measurements.after_memory)}`,
    `- Measured target: ${target.description}`,
    `- Target met: ${target.met}`,
    "",
    "Payload files use their recorded text or JSON format under their owning job or record folder. The migration is applied only to the isolated copy; the original manifest is read directly and its hash is checked again. Recovery files remain in the copy. Memory values are process snapshots and should be compared as directional measurements, not allocation guarantees.",
    "",
    "## Selected payloads by collection and field",
    "",
    "| Collection | Field | Records | Inline bytes | Externalized records | Externalized bytes |",
    "| --- | --- | ---: | ---: | ---: | ---: |",
  ];
  const sourceMetrics = report.source_metrics as { by_collection: Record<string, Record<string, FieldMetric>> };
  for (const [collection, fields] of Object.entries(sourceMetrics.by_collection))
    for (const [field, metric] of Object.entries(fields))
      lines.push(`| ${collection} | ${field} | ${metric.count} | ${metric.inline_bytes} | ${metric.eligible_count} | ${metric.eligible_bytes} |`);
  lines.push("", "Repeated field payloads are listed in the adjacent JSON by content hash. Sidecar files are kept after rollback so recovery never depends on deleting earlier payloads.", "");
  return lines.join("\n");
}

export function writeFrozenPayloadProfile(sourceRoot: string, outputRoot: string, resourcesRoot = path.resolve("resources")) {
  const source = path.resolve(sourceRoot), output = path.resolve(outputRoot);
  const sourceManifest = path.join(source, "library.json");
  if (!fs.existsSync(sourceManifest) || !fs.statSync(sourceManifest).isFile()) throw Error("Choose a library folder containing library.json.");
  if (output === source || output.startsWith(source + path.sep)) throw Error("Choose an output folder outside the source library.");
  if (fs.existsSync(output)) throw Error("Choose a new output folder; existing files will not be overwritten.");
  const originalBytes = fs.readFileSync(sourceManifest);
  const originalHash = hash(originalBytes);
  const sourceData = JSON.parse(originalBytes.toString("utf8")) as Record<string, unknown>;
  const sourceMetrics = frozenPayloadMetrics(sourceData);
  const beforeRawBytes = originalBytes.length;
  fs.mkdirSync(output, { recursive: true });
  const copiedLibrary = path.join(output, "migrated-library");
  copyLibrary(source, copiedLibrary);

  let store: LibraryStore | undefined;
  let beforeOpenMs = 0, beforeMemory = memorySnapshot(), before: ReturnType<typeof measurement>;
  let migration: ReturnType<LibraryStore["migrateFrozenPayloads"]> | { externalized_count: number; externalized_bytes: number; recovery_copy: string; manifest_before_bytes: number; manifest_after_bytes: number };
  try {
    const opened = timed(() => new LibraryStore(copiedLibrary, resourcesRoot, codec));
    store = opened.result;
    beforeOpenMs = opened.elapsed_ms;
    beforeMemory = memorySnapshot();
    before = measurement(store);
    if (store.data.frozen_payload_storage_version === 1) {
      migration = { externalized_count: 0, externalized_bytes: 0, recovery_copy: "already migrated", manifest_before_bytes: before.manifest_bytes, manifest_after_bytes: before.manifest_bytes };
    } else migration = store.migrateFrozenPayloads();
    store.close();
    store = undefined;
  } finally { store?.close(); }

  const reopened = timed(() => new LibraryStore(copiedLibrary, resourcesRoot, codec));
  if (reopened.result.data.frozen_payload_storage_version !== 1) {
    reopened.result.close();
    throw Error("The copied library did not retain the migrated format on reopen; inspect recovery files before trusting this profile.");
  }
  const afterMemory = memorySnapshot();
  const after = measurement(reopened.result);
  reopened.result.close();
  const afterBytes = fs.statSync(sourceManifest).size;
  const afterHash = hash(fs.readFileSync(sourceManifest));
  if (afterHash !== originalHash) throw Error("The source manifest changed during the isolated profile.");
  const afterStat = fs.statSync(path.join(copiedLibrary, "library.json")).size;
  const decrease = before.manifest_bytes - afterStat;
  const reduction = before.manifest_bytes ? decrease / before.manifest_bytes : 0;
  const report = {
    schema_version: 1,
    collected_at_utc: new Date().toISOString(),
    source: { library: source, manifest_bytes: beforeRawBytes, sha256: originalHash, sha256_after: afterHash, unchanged: beforeRawBytes === afterBytes && originalHash === afterHash },
    migrated_library: copiedLibrary,
    source_metrics: sourceMetrics,
    before: { ...before, manifest_bytes: migration!.manifest_before_bytes || before.manifest_bytes },
    after: { ...after!, manifest_bytes: afterStat },
    migration,
    payload_files: payloadFileMetrics(copiedLibrary),
    measurements: { before_open_ms: beforeOpenMs, after_open_ms: reopened.elapsed_ms, before_memory: beforeMemory, after_memory: afterMemory },
    measured_target: { description: "For a representative copy with at least 100 KiB of eligible prompt/review/history data, reduce the manifest by at least 20%, with every external payload hash verified and the original manifest retained for rollback.", eligible_bytes: sourceMetrics.eligible_payload_bytes,
      reduction_ratio: reduction, met: sourceMetrics.eligible_payload_bytes < 100 * 1024 || reduction >= 0.2 },
    notes: ["The target is measured on the isolated copy and does not set a 1 MB manifest promise.", "Open time and process-memory snapshots vary with machine load and file cache.", "The selected source is read directly and is never opened through LibraryStore."],
  };
  const markdown = formatReport(report);
  fs.writeFileSync(path.join(output, "frozen-payload-profile.json"), JSON.stringify(report, null, 2), { flag: "wx" });
  fs.writeFileSync(path.join(output, "frozen-payload-profile.md"), markdown, { flag: "wx" });
  return { report, markdown, outputRoot: output };
}

function readArg(name: string) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const source = readArg("--source"), output = readArg("--out");
  if (!source || !output) throw Error("Usage: npm run frozen:report -- --source <library-folder> --out <new-folder-outside-library>");
  const result = writeFrozenPayloadProfile(source, output);
  process.stdout.write(`${result.markdown}\n`);
}
