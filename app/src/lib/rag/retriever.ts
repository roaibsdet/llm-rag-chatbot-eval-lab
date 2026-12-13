import { getEmbeddingProvider } from "./embeddings";
import { getVectorStore } from "./pgVectorStore";
import type { RetrievedChunk } from "./types";

export interface RetrieveOptions {
  topK?: number;
  minScore?: number;
}

export function getDefaultTopK(): number {
  return Number(process.env.RAG_TOP_K ?? 3);
}

export function getDefaultMinScore(): number {
  return Number(process.env.RAG_MIN_SCORE ?? 0.25);
}

/**
 * Embeds a user query and retrieves the top-k matching chunks from pgvector.
 */
export async function retrieveContext(
  query: string,
  options?: RetrieveOptions
): Promise<RetrievedChunk[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const topK = options?.topK ?? getDefaultTopK();
  const minScore = options?.minScore ?? getDefaultMinScore();

  const embedder = getEmbeddingProvider();
  const store = getVectorStore();

  const queryEmbedding = await embedder.embed(trimmed);
  return store.search(queryEmbedding, topK, minScore);
}

/**
 * Formats retrieved chunks into the delimited <retrieved_context> block.
 */
export function formatRetrievedContext(chunks: RetrievedChunk[]): string {
  if (chunks.length === 0) {
    return "<retrieved_context>\n(No relevant memory notes were retrieved for this turn.)\n</retrieved_context>";
  }

  const formatted = chunks
    .map(
      (chunk, idx) =>
        `[${idx + 1}] id=${chunk.id} | source=${chunk.source} | score=${chunk.score.toFixed(3)}\n${chunk.content}`
    )
    .join("\n\n---\n\n");

  return `<retrieved_context>\n${formatted}\n</retrieved_context>`;
}
