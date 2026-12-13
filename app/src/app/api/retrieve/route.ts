import { NextResponse } from "next/server";
import {
  getDefaultMinScore,
  getDefaultTopK,
  retrieveContext,
} from "@/lib/rag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RetrieveRequestBody {
  query: string;
  topK?: number;
  minScore?: number;
}

/**
 * Retrieval-only endpoint for fast precision@k and recall@k evaluation
 * without invoking the LLM.
 */
export async function POST(request: Request) {
  try {
    const body: RetrieveRequestBody = await request.json();
    const { query, topK, minScore } = body;

    if (!query || typeof query !== "string" || !query.trim()) {
      return NextResponse.json(
        { error: "Invalid request: non-empty 'query' string is required." },
        { status: 400 }
      );
    }

    const effectiveTopK = typeof topK === "number" ? topK : getDefaultTopK();
    const effectiveMinScore =
      typeof minScore === "number" ? minScore : getDefaultMinScore();

    const retrievedChunks = await retrieveContext(query, {
      topK: effectiveTopK,
      minScore: effectiveMinScore,
    });

    return NextResponse.json({
      query,
      topK: effectiveTopK,
      minScore: effectiveMinScore,
      count: retrievedChunks.length,
      retrievedChunks: retrievedChunks.map((c) => ({
        id: c.id,
        source: c.source,
        section: c.section,
        content: c.content,
        score: c.score,
      })),
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Internal retrieve route error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
