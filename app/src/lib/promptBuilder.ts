import fs from "fs";
import path from "path";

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
