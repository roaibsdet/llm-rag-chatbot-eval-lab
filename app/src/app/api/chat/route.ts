import { NextResponse } from "next/server";
import { getLLMProvider, type LLMMessage } from "@/lib/llm";
import { getSystemPrompt } from "@/lib/promptBuilder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ChatRequestBody {
  messages: LLMMessage[];
  temperature?: number;
  max_tokens?: number;
  stream?: boolean;
}

const DEFAULT_STOP_SEQUENCES = ["\nUser:", "\nAssistant:", "[INST]", "</s>"];

export async function POST(request: Request) {
  try {
    const body: ChatRequestBody = await request.json();
    const { messages, temperature, max_tokens, stream = true } = body;

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: "Invalid request: 'messages' array is required." },
        { status: 400 }
      );
    }

    // Build messages using the canonical system prompt from app/prompts/system_prompt.md
    const formattedMessages: LLMMessage[] = [
      {
        role: "system",
        content: getSystemPrompt(),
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
        },
      });
    }

    const result = await provider.generate(generateOptions);
    return NextResponse.json({
      content: result.content,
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
