import fs from "fs";
import path from "path";
import { formatRetrievedContext, type RetrievedChunk } from "@/lib/rag";

const SYSTEM_PROMPT_PATH = path.join(
  process.cwd(),
  "prompts",
  "system_prompt.md"
);

/**
 * Loads the canonical system prompt from app/prompts/system_prompt.md.
 */
export function getSystemPrompt(): string {
  return fs.readFileSync(SYSTEM_PROMPT_PATH, "utf8").trim();
}

/**
 * Combines the canonical system prompt with the delimited <retrieved_context> block.
 */
export function buildSystemPromptWithContext(chunks: RetrievedChunk[]): string {
  const basePrompt = getSystemPrompt();
  const contextBlock = formatRetrievedContext(chunks);
  return `${basePrompt}\n\n${contextBlock}`;
}
