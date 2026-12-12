import { MockProvider } from "./mockProvider";
import { OpenAICompatibleProvider } from "./openaiCompatibleProvider";
import type { LLMProvider, LLMProviderName } from "./types";

export type {
  LLMGenerateOptions,
  LLMGenerateResult,
  LLMMessage,
  LLMProvider,
  LLMProviderName,
} from "./types";

export function getActiveProviderName(): LLMProviderName {
  const raw = (process.env.LLM_PROVIDER || "cydonia").trim().toLowerCase();
  if (raw === "openrouter" || raw === "mock" || raw === "cydonia") {
    return raw;
  }
  throw new Error(
    `Unsupported LLM_PROVIDER "${raw}". Expected "cydonia", "openrouter", or "mock".`
  );
}

/**
 * Returns the configured LLM backend behind a thin swappable interface.
 * Supports:
 *  - "cydonia": local OpenAI-compatible server (TabbyAPI / ExLlamaV2 / vLLM / Ollama)
 *  - "openrouter": frontier models via OpenRouter
 *  - "mock": deterministic offline provider for GPU-less CI
 */
export function getLLMProvider(override?: LLMProviderName): LLMProvider {
  const providerName = override || getActiveProviderName();

  if (providerName === "mock") {
    return new MockProvider();
  }

  if (providerName === "openrouter") {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        "OPENROUTER_API_KEY is required when LLM_PROVIDER=openrouter."
      );
    }

    const extraHeaders: Record<string, string> = {};
    if (process.env.OPENROUTER_SITE_URL?.trim()) {
      extraHeaders["HTTP-Referer"] = process.env.OPENROUTER_SITE_URL.trim();
    }
    if (process.env.OPENROUTER_APP_NAME?.trim()) {
      extraHeaders["X-Title"] = process.env.OPENROUTER_APP_NAME.trim();
    }

    return new OpenAICompatibleProvider({
      name: "openrouter",
      baseUrl: "https://openrouter.ai/api/v1",
      model: process.env.OPENROUTER_MODEL?.trim() || "openai/gpt-4o-mini",
      apiKey,
      extraHeaders,
    });
  }

  // Default: local Cydonia (also supports legacy AI_ENDPOINT_URL / AI_MODEL_NAME / AI_API_KEY)
  const baseUrl =
    process.env.CYDONIA_BASE_URL?.trim() ||
    process.env.AI_ENDPOINT_URL?.trim() ||
    "http://localhost:5000/v1";
  const model =
    process.env.CYDONIA_MODEL?.trim() ||
    process.env.AI_MODEL_NAME?.trim() ||
    "Cydonia-22B-v1.3-exl3";
  const apiKey =
    process.env.CYDONIA_API_KEY?.trim() || process.env.AI_API_KEY?.trim();

  return new OpenAICompatibleProvider({
    name: "cydonia",
    baseUrl,
    model,
    apiKey,
    timeoutMs: 180_000,
  });
}
