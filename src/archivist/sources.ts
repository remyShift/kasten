import { createLinkResolver } from '@/vault-index/link-resolver';
import { extractWikilinks } from '@/vault-index/wikilinks';
import type { ContextNote } from './context';

/** A note an answer was written from; `cited` when the answer links to it, else only consulted. */
export interface Source {
  path: string;
  title: string;
  cited: boolean;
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
  return [
    ...cited.map((path) => ({ path: byPath.get(path)?.path ?? path, title: byPath.get(path)?.title ?? path, cited: true })),
    ...notes.filter((n) => !cited.includes(n.path.normalize('NFC'))).map((n) => ({ path: n.path, title: n.title, cited: false })),
  ];
}
