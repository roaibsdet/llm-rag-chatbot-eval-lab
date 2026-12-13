import type { EmbeddingProvider, EmbeddingProviderName } from "./types";

export const EMBEDDING_DIMENSIONS = 1536;

interface OpenAIEmbeddingConfig {
  name: EmbeddingProviderName;
  endpointUrl: string;
  model: string;
  apiKey: string;
  extraHeaders?: Record<string, string>;
}

class OpenAICompatibleEmbeddingProvider implements EmbeddingProvider {
  readonly name: EmbeddingProviderName;
  readonly model: string;
  readonly dimensions = EMBEDDING_DIMENSIONS;
  private readonly endpointUrl: string;
  private readonly apiKey: string;
  private readonly extraHeaders: Record<string, string>;

  constructor(config: OpenAIEmbeddingConfig) {
    this.name = config.name;
    this.endpointUrl = config.endpointUrl;
    this.model = config.model;
    this.apiKey = config.apiKey;
    this.extraHeaders = config.extraHeaders || {};
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: this.apiKey.startsWith("Bearer ")
        ? this.apiKey
        : `Bearer ${this.apiKey}`,
      ...this.extraHeaders,
    };

    const response = await fetch(this.endpointUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: this.model,
        input: texts,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(
        `Embedding provider "${this.name}" returned HTTP ${response.status}: ${errText}`
      );
    }

    const json = await response.json();
    const rows: { index: number; embedding: number[] }[] = json.data || [];
    rows.sort((a, b) => a.index - b.index);

    if (rows.length !== texts.length) {
      throw new Error(
        `Embedding provider "${this.name}" returned ${rows.length} vectors for ${texts.length} inputs.`
      );
    }

    return rows.map((r) => r.embedding);
  }

  async embed(text: string): Promise<number[]> {
    const [vector] = await this.embedBatch([text]);
    return vector;
  }
}

/**
 * Deterministic 1536-dim feature-hashing fallback for offline/key-less CI runs.
 * Uses the exact same vector(1536) dimensions as OpenAI text-embedding-3-small.
 */
class LexicalEmbeddingProvider implements EmbeddingProvider {
  readonly name = "lexical" as const;
  readonly model = "lexical-hash-1536";
  readonly dimensions = EMBEDDING_DIMENSIONS;

  private hashToken(token: string, seed: number): number {
    let h = seed >>> 0;
    for (let i = 0; i < token.length; i++) {
      h = Math.imul(h ^ token.charCodeAt(i), 16777619) >>> 0;
    }
    return h;
  }

  async embed(text: string): Promise<number[]> {
    const vec = new Array<number>(this.dimensions).fill(0);
    const tokens = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1);

    for (const token of tokens) {
      const idx = this.hashToken(token, 2166136261) % this.dimensions;
      const sign = (this.hashToken(token, 374761393) & 1) === 0 ? 1 : -1;
      vec[idx] += sign;
    }

    // L2 normalize so cosine similarity is well-behaved
    let norm = 0;
    for (let i = 0; i < vec.length; i++) {
      norm += vec[i] * vec[i];
    }
    norm = Math.sqrt(norm);
    if (norm > 0) {
      for (let i = 0; i < vec.length; i++) {
        vec[i] = vec[i] / norm;
      }
    }

    return vec;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map((t) => this.embed(t)));
  }
}

export function getActiveEmbeddingProviderName(): EmbeddingProviderName {
  const raw = (process.env.EMBEDDING_PROVIDER || "openrouter")
    .trim()
    .toLowerCase();
  if (raw === "openrouter" || raw === "openai" || raw === "lexical") {
    return raw;
  }
  throw new Error(
    `Unsupported EMBEDDING_PROVIDER "${raw}". Expected "openrouter", "openai", or "lexical".`
  );
}

/**
 * Returns the configured EmbeddingProvider.
 * - "openrouter": openai/text-embedding-3-small via OpenRouter (OPENROUTER_API_KEY)
 * - "openai": text-embedding-3-small via OpenAI (OPENAI_API_KEY)
 * - "lexical": zero-key deterministic offline fallback for CI
 */
export function getEmbeddingProvider(
  override?: EmbeddingProviderName
): EmbeddingProvider {
  const providerName = override || getActiveEmbeddingProviderName();

  if (providerName === "lexical") {
    return new LexicalEmbeddingProvider();
  }

  if (providerName === "openai") {
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      throw new Error(
        "OPENAI_API_KEY is required when EMBEDDING_PROVIDER=openai."
      );
    }
    return new OpenAICompatibleEmbeddingProvider({
      name: "openai",
      endpointUrl: "https://api.openai.com/v1/embeddings",
      model:
        process.env.EMBEDDING_MODEL?.trim() || "text-embedding-3-small",
      apiKey,
    });
  }

  // Default: OpenRouter serving OpenAI's text-embedding-3-small
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY is required when EMBEDDING_PROVIDER=openrouter."
    );
  }

  const extraHeaders: Record<string, string> = {};
  if (process.env.OPENROUTER_SITE_URL?.trim()) {
    extraHeaders["HTTP-Referer"] = process.env.OPENROUTER_SITE_URL.trim();
  }
  if (process.env.OPENROUTER_APP_NAME?.trim()) {
    extraHeaders["X-Title"] = process.env.OPENROUTER_APP_NAME.trim();
  }

  return new OpenAICompatibleEmbeddingProvider({
    name: "openrouter",
    endpointUrl: "https://openrouter.ai/api/v1/embeddings",
    model:
      process.env.EMBEDDING_MODEL?.trim() || "openai/text-embedding-3-small",
    apiKey,
    extraHeaders,
  });
}
