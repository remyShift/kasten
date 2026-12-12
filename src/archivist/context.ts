import { readFile } from 'node:fs/promises';
import { resolveVaultPath } from '@/shared/vault-path';
import { splitNote } from '@/vault-index/frontmatter';
import type { SemanticSearch } from './semantic-search';

export const SYSTEM_PROMPT =
  'You are the archivist of a personal Obsidian vault. Answer in the language of the question, using only the excerpts provided. Cite the notes you use as [[Title]], using only the titles of the [[Title]] headers that introduce each excerpt, exactly as written: never a section name from inside an excerpt. If the excerpts are not enough, say so in one sentence.';

/** The system prompt, followed by the user's own instructions from the config (tone, form of address...), if any. */
export function systemPrompt(instructions = ''): string {
  return instructions.trim() ? `${SYSTEM_PROMPT}\n\n${instructions.trim()}` : SYSTEM_PROMPT;
}

/** How many notes are asked of the search, and how much of them is sent to the model. */
export const MAX_NOTES = 8;
export const MAX_CHARS_PER_NOTE = 4000;
export const MAX_TOTAL_CHARS = 16000;
/** A note that would only fit as a few words is left out rather than sent as noise. */
const MIN_EXCERPT_CHARS = 200;

export interface ContextNote {
  path: string;
  title: string;
  excerpt: string;
}

export interface ArchivistContext {
  question: string;
  notes: ContextNote[];
}

export interface ContextSources {
  vaultDir: string;
  semantic: SemanticSearch;
  /** Full-text search over the index, used when semantic search is not configured, fails or finds nothing. */
  fullText: (query: string, limit: number) => string[];
}

const titleOf = (path: string) => (path.split('/').pop() ?? path).replace(/\.md$/, '');
/** The text cut to at most `max` UTF-16 units plus an ellipsis, never between the two halves of a character. */
export function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const end = /[\uD800-\uDBFF]/.test(text[max - 1] ?? '') ? max - 1 : max;
  return `${text.slice(0, end)}…`;
}

async function findNotes(question: string, { semantic, fullText }: ContextSources): Promise<string[]> {
  try {
    const found = await semantic.search(question, MAX_NOTES);
    if (found.length > 0) return found;
  } catch {
    // A slow or crashed search server must not leave the question unanswered.
  }
  return fullText(question, MAX_NOTES);
}

/** The notes a question is answered from, best first, re-read from disk and cut to fit the model's budget. */
export async function buildContext(question: string, sources: ContextSources): Promise<ArchivistContext> {
  const notes: ContextNote[] = [];
  let budget = MAX_TOTAL_CHARS;
  for (const path of await findNotes(question, sources)) {
    if (budget < MIN_EXCERPT_CHARS) break;
    const absolute = resolveVaultPath(sources.vaultDir, path);
    if (!absolute) continue;
    const body = splitNote(await readFile(absolute, 'utf8')).body.trim();
    const excerpt = cut(body, Math.min(MAX_CHARS_PER_NOTE, budget));
    budget -= Math.min(body.length, MAX_CHARS_PER_NOTE, budget);
    notes.push({ path, title: titleOf(path), excerpt });
  }
  return { question, notes };
}

/** Repeated after the question: in the system prompt alone, models sometimes drift to English. */
export const LANGUAGE_REMINDER = 'Answer in the same language as the question.';

/**
 * The user prompt. Each excerpt is labelled with the note's own title (its file name) and path, never
 * with a heading or chunk label from the search output, so the [[Title]] the model copies resolves.
 */
export function promptFor({ question, notes }: ArchivistContext): string {
  const excerpts =
    notes.length === 0 ? '(none)' : notes.map((n) => `### [[${n.title}]] (${n.path})\n\n${n.excerpt}`).join('\n\n');
  return `Vault excerpts:\n\n${excerpts}\n\nQuestion: ${question}\n${LANGUAGE_REMINDER}\n`;
}
