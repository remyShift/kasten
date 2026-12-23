import { extractWikilinks } from '@/vault-index/wikilinks';
import type { Answerer } from './answerer';
import type { ArchivistContext } from './context';
import type { NewAnswer } from './history';
import { answerSources, type Source } from './sources';

export type ArchivistEvent =
  | { type: 'sources'; sources: Source[] }
  | { type: 'text'; text: string }
  /** `links` maps each wikilink target of the answer (lower case) to the note it opens, across the whole vault. */
  | { type: 'done'; historyId: number; sources: Source[]; links: Record<string, string> }
  | { type: 'error'; message: string };

export interface AskDeps {
  context: (question: string) => Promise<ArchivistContext>;
  /** Null in `search` mode: the notes found are the answer. */
  answerer: Answerer | null;
  /** Keeps an answer, and gives the number it is found again by. */
  save: (answer: NewAnswer) => number;
  resolveNote: (target: string) => string | null;
}

export function answerLinks(answer: string, resolveNote: (target: string) => string | null): Record<string, string> {
  const links: Record<string, string> = {};
  for (const { target } of extractWikilinks(answer)) {
    const path = resolveNote(target);
    if (path) links[target.toLowerCase()] = path;
  }
  return links;
}

/** Answers a question as a stream of events; an abandoned question ends quietly and is not kept. */
export async function* ask(
  question: string,
  mode: string,
  deps: AskDeps,
  signal: AbortSignal,
): AsyncGenerator<ArchivistEvent> {
  let answer = '';
  try {
    const context = await deps.context(question);
    yield { type: 'sources', sources: answerSources('', context.notes) };
    if (deps.answerer) {
      for await (const text of deps.answerer.answer(context, signal)) {
        answer += text;
        yield { type: 'text', text };
      }
    }
    signal.throwIfAborted();
    const sources = answerSources(answer, context.notes);
    const historyId = deps.save({ question, answer, mode, sources });
    yield { type: 'done', historyId, sources, links: answerLinks(answer, deps.resolveNote) };
  } catch (error) {
    if (signal.aborted) return;
    yield { type: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}
