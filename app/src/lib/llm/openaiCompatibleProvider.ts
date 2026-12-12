import type {
  LLMGenerateOptions,
  LLMGenerateResult,
  LLMProvider,
  LLMProviderName,
} from "./types";

export interface OpenAICompatibleConfig {
  name: LLMProviderName;
  baseUrl: string;
  model: string;
  apiKey?: string;
  extraHeaders?: Record<string, string>;
  timeoutMs?: number;
}

function resolveCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

export class OpenAICompatibleProvider implements LLMProvider {
  readonly name: LLMProviderName;
  readonly model: string;
  private readonly endpointUrl: string;
  private readonly apiKey?: string;
  private readonly extraHeaders: Record<string, string>;
  private readonly timeoutMs: number;

  constructor(config: OpenAICompatibleConfig) {
    this.name = config.name;
    this.model = config.model;
    this.endpointUrl = resolveCompletionsUrl(config.baseUrl);
    this.apiKey = config.apiKey?.trim() || undefined;
    this.extraHeaders = config.extraHeaders || {};
    this.timeoutMs = config.timeoutMs ?? 120_000;
  }

  private buildHeaders(stream: boolean): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: stream ? "text/event-stream" : "application/json",
      ...this.extraHeaders,
    };

    if (this.apiKey) {
      headers["Authorization"] = this.apiKey.startsWith("Bearer ")
        ? this.apiKey
        : `Bearer ${this.apiKey}`;
    }

    return headers;
  }

  private buildPayload(options: LLMGenerateOptions, stream: boolean) {
    return {
      model: this.model,
      messages: options.messages,
      temperature:
        typeof options.temperature === "number"
          ? options.temperature
          : Number(process.env.DEFAULT_TEMPERATURE ?? 0.4),
      max_tokens:
        typeof options.maxTokens === "number"
          ? options.maxTokens
          : Number(process.env.DEFAULT_MAX_TOKENS ?? 1024),
      ...(options.stop && options.stop.length > 0 ? { stop: options.stop } : {}),
      stream,
    };
  }

  private async request(
    options: LLMGenerateOptions,
    stream: boolean
  ): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const response = await fetch(this.endpointUrl, {
        method: "POST",
        headers: this.buildHeaders(stream),
        body: JSON.stringify(this.buildPayload(options, stream)),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        throw new Error(
          `LLM provider "${this.name}" returned HTTP ${response.status}: ${errorText}`
        );
      }

      return response;
    } catch (err: unknown) {
      if (err instanceof Error && err.message.startsWith("LLM provider ")) {
        throw err;
      }
      const detail = err instanceof Error ? err.message : "Unknown network error";
      throw new Error(
        `Could not reach LLM provider "${this.name}" at ${this.endpointUrl}. Details: ${detail}`
      );
    } finally {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onExternalAbort);
    }
  }

  async generate(options: LLMGenerateOptions): Promise<LLMGenerateResult> {
    const response = await this.request(options, false);
    const data = await response.json();
    const content: string =
      data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text ?? "";

    return {
      content,
      model: data.model || this.model,
      provider: this.name,
    };
  }

  async stream(options: LLMGenerateOptions): Promise<ReadableStream<Uint8Array>> {
    const response = await this.request(options, true);
    if (!response.body) {
      throw new Error(
        `LLM provider "${this.name}" did not return a readable stream.`
      );
    }
    return response.body;
  }
}
