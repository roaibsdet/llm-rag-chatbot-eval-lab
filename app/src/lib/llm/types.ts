export type LLMProviderName = "cydonia" | "openrouter" | "mock";

export interface LLMMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LLMGenerateOptions {
  messages: LLMMessage[];
  temperature?: number;
  maxTokens?: number;
  stop?: string[];
  signal?: AbortSignal;
}

export interface LLMGenerateResult {
  content: string;
  model: string;
  provider: LLMProviderName;
}

export interface LLMProvider {
  readonly name: LLMProviderName;
  readonly model: string;
  generate(options: LLMGenerateOptions): Promise<LLMGenerateResult>;
  stream(options: LLMGenerateOptions): Promise<ReadableStream<Uint8Array>>;
}
