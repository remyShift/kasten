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

// Escaped marks and code are set aside while emphasis is removed, then put back as written.
const ESCAPED = '\uE010';
const CODE = '\uE011';

/** Emphasis marks removed; `**` and `__` need text hugging them, `__` alone also needs word boundaries (dunder names stay). */
function withoutEmphasis(text: string): string {
  return (
    text
      .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '$1')
      // Linear scan: the inner text never crosses another `__`; a match without a space is a dunder name, kept.
      .replace(/(^|\W)__(\S(?:(?!__).)*?\S)__(?!\w)/g, (match, before: string, inner: string) =>
        /\s/.test(inner) ? before + inner : match,
      )
      .replace(/(^|[^\w*])\*(?=\S)([^*]+?)(?<=\S)\*(?![\w*])/g, '$1$2')
      .replace(/(^|\W)_(?=\S)([^_]+?)(?<=\S)_(?!\w)/g, '$1$2')
      .replace(/~~(.+?)~~/g, '$1')
  );
}

/** Markdown as it reads: link and embed syntax, emphasis, heading, list, quote and table marks dropped; code kept as written. */
function plainText(markdown: string): string {
  const code: string[] = [];
  const escaped: string[] = [];
  const text = markdown
    .replace(/`([^`]*)`/g, (_m, c: string) => `${CODE}${code.push(c) - 1}${CODE}`)
    .replace(/\\([*_`\[\]\\])/g, (_m, c: string) => `${ESCAPED}${escaped.push(c) - 1}${ESCAPED}`)
    .replace(/!\[\[[^\]]*\]\]/g, ' ')
    .replace(/!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)/g, ' ')
    .replace(
      /\[\[([^\]|#]*)(?:#([^\]|]*))?(?:\|([^\]]*))?\]\]/g,
      (_m, target: string, heading?: string, alias?: string) => alias || target || heading || '',
    )
    .replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
    .split('\n')
    .map((line) =>
      /^[\s|:-]*-[\s|:-]*$/.test(line) && line.includes('-') && /[|]|^\s*-{3,}\s*$/.test(line)
        ? ''
        : line.replace(/^\s*(#{1,6}|>+|[-*+]|\d+[.)])\s+/, '').replace(/\|/g, ' '),
    )
    .join('\n');
  return withoutEmphasis(text)
    .replace(new RegExp(`${CODE}(\\d+)${CODE}`, 'g'), (_m, i: string) => code[Number(i)] ?? '')
    .replace(new RegExp(`${ESCAPED}(\\d+)${ESCAPED}`, 'g'), (_m, i: string) => escaped[Number(i)] ?? '');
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
  const source = (note: ContextNote, isCited: boolean): Source => ({
    path: note.path,
    title: note.title,
    cited: isCited,
    snippet: snippetOf(note.excerpt),
  });
  return [
    ...cited.flatMap((path) => {
      const note = byPath.get(path);
      return note ? [source(note, true)] : [];
    }),
    ...notes.filter((n) => !cited.includes(n.path.normalize('NFC'))).map((n) => source(n, false)),
  ];
}
