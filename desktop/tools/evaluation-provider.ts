import fs from "node:fs";
import path from "node:path";
import { atomicJson, hash, now, migrate } from "../src/main/library";
import { MAIN_MODEL, IMAGE_MODEL } from "../src/shared/art";
import { collectUsageLedger, summarizeUsage } from "../src/shared/usage";
import { sanitizeProviderResponse, type Provider, type ProviderResult } from "../src/main/provider";

export interface EvaluationLimits { images: number; text: number }
export const EVALUATION_RUNTIME = { main_model: MAIN_MODEL, image_model: IMAGE_MODEL, image_quality: "medium", output_format: "png", prompt_version: 3 };
export function assertEvaluationOutput(sourceRoot: string, output: string) {
  let parent = path.resolve(output);
  const missing: string[] = [];
  while (!fs.existsSync(parent)) { missing.unshift(path.basename(parent)); parent = path.dirname(parent); }
  const resolved = path.resolve(fs.realpathSync(parent), ...missing);
  const relative = path.relative(fs.realpathSync(sourceRoot), resolved);
  if (!relative || !relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
    throw Error("Choose an evaluation output folder outside the production library.");
}
export function snapshotEvaluationLibrary(bytes: Buffer, sourceRoot: string, destination: string) {
  assertEvaluationOutput(sourceRoot, destination);
  const data = migrate(JSON.parse(bytes.toString()));
  const root = fs.realpathSync(sourceRoot);
  for (const records of Object.values(data)) if (Array.isArray(records)) for (const record of records) {
    for (const ref of Object.values(record?._frozen_payloads || {}) as { path: string; sha256: string; bytes: number }[]) {
      const source = path.resolve(root, ref.path), relative = path.relative(root, source);
      if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw Error("Frozen payload escapes source library");
      let cursor = root;
      for (const segment of relative.split(path.sep)) {
        cursor = path.join(cursor, segment);
        if (fs.lstatSync(cursor).isSymbolicLink()) throw Error("Linked frozen payloads are not allowed");
      }
      const payload = fs.readFileSync(source);
      if (payload.length !== ref.bytes || hash(payload) !== ref.sha256) throw Error("Frozen evaluation payload failed verification");
      const target = path.join(destination, relative);
      assertEvaluationOutput(sourceRoot, target);
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, payload);
    }
  }
  atomicJson(path.join(destination, "library.json"), data);
}
export function describeEvaluationInput(value: unknown): unknown {
  if (typeof value === "string" && value.startsWith("data:image/")) return `image-data-sha256:${hash(value)}`;
  if (Array.isArray(value)) return value.map(describeEvaluationInput);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, describeEvaluationInput(v)]));
  return value;
}

