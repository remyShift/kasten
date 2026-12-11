import { createLinkResolver } from '@/vault-index/link-resolver';
import { extractWikilinks } from '@/vault-index/wikilinks';
import { cut, type ContextNote } from './context';

/** A note an answer was written from; `cited` when the answer links to it, else only consulted. */
export interface Source {
  path: string;
  title: string;
  cited: boolean;
  /** The start of the excerpt the archivist read, on one line. */
  snippet: string;
}

export const SNIPPET_LENGTH = 240;

function snippetOf(excerpt: string): string {
  const line = excerpt.replace(/\s+/g, ' ').trim();
  return line.length > SNIPPET_LENGTH ? cut(line, SNIPPET_LENGTH).replace(/\s+…$/, '…') : line;
}

/**
 * The sources of an answer: the context notes it cites, in order of first citation, then the other
 * context notes. Citations are resolved among the notes the archivist was given, the way Obsidian would.
 */
export function answerSources(answer: string, notes: ContextNote[]): Source[] {
  const resolve = createLinkResolver(notes.map((n) => n.path));
  const cited: string[] = [];
  for (const link of extractWikilinks(answer)) {
    const path = resolve(link.target);
    if (path && !cited.includes(path)) cited.push(path);
  }
  const byPath = new Map(notes.map((n) => [n.path.normalize('NFC'), n]));
  const source = (note: ContextNote, isCited: boolean): Source => ({ path: note.path, title: note.title, cited: isCited, snippet: snippetOf(note.excerpt) });
  return [
    ...cited.flatMap((path) => {
      const note = byPath.get(path);
      return note ? [source(note, true)] : [];
    }),
    ...notes.filter((n) => !cited.includes(n.path.normalize('NFC'))).map((n) => source(n, false)),
  ];
}
