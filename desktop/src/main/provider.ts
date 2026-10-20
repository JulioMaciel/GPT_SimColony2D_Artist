import { IMAGE_MODEL, MAIN_MODEL } from "../shared/art";
import type { Usage } from "../shared/types";
export interface ProviderResult {
  responseId: string;
  text: string;
  image?: Buffer;
  usage: Usage;
  imageUsage: Usage;
  revisedPrompt: string;
}
export interface Provider {
  request(
    input: unknown[],
    options: {
      image?: boolean;
      transparent?: boolean;
      edit?: boolean;
      aspect?: string;
      json?: boolean;
      mask?: Buffer;
      signal: AbortSignal;
    },
  ): Promise<ProviderResult>;
}
export function parseResponse(body: unknown): ProviderResult {
  const response = body as {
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
  };
  if (
    response.error ||
    response.status === "failed" ||
    response.status === "incomplete"
  )
    throw Error(
      response.error?.message || "The provider did not complete this response.",
    );
  const output = response.output || [],
    images = output.filter(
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
    imageUsage: image?.usage || {},
    revisedPrompt: image?.revised_prompt || "",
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
  constructor(private key: () => string) {}
  async request(
    input: unknown[],
    options: {
      image?: boolean;
      transparent?: boolean;
      edit?: boolean;
      aspect?: string;
      json?: boolean;
      mask?: Buffer;
      signal: AbortSignal;
    },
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
    };
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.any([
        options.signal,
        AbortSignal.timeout(options.image ? 300_000 : 180_000),
      ]),
    });
    const length = Number(response.headers.get("content-length"));
    if (length > 256 * 1024 * 1024)
      throw Error("The provider response exceeded the size limit.");
    if (!response.body) throw Error("The provider returned an empty response.");
    const chunks: Uint8Array[] = [];
    let count = 0;
    for await (const chunk of response.body) {
      count += chunk.length;
      if (count > 256 * 1024 * 1024) {
        await response.body.cancel().catch(() => {});
        throw Error("The provider response exceeded the size limit.");
      }
      chunks.push(chunk);
    }
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      throw Error(
        `The provider returned an unreadable response (${response.status}).`,
      );
    }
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
    const result = parseResponse(body);
    if (options.image && !result.image)
      throw Error(
        "The provider returned no PNG. The request was saved and can be retried.",
      );
    return result;
  }
}
export const inputText = (text: string) => ({ type: "input_text", text });
export const inputImage = (bytes: Buffer) => ({
  type: "input_image",
  image_url: `data:image/png;base64,${bytes.toString("base64")}`,
  detail: "high",
});