/** Persist reservations before sending; failures and interrupted sends consume budget. */
export class EvaluationProvider {
  private journal: any;
  private active = new Set<string>();
  readonly file: string;
  constructor(private provider: Provider, private folder: string, readonly limits: EvaluationLimits) {
    for (const value of [limits.images, limits.text]) if (!Number.isSafeInteger(value) || value < 0) throw Error("Evaluation budgets must be nonnegative integer call counts.");
    fs.mkdirSync(folder, { recursive: true });
    this.file = path.join(folder, "paid-calls.json");
    if (!fs.existsSync(this.file)) {
      const descriptor = fs.openSync(this.file, "wx");
      try { fs.writeFileSync(descriptor, JSON.stringify({ version: 1, runtime: EVALUATION_RUNTIME, limits, attempts: [] }, null, 2)); }
      finally { fs.closeSync(descriptor); }
    }
    this.journal = JSON.parse(fs.readFileSync(this.file, "utf8"));
    if (this.journal.version !== 1 || JSON.stringify(this.journal.limits) !== JSON.stringify(limits) ||
        JSON.stringify(this.journal.runtime) !== JSON.stringify(EVALUATION_RUNTIME))
      throw Error("Evaluation budgets or runtime changed. Use a new evaluation folder.");
  }
  scoped(scope: string): Provider {
    if (!scope.trim()) throw Error("A stable evaluation request scope is required.");
    return { request: (input, options) => this.request(scope, input, options) };
  }
  snapshot() {
    this.journal = JSON.parse(fs.readFileSync(this.file, "utf8"));
    return structuredClone(this.journal);
  }
  private updateAttempt(key: string, update: (attempt: any) => void) {
    this.journal = JSON.parse(fs.readFileSync(this.file, "utf8"));
    const attempt = this.journal.attempts.find((item: any) => item.key === key);
    if (!attempt) throw Error("Evaluation reservation disappeared before it could be saved.");
    update(attempt);
    atomicJson(this.file, this.journal);
    return attempt;
  }
  private async request(scope: string, input: unknown[], options: Parameters<Provider["request"]>[1]): Promise<ProviderResult> {
    const { signal: _signal, onResponseEvidence: _callback, mask, ...settings } = options;
    const request = { scope, input: describeEvaluationInput(input), settings, mask_sha256: mask ? hash(mask) : null };
    const key = hash(JSON.stringify(request));
    const lock = path.join(this.folder, "reservation.lock");
    const descriptor = fs.openSync(lock, "wx");
    let attempt: any;
    try {
      this.journal = JSON.parse(fs.readFileSync(this.file, "utf8"));
      const previous = this.journal.attempts.find((a: any) => a.key === key);
      if (previous?.status === "completed") {
        const bytes = fs.readFileSync(path.join(this.folder, `${key}.result.json`));
        if (hash(bytes) !== previous.result_sha256) throw Error("Saved evaluation result failed verification.");
        const saved = JSON.parse(bytes.toString());
        let image: Buffer | undefined;
        if (previous.image_sha256) {
          image = fs.readFileSync(path.join(this.folder, `${key}.png`));
          if (hash(image) !== previous.image_sha256) throw Error("Saved evaluation PNG failed verification.");
        }
        if (saved.evidence) options.onResponseEvidence?.(saved.evidence);
        return { ...saved, ...(image ? { image } : {}) };
      }
      if (this.journal.attempts.some((a: any) => a.status === "failed" || a.status === "started" && !this.active.has(a.key)))
        throw Error("An earlier evaluation call failed or was interrupted. Inspect its saved evidence before any new paid call; no automatic retry is allowed.");
      if (previous) throw Error("This evaluation call is already running.");
      if (options.signal.aborted) throw Error("Evaluation cancelled before sending.");
      const kind = options.image ? "images" : "text";
      if (this.journal.attempts.filter((a: any) => a.kind === kind).length >= this.limits[kind])
        throw Error(`Evaluation ${kind} call budget exhausted before sending.`);
      attempt = { key, scope, kind, created_at: now(), status: "started", request_sha256: key };
      this.journal.attempts.push(attempt);
      atomicJson(path.join(this.folder, `${key}.request.json`), request);
      atomicJson(this.file, this.journal);
      this.active.add(key);
    } finally { fs.closeSync(descriptor); fs.unlinkSync(lock); }
    try {
      const result = await this.provider.request(input, { ...options, onResponseEvidence: (evidence) => {
        atomicJson(path.join(this.folder, `${key}.evidence.json`), evidence);
        Object.assign(attempt, { evidence, response_id: evidence.responseId, usage: evidence.usage, image_usage: evidence.imageUsage });
        this.updateAttempt(key, (saved) => Object.assign(saved, { evidence, response_id: evidence.responseId, usage: evidence.usage, image_usage: evidence.imageUsage }));
        options.onResponseEvidence?.(evidence);
      } });
      const { image, ...saved } = result;
      if (!attempt.evidence) {
        const evidence = result.evidence || sanitizeProviderResponse({ id: result.responseId, status: "completed", usage: result.usage });
        Object.assign(attempt, { evidence, response_id: result.responseId, usage: result.usage, image_usage: result.imageUsage });
        this.updateAttempt(key, (reserved) => Object.assign(reserved, { evidence, response_id: result.responseId, usage: result.usage, image_usage: result.imageUsage }));
        atomicJson(path.join(this.folder, `${key}.evidence.json`), evidence);
      }
      if (image) fs.writeFileSync(path.join(this.folder, `${key}.png`), image);
      const bytes = Buffer.from(JSON.stringify({ ...saved, evidence: attempt.evidence }));
      fs.writeFileSync(path.join(this.folder, `${key}.result.json`), bytes);
      this.updateAttempt(key, (reserved) => Object.assign(reserved, { ...(image ? { image_sha256: hash(image) } : {}), result_sha256: hash(bytes), status: "completed", completed_at: now() }));
      return result;
    } catch (error) {
      this.updateAttempt(key, (reserved) => Object.assign(reserved, { status: "failed", completed_at: now(), error: String((error as Error).message).replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]") }));
      throw error;
    } finally { this.active.delete(key); }
  }
}

/** Use the canonical collector, including failed calls and unknown measurements. */
export function summarizeEvaluationCalls(journal: any) {
  const data: any = { jobs: [], annotations: [] };
  for (const attempt of journal.attempts) {
    const record = { id: attempt.key, created_at: attempt.created_at, status: attempt.status === "completed" ? "completed" : attempt.status === "failed" ? "failed" : "in_progress",
      response_id: attempt.response_id, usage: attempt.usage, image_usage: attempt.image_usage };
    if (attempt.kind === "images") data.jobs.push({ id: attempt.key, provider_response_runs: [record] });
    else data.annotations.push({ id: attempt.key, analysis_runs: [record] });
  }
  const ledger = collectUsageLedger(data);
  return { limits: journal.limits, image_calls: journal.attempts.filter((a: any) => a.kind === "images").length,
    text_calls: journal.attempts.filter((a: any) => a.kind === "text").length,
    totals: summarizeUsage(ledger.entries, ledger), attempts: journal.attempts.map((a: any) => ({ key: a.key, scope: a.scope, kind: a.kind, status: a.status })) };
}
