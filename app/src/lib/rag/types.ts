export type EmbeddingProviderName = "openrouter" | "openai" | "lexical";

export interface DocumentChunk {
  /** Stable human-readable chunk ID, e.g. "roaib#location-history-dated-updates" */
  id: string;
  /** Source filename, e.g. "roaib.md" */
  source: string;
  /** Markdown section heading */
  section: string;
  /** Full chunk text including section heading */
  content: string;
  /** Additional metadata stored alongside the chunk */
  metadata: Record<string, unknown>;
}

export interface EmbeddedChunk extends DocumentChunk {
  embedding: number[];
}

export interface RetrievedChunk extends DocumentChunk {
  /** Cosine similarity score in [0, 1] */
  score: number;
}

export interface EmbeddingProvider {
  readonly name: EmbeddingProviderName;
  readonly model: string;
  readonly dimensions: number;
  embed(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
}

export interface VectorStore {
  init(): Promise<void>;
  clear(): Promise<void>;
  upsert(chunks: EmbeddedChunk[]): Promise<void>;
  search(
    queryEmbedding: number[],
    topK: number,
    minScore: number
  ): Promise<RetrievedChunk[]>;
  count(): Promise<number>;
  close(): Promise<void>;
}
