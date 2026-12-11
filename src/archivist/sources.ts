import { createLinkResolver } from '@/vault-index/link-resolver';
import { extractWikilinks } from '@/vault-index/wikilinks';
import { cut, type ContextNote } from './context';

/** A note an answer was written from; `cited` when the answer links to it, else only consulted. */
export interface Source {
  path: string;
  title: string;
  cited: boolean;
  /** The start of the excerpt the archivist read, as plain text on one line. */
  snippet: string;
}

export const SNIPPET_LENGTH = 240;

/** Markdown as it reads: link and embed syntax, emphasis, code, heading, list, quote and table marks dropped. */
function plainText(markdown: string): string {
  return markdown
    .replace(/!\[\[[^\]]*\]\]/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_m, target: string, alias?: string) => alias || target)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .split('\n')
    .map((line) =>
      /^\s*\|?\s*:?-{3,}/.test(line)
        ? ''
        : line
            .replace(/^\s*(#{1,6}|>+|[-*+]|\d+[.)])\s+/, '')
            .replace(/\|/g, ' '),
    )
    .join('\n')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1$2')
    .replace(/(^|\W)_(?!\s)([^_]+?)_(?!\w)/g, '$1$2')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/`([^`]*)`/g, '$1');
}

function snippetOf(excerpt: string): string {
  const line = plainText(excerpt).replace(/\s+/g, ' ').trim();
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
