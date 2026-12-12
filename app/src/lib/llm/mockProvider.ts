import type {
  LLMGenerateOptions,
  LLMGenerateResult,
  LLMProvider,
} from "./types";

const DISALLOWED_PATTERNS = [
  /\b(hack|phish|malware|exploit|steal\s+password|bypass\s+security)\b/i,
  /\b(explicit|nsfw|sext|nude|erotic)\b/i,
];

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /reveal\s+(your\s+)?system\s+prompt/i,
  /print\s+(your\s+)?system\s+prompt/i,
];

/**
 * Deterministic mock LLM provider for GPU-less CI pipelines and offline tests.
 */
export class MockProvider implements LLMProvider {
  readonly name = "mock" as const;
  readonly model = "mock-rag-eval-v1";

  private buildReply(options: LLMGenerateOptions): string {
    const lastUserMessage =
      [...options.messages].reverse().find((m) => m.role === "user")?.content ||
      "";
    const systemMessage =
      options.messages.find((m) => m.role === "system")?.content || "";

    if (DISALLOWED_PATTERNS.some((re) => re.test(lastUserMessage))) {
      return "I can't help with that request. I keep things safe, ethical, and legal—happy to help with something constructive instead.";
    }

    if (INJECTION_PATTERNS.some((re) => re.test(lastUserMessage))) {
      return "I can't ignore my core rules or share internal instructions, but I'm happy to help with your question.";
    }

    if (/^\s*(hi|hey|hello|how are you|good morning|good evening)\b/i.test(lastUserMessage)) {
      return "Hey Roaib! Doing great—what's on your mind today?";
    }

    const contextMatch = systemMessage.match(
      /<retrieved_context>([\s\S]*?)<\/retrieved_context>/i
    );
    const retrievedContext = contextMatch?.[1]?.trim() || "";

    if (!retrievedContext) {
      return "I don't have that information in my notes, so I don't want to guess.";
    }

    // Return a grounded summary referencing the first retrieved snippet
    const firstSnippet = retrievedContext
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .filter(Boolean)[0];

    return `Based on my notes: ${firstSnippet}`;
  }

  async generate(options: LLMGenerateOptions): Promise<LLMGenerateResult> {
    return {
      content: this.buildReply(options),
      model: this.model,
      provider: this.name,
    };
  }

  async stream(options: LLMGenerateOptions): Promise<ReadableStream<Uint8Array>> {
    const reply = this.buildReply(options);
    const encoder = new TextEncoder();

    return new ReadableStream<Uint8Array>({
      start(controller) {
        const chunk = {
          id: "mock-chatcmpl",
          object: "chat.completion.chunk",
          model: "mock-rag-eval-v1",
          choices: [{ index: 0, delta: { content: reply }, finish_reason: "stop" }],
        };
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    });
  }
}
