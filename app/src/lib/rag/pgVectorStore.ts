import { Pool } from "pg";
import { EMBEDDING_DIMENSIONS } from "./embeddings";
import type { EmbeddedChunk, RetrievedChunk, VectorStore } from "./types";

const DEFAULT_DATABASE_URL =
  "postgresql://raguser:ragpass@localhost:5433/rag_eval_lab";

function toPgVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

export class PgVectorStore implements VectorStore {
  private readonly pool: Pool;
  private initialized = false;

  constructor(connectionString?: string) {
    this.pool = new Pool({
      connectionString:
        connectionString ||
        process.env.DATABASE_URL?.trim() ||
        DEFAULT_DATABASE_URL,
    });
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    await this.pool.query("CREATE EXTENSION IF NOT EXISTS vector;");
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS rag_chunks (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        section TEXT NOT NULL,
        content TEXT NOT NULL,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        embedding vector(${EMBEDDING_DIMENSIONS}) NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    this.initialized = true;
  }

  async clear(): Promise<void> {
    await this.init();
    await this.pool.query("TRUNCATE TABLE rag_chunks;");
  }

  async upsert(chunks: EmbeddedChunk[]): Promise<void> {
    if (chunks.length === 0) return;
    await this.init();

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      for (const chunk of chunks) {
        await client.query(
          `
          INSERT INTO rag_chunks (id, source, section, content, metadata, embedding, updated_at)
          VALUES ($1, $2, $3, $4, $5::jsonb, $6::vector, NOW())
          ON CONFLICT (id) DO UPDATE SET
            source = EXCLUDED.source,
            section = EXCLUDED.section,
            content = EXCLUDED.content,
            metadata = EXCLUDED.metadata,
            embedding = EXCLUDED.embedding,
            updated_at = NOW();
          `,
          [
            chunk.id,
            chunk.source,
            chunk.section,
            chunk.content,
            JSON.stringify(chunk.metadata || {}),
            toPgVectorLiteral(chunk.embedding),
          ]
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  async search(
    queryEmbedding: number[],
    topK: number,
    minScore: number
  ): Promise<RetrievedChunk[]> {
    await this.init();

    const vectorLiteral = toPgVectorLiteral(queryEmbedding);
    const result = await this.pool.query(
      `
      SELECT
        id,
        source,
        section,
        content,
        metadata,
        1 - (embedding <=> $1::vector) AS score
      FROM rag_chunks
      WHERE 1 - (embedding <=> $1::vector) >= $2
      ORDER BY embedding <=> $1::vector ASC
      LIMIT $3;
      `,
      [vectorLiteral, minScore, topK]
    );

    return result.rows.map((row) => ({
      id: row.id as string,
      source: row.source as string,
      section: row.section as string,
      content: row.content as string,
      metadata: (row.metadata as Record<string, unknown>) || {},
      score: Number(Number(row.score).toFixed(4)),
    }));
  }

  async count(): Promise<number> {
    await this.init();
    const result = await this.pool.query("SELECT COUNT(*)::int AS total FROM rag_chunks;");
    return result.rows[0]?.total ?? 0;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

// Singleton instance for Next.js server runtime (reuses connection pool across requests)
let sharedStore: PgVectorStore | null = null;

export function getVectorStore(): VectorStore {
  if (!sharedStore) {
    sharedStore = new PgVectorStore();
  }
  return sharedStore;
}
