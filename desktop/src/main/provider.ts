import { IMAGE_MODEL, MAIN_MODEL } from "../shared/art";
import type { RequestActivity, Usage } from "../shared/types";
export interface ProviderEvidence {
  responseId: string;
  status: string;
  httpStatus?: number;
  usage: Usage;
  imageUsage: Usage;
  revisedPrompt: string;
  imageToolCallIds: string[];
  imageToolCalls: Record<string, unknown>[];
  envelope: Record<string, unknown>;
}
export interface ProviderResult {
  responseId: string;
  text: string;
  image?: Buffer;
  usage: Usage;
  imageUsage: Usage;
  revisedPrompt: string;
  evidence?: ProviderEvidence;
}
export interface ProviderRequestOptions {
  image?: boolean;
  transparent?: boolean;
  edit?: boolean;
  aspect?: string;
  json?: boolean;
  promptCache?: { mode: "explicit"; ttl: "30m" };
  mask?: Buffer;
  signal: AbortSignal;
  onResponseEvidence?: (evidence: ProviderEvidence) => void;
  onRequestStarted?: (request: RequestActivity) => void;
  onProgress?: (message: string) => void;
}
export interface Provider {
  request(input: unknown[], options: ProviderRequestOptions): Promise<ProviderResult>;
}
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function safeString(value: string, secrets: string[]) {
  let safe = value;
  for (const secret of secrets) if (secret) safe = safe.replaceAll(secret, "[redacted]");
  return safe
    .replace(/data:image\/[^;,]+;base64,[A-Za-z0-9+/=\r\n]+/gi, "[redacted image data]")
    .replace(/\bsk-[A-Za-z0-9_-]+/g, "[redacted]");
}

function sanitizeValue(value: unknown, key: string, secrets: string[], toolType = ""): unknown {
  if (/^(?:authorization|auth|api[_-]?key|(?:(?:access|refresh|bearer)[_-]?)?token|password|secret|credentials?|private[_-]?key|cookie|set-cookie|headers?)$/i.test(key)) return undefined;
  if (toolType === "image_generation_call" && key === "result") return undefined;
  if (typeof value === "string") {
    const safe = safeString(value, secrets);
    // Image tool results can be returned as bare base64, without a data URL.
    if (safe.length >= 128 && /^[A-Za-z0-9+/=\r\n]+$/.test(safe)) return "[redacted encoded data]";
    return safe;
  }
  if (Array.isArray(value))
    return value.map((item) => sanitizeValue(item, "", secrets, toolType)).filter((item) => item !== undefined);
  if (isRecord(value)) {
    const next: Record<string, unknown> = {};
    const contextType = typeof value.type === "string" ? value.type : toolType;
    for (const [childKey, child] of Object.entries(value)) {
      const sanitized = sanitizeValue(child, childKey, secrets, contextType);
      if (sanitized !== undefined) next[childKey] = sanitized;
    }
    return next;
  }
  return value;
}

export function sanitizeProviderResponse(body: unknown, httpStatus?: number, secrets: string[] = []): ProviderEvidence {
  const response = isRecord(body) ? body : {};
  const output = Array.isArray(response.output) ? response.output.filter(isRecord) : [];
  const imageTools = output.filter((item) => item.type === "image_generation_call");
  const envelope = (sanitizeValue(response, "", secrets) || {}) as Record<string, unknown>;
  const safeOutput = Array.isArray(envelope.output) ? envelope.output.filter(isRecord) : [];
  const safeImageTools = safeOutput.filter((item) => item.type === "image_generation_call");
  const aggregateToolUsage = isRecord(envelope.tool_usage) ? envelope.tool_usage.image_gen : undefined;
  const firstUsage = safeImageTools.find((item) => isRecord(item.usage) && Object.keys(item.usage).length)?.usage || aggregateToolUsage;
  const imageToolCalls = safeImageTools;
  return {
    responseId: typeof response.id === "string" ? safeString(response.id, secrets) : "",
    status: typeof response.status === "string" ? safeString(response.status, secrets) : "unknown",
    ...(httpStatus === undefined ? {} : { httpStatus }),
    usage: isRecord(envelope.usage) ? structuredClone(envelope.usage) as Usage : {},
    imageUsage: isRecord(firstUsage) ? structuredClone(firstUsage) as Usage : {},
    revisedPrompt: typeof imageTools.find((item) => typeof item.revised_prompt === "string")?.revised_prompt === "string"
      ? safeString(String(imageTools.find((item) => typeof item.revised_prompt === "string")!.revised_prompt), secrets)
      : "",
    imageToolCallIds: imageTools.flatMap((item) => typeof item.id === "string" ? [safeString(item.id, secrets)] : []),
    imageToolCalls,
    envelope,
  };
}

