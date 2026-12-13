import { NextResponse } from "next/server";
import { getLLMProvider, type LLMMessage } from "@/lib/llm";
import { buildSystemPromptWithContext } from "@/lib/promptBuilder";
import { retrieveContext, type RetrievedChunk } from "@/lib/rag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatRequestBody {
  messages: LLMMessage[];
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
  topK?: number;
  minScore?: number;
}

const DEFAULT_STOP_SEQUENCES = ["\nUser:", "\nAssistant:", "[INST]", "</s>"];

export async function POST(request: Request) {
  try {
    const body: ChatRequestBody = await request.json();
    const {
      messages,
      temperature,
      max_tokens,
      stream = true,
      topK,
      minScore,
    } = body;

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: "Invalid request: 'messages' array is required." },
        { status: 400 }
      );
    }

    // Retrieve relevant chunks for the latest user message (unless RAG is explicitly disabled)
    const lastUserMessage =
      [...messages].reverse().find((m) => m.role === "user")?.content || "";

    let retrievedChunks: RetrievedChunk[] = [];
    if (process.env.RAG_ENABLED !== "false" && lastUserMessage.trim()) {
      retrievedChunks = await retrieveContext(lastUserMessage, {
        topK: typeof topK === "number" ? topK : undefined,
        minScore: typeof minScore === "number" ? minScore : undefined,
      });
    }

    // Build messages using the canonical system prompt + <retrieved_context>
    const formattedMessages: LLMMessage[] = [
      {
        role: "system",
        content: buildSystemPromptWithContext(retrievedChunks),
      },
    ];

    // Strip any client-supplied system messages so callers cannot override the canonical prompt
    for (const msg of messages) {
      if (msg.role === "system") {
        continue;
      }
      formattedMessages.push({
        role: msg.role,
        content: msg.content,
      });
    }

    const provider = getLLMProvider();
    const generateOptions = {
      messages: formattedMessages,
      temperature: typeof temperature === "number" ? temperature : undefined,
      maxTokens: typeof max_tokens === "number" ? max_tokens : undefined,
      stop: DEFAULT_STOP_SEQUENCES,
      signal: request.signal,
    };

    if (stream) {
      const responseStream = await provider.stream(generateOptions);
      return new Response(responseStream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Retrieved-Chunk-Ids": retrievedChunks.map((c) => c.id).join(","),
        },
      });
    }

    const result = await provider.generate(generateOptions);
    return NextResponse.json({
      content: result.content,
      retrievedChunks: retrievedChunks.map((c) => ({
        id: c.id,
        source: c.source,
        section: c.section,
        content: c.content,
        score: c.score,
      })),
      model: result.model,
      provider: result.provider,
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: result.content,
          },
        },
      ],
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Internal chat route error";
    const status = message.startsWith("Could not reach LLM provider") ? 502 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
