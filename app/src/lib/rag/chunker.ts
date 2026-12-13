import fs from "fs";
import path from "path";
import type { DocumentChunk } from "./types";

const MAX_CHUNK_CHARS = 1600;
const CHUNK_OVERLAP_CHARS = 150;

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function splitLargeText(text: string, maxChars: number, overlap: number): string[] {
  if (text.length <= maxChars) return [text];

  const parts: string[] = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + maxChars, text.length);
    if (end < text.length) {
      const newlineBreak = text.lastIndexOf("\n", end);
      if (newlineBreak > start + Math.floor(maxChars * 0.5)) {
        end = newlineBreak;
      }
    }
    parts.push(text.slice(start, end).trim());
    if (end >= text.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return parts.filter(Boolean);
}

/**
 * Splits a single Markdown file by `## ` headings into stable, self-contained chunks.
 */
export function chunkMarkdown(
  markdown: string,
  filename: string
): DocumentChunk[] {
  const baseName = path.basename(filename, path.extname(filename));
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");

  let docTitle = baseName;
  let currentSection = "Overview";
  let currentLines: string[] = [];
  const rawSections: { section: string; body: string }[] = [];

  const flush = () => {
    const body = currentLines.join("\n").trim();
    if (body) {
      rawSections.push({ section: currentSection, body });
    }
    currentLines = [];
  };

  for (const line of lines) {
    const h1 = line.match(/^#\s+(.+)$/);
    if (h1 && rawSections.length === 0 && currentLines.length === 0) {
      docTitle = h1[1].trim();
      continue;
    }

    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      flush();
      currentSection = h2[1].trim();
      continue;
    }

    // Skip synthetic-data disclaimer banner lines from becoming standalone chunks
    if (line.trim().startsWith("> Note: All details in this file")) {
      continue;
    }

    currentLines.push(line);
  }
  flush();

  const chunks: DocumentChunk[] = [];
  const seenIds = new Map<string, number>();

  for (const { section, body } of rawSections) {
    const parts = splitLargeText(body, MAX_CHUNK_CHARS, CHUNK_OVERLAP_CHARS);
    const sectionSlug = slugify(section) || "section";

    parts.forEach((part, partIdx) => {
      const baseId =
        parts.length > 1
          ? `${baseName}#${sectionSlug}-${partIdx + 1}`
          : `${baseName}#${sectionSlug}`;

      const count = seenIds.get(baseId) ?? 0;
      seenIds.set(baseId, count + 1);
      const id = count === 0 ? baseId : `${baseId}-${count + 1}`;

      const content = `${docTitle} — ${section}\n${part}`;

      chunks.push({
        id,
        source: path.basename(filename),
        section,
        content,
        metadata: {
          docTitle,
          source: path.basename(filename),
          section,
          charLength: content.length,
        },
      });
    });
  }

  return chunks;
}

/**
 * Reads and chunks all `.md` files in a directory (sorted deterministically).
 */
export function loadAndChunkCorpus(corpusDir: string): DocumentChunk[] {
  if (!fs.existsSync(corpusDir)) {
    throw new Error(`Corpus directory not found: ${corpusDir}`);
  }

  const files = fs
    .readdirSync(corpusDir)
    .filter((f) => f.toLowerCase().endsWith(".md"))
    .sort();

  if (files.length === 0) {
    throw new Error(`No .md files found in corpus directory: ${corpusDir}`);
  }

  const allChunks: DocumentChunk[] = [];
  for (const file of files) {
    const fullPath = path.join(corpusDir, file);
    const markdown = fs.readFileSync(fullPath, "utf8");
    allChunks.push(...chunkMarkdown(markdown, file));
  }

  return allChunks;
}