export function parseResponse(body: unknown, httpStatus?: number, secrets: string[] = []): ProviderResult {
  const response = isRecord(body) ? body as {
    id?: string;
    status?: string;
    error?: { message?: string };
    output?: {
      type: string;
      result?: string;
      revised_prompt?: string;
      usage?: Usage;
      content?: { type: string; text?: string }[];
    }[];
    usage?: Usage;
  } : {};
  const evidence = sanitizeProviderResponse(body, httpStatus, secrets);
  if (
    response.error ||
    response.status === "failed" ||
    response.status === "incomplete"
  )
    throw Error(
      safeString(response.error?.message || "The provider did not complete this response.", secrets),
    );
  const output = response.output || [],
    imageTools = output.filter((x) => x.type === "image_generation_call"),
    images = imageTools.filter(
      (x) => x.type === "image_generation_call" && x.result,
    );
  const image = images[0];
  return {
    responseId: response.id || "",
    text: output
      .flatMap((x) => x.content || [])
      .filter((x) => x.type === "output_text")
      .map((x) => x.text || "")
      .join("\n"),
    image: image?.result ? Buffer.from(image.result, "base64") : undefined,
    usage: response.usage || {},
    // A tool can report usage even when it did not return a usable image.
    imageUsage: evidence.imageUsage,
    revisedPrompt: imageTools.find((tool) => tool.revised_prompt)?.revised_prompt || "",
    evidence,
  };
}
export function jsonObject(text: string): Record<string, unknown> {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/, "")
    .replace(/\s*```$/, "");
  let value: unknown;
  try {
    value = JSON.parse(cleaned);
  } catch {
    throw Error(
      "The review returned unreadable structured data. Your saved work is unchanged; retry the review.",
    );
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("The review did not return a JSON object.");
  return value as Record<string, unknown>;
}
export class OpenAIProvider implements Provider {
  constructor(
    private key: () => string,
    private timeouts = { image: 60_000, text: 180_000 },
  ) {}
  async request(
    input: unknown[],
    options: ProviderRequestOptions,
  ) {
    const apiKey = this.key();
    if (!apiKey) throw Error("Add your OpenAI API key in Settings first.");
    if (options.mask && (!options.image || !options.edit)) throw Error("A repaint mask requires image editing.");
    const [width, height] = (options.aspect || "1536x1024")
      .split("x")
      .map(Number);
    const size =
      width === height
        ? "1024x1024"
        : width < height
          ? "1024x1536"
          : "1536x1024";
    const payload = {
      model: MAIN_MODEL,
      store: false,
      // Text checks must stream too: without it, fetch can wait for the entire
      // assessment before returning headers and leave the UI looking disconnected.
      stream: true,
      input,
      ...(options.image
        ? {
            tools: [
              {
                type: "image_generation",
                model: IMAGE_MODEL,
                action: options.edit ? "edit" : "generate",
                ...(options.mask ? { input_image_mask: { image_url: `data:image/png;base64,${options.mask.toString("base64")}` } } : {}),
                size,
                quality: "medium",
                ...(options.transparent ? { background: "transparent" } : {}),
                output_format: "png",
              },
            ],
            tool_choice: { type: "image_generation" },
          }
        : {}),
      ...(options.json ? { text: { format: { type: "json_object" } } } : {}),
      ...(options.promptCache ? { prompt_cache_options: options.promptCache } : {}),
    };
    const controller = new AbortController();
    const signal = AbortSignal.any([options.signal, controller.signal]);
    const timeout = options.image ? this.timeouts.image : this.timeouts.text;
    const timeoutMessage = `OpenAI did not finish this ${options.image ? "image " : ""}request within ${Math.ceil(timeout / 1000)} seconds. Your request is saved. Retry explicitly when ready; the earlier request may have been processed and billed.`;
    let httpStatus: number | undefined;
    let envelope: Record<string, unknown> = {};
    let reported = false;
    const report = (body: unknown) => {
      const evidence = sanitizeProviderResponse(body, httpStatus, [apiKey]);
      options.onResponseEvidence?.(evidence);
      reported = true;
      return evidence;
    };
    const progress = (message: string) => {
      signal.throwIfAborted();
      options.onProgress?.(message);
    };
    let abortListener: () => void = () => {};
    const stopped = new Promise<never>((_resolve, reject) => {
      abortListener = () => reject(signal.reason);
      signal.addEventListener("abort", abortListener, { once: true });
      if (signal.aborted) abortListener();
    });
    // Race the entire operation as well as aborting its transport: a stalled
    // fetch/body reader must not keep the Studio busy after the deadline.
    const timer = setTimeout(() => controller.abort(Error(timeoutMessage)), timeout);
    const work = async () => {
      signal.throwIfAborted();
      options.onRequestStarted?.({ kind: options.image ? "image" : "text", startedAt: Date.now(), timeoutMs: timeout });
      progress("Sending request to OpenAI…");
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal,
      });
      signal.throwIfAborted();
      httpStatus = response.status;
      const reportUnreadable = (message: string) => report({ ...envelope, status: "unreadable", error: { message } });
      const length = Number(response.headers.get("content-length"));
      if (length > 256 * 1024 * 1024) {
        void response.body?.cancel().catch(() => {});
        reportUnreadable("The provider response exceeded the size limit.");
        throw Error("The provider response exceeded the size limit.");
      }
      if (!response.body) {
        reportUnreadable("The provider returned an empty response.");
        throw Error("The provider returned an empty response.");
      }
      progress(options.image ? "OpenAI is preparing the drawing…" : "OpenAI is processing the request…");
      const streaming = response.headers.get("content-type")?.includes("text/event-stream");
      const chunks: Uint8Array[] = [];
      let count = 0;
      let buffer = "";
      const decoder = new TextDecoder();
      const eventBody = (frame: string): Record<string, unknown> | undefined => {
        const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart()).join("\n");
        if (!data || data === "[DONE]") return;
        let event: unknown;
        try { event = JSON.parse(data); }
        catch { throw Error("OpenAI returned an unreadable progress event."); }
        if (!isRecord(event)) throw Error("OpenAI returned an invalid progress event.");
        if (isRecord(event.response)) envelope = event.response;
        if (event.type === "response.output_text.delta") progress("Receiving OpenAI's response…");
        if (event.type === "response.image_generation_call.in_progress") progress("OpenAI has started the image generator…");
        if (event.type === "response.image_generation_call.generating") progress("OpenAI is drawing your image…");
        if (event.type === "response.image_generation_call.completed") progress("Receiving the finished image…");
        if (event.type === "error") return { ...envelope, status: "failed", error: { message: event.message } };
        if (["response.completed", "response.failed", "response.incomplete"].includes(String(event.type))) {
          if (!isRecord(event.response)) throw Error("OpenAI returned an invalid completion event.");
          return event.response;
        }
      };
      let body: unknown;
      const reader = response.body.getReader();
      const cancelReader = () => { void reader.cancel().catch(() => {}); };
      signal.addEventListener("abort", cancelReader, { once: true });
      try {
        while (true) {
          const { done, value: chunk } = await reader.read();
          signal.throwIfAborted();
          if (done) break;
          count += chunk.length;
          if (count > 256 * 1024 * 1024) {
            reportUnreadable("The provider response exceeded the size limit.");
            throw Error("The provider response exceeded the size limit.");
          }
          if (!streaming) { chunks.push(chunk); continue; }
          buffer += decoder.decode(chunk, { stream: true });
          let boundary: RegExpExecArray | null;
          while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
            const frame = buffer.slice(0, boundary.index);
            buffer = buffer.slice(boundary.index + boundary[0].length);
            body = eventBody(frame);
            if (body) break;
          }
          if (body) break;
        }
      } finally {
        signal.removeEventListener("abort", cancelReader);
        cancelReader();
        reader.releaseLock();
      }
      signal.throwIfAborted();
      try {
        if (!streaming) body = JSON.parse(Buffer.concat(chunks).toString());
        else if (!body) body = eventBody(buffer + decoder.decode());
      } catch {
        reportUnreadable(`The provider returned an unreadable response (${response.status}).`);
        throw Error(
          `The provider returned an unreadable response (${response.status}).`,
        );
      }
      if (!body) throw Error("The connection to OpenAI ended before the request finished. Your request is saved; retry explicitly when ready.");
      const evidence = report(body);
      if (!response.ok) {
        const message =
          (body as { error?: { message?: string } }).error?.message ||
          `Request failed (${response.status}).`;
        throw Error(
          message
            .replaceAll(apiKey, "[redacted]")
            .replace(/sk-[A-Za-z0-9_-]+/g, "[redacted]"),
        );
      }
      const result = parseResponse(body, response.status, [apiKey]);
      if (options.image && !result.image)
        throw Error(
          "The provider returned no PNG. The request was saved and can be retried.",
        );
      return result;
    };
    try {
      return await Promise.race([work(), stopped]);
    } catch (error) {
      const message = controller.signal.aborted ? timeoutMessage
        : options.signal.aborted ? "Request cancelled. The provider may have processed and billed it already. Retry explicitly when ready."
        : safeString(error instanceof Error ? error.message : String(error), [apiKey]);
      if (!reported) report({ ...envelope, status: "failed", error: { message,
        code: controller.signal.aborted ? "local_timeout" : options.signal.aborted ? "local_cancelled" : "connection_error" } });
      throw Error(message);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abortListener);
    }
  }
}
export const inputText = (text: string, cacheBreakpoint = false) => ({
  type: "input_text",
  text,
  ...(cacheBreakpoint ? { prompt_cache_breakpoint: { mode: "explicit" as const } } : {}),
});
export type ImageDetail = "auto" | "low" | "high" | "original";
const IMAGE_DETAILS = new Set<ImageDetail>(["auto", "low", "high", "original"]);
export const inputImage = (bytes: Buffer, detail: ImageDetail = "high") => {
  if (!IMAGE_DETAILS.has(detail)) throw Error("Choose a supported image detail level: auto, low, high or original.");
  return {
    type: "input_image",
    image_url: `data:image/png;base64,${bytes.toString("base64")}`,
    detail,
  };
};
