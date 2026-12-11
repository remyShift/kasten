import { noteHref } from '@/shared/routes';

export interface WikilinkResolvers {
  resolveNote: (target: string) => string | null;
  resolveAttachment: (target: string) => string | null;
}

const FENCE = /^(```|~~~)/;
const LINK = /(!?)\[\[([^\]\n]+?)\]\]/g;
const IMAGE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
export const MISSING_HREF = '#missing';

const escapeText = (text: string) => text.replace(/[[\]]/g, (c) => `\\${c}`);

function convertLink(bang: string, inner: string, { resolveNote, resolveAttachment }: WikilinkResolvers): string {
  const unescaped = inner.replace(/\\\|/g, '|');
  const pipe = unescaped.indexOf('|');
  const pathPart = pipe === -1 ? unescaped : unescaped.slice(0, pipe);
  const alias = pipe === -1 ? null : unescaped.slice(pipe + 1).trim();
  const hash = pathPart.indexOf('#');
  const target = (hash === -1 ? pathPart : pathPart.slice(0, hash)).trim();
  const heading = hash === -1 ? null : pathPart.slice(hash + 1).trim();
  const text = escapeText(alias || (heading ? `${target} › ${heading}` : target));

  if (bang && IMAGE.test(target)) {
    const file = resolveAttachment(target);
    return file ? `![${text}](</api/vault-file?path=${encodeURIComponent(file)}>)` : `[${text}](${MISSING_HREF})`;
  }
  const note = resolveNote(target);
  return note ? `[${text}](<${noteHref(note)}>)` : `[${text}](${MISSING_HREF})`;
}

/** Rewrites Obsidian wikilinks and embeds as plain markdown links the app can render; code is left untouched. */
export function wikilinksToMarkdown(markdown: string, resolvers: WikilinkResolvers): string {
  let inFence = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (FENCE.test(line.trim())) {
        inFence = !inFence;
        return line;
      }
      if (inFence) return line;
      return line
        .split(/(`[^`]*`)/)
        .map((part) => (part.startsWith('`') ? part : part.replace(LINK, (_m, bang: string, inner: string) => convertLink(bang, inner, resolvers))))
        .join('');
    })
    .join('\n');
}
