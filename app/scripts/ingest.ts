import path from "path";
import {
  PgVectorStore,
  getEmbeddingProvider,
  loadAndChunkCorpus,
  type EmbeddedChunk,
} from "../src/lib/rag";

async function main() {
  const args = process.argv.slice(2);
  const reset = args.includes("--reset");
  const customDirArg = args.find((a) => !a.startsWith("--"));

  const corpusDir = customDirArg
    ? path.resolve(process.cwd(), customDirArg)
    : path.resolve(process.cwd(), "corpus");

  console.log(`[ingest] Corpus directory: ${corpusDir}`);

  const chunks = loadAndChunkCorpus(corpusDir);
  console.log(`[ingest] Loaded and chunked ${chunks.length} sections:`);
  for (const c of chunks) {
    console.log(`  - ${c.id} (${c.content.length} chars)`);
  }

  const embedder = getEmbeddingProvider();
  console.log(
    `[ingest] Generating embeddings via "${embedder.name}" (${embedder.model}, ${embedder.dimensions} dims)...`
  );

  const vectors = await embedder.embedBatch(chunks.map((c) => c.content));
  const embeddedChunks: EmbeddedChunk[] = chunks.map((chunk, i) => ({
    ...chunk,
    embedding: vectors[i],
  }));

  const store = new PgVectorStore();
  try {
    await store.init();
    if (reset) {
      console.log("[ingest] --reset flag set: clearing existing rag_chunks table...");
      await store.clear();
    }

    await store.upsert(embeddedChunks);
    const total = await store.count();
    console.log(
      `[ingest] Done! Upserted ${embeddedChunks.length} chunks. Total chunks in Postgres: ${total}.`
    );
  } finally {
    await store.close();
  }
}

main().catch((err) => {
  console.error("[ingest] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
