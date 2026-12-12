import { slug } from 'github-slugger';
import { noteHref } from '@/shared/routes';

export interface WikilinkResolvers {
  resolveNote: (target: string) => string | null;
  resolveAttachment: (target: string) => string | null;
}

const FENCE = /^(`{3,}|~{3,})/;
const LINK = /(!?)\[\[([^\]\n]+?)\]\]/g;
const IMAGE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
const IMAGE_SIZE = /^\d+(x\d+)?$/;
export const MISSING_HREF = '#missing';

const escapeText = (text: string) => text.replace(/[[\]]/g, (c) => `\\${c}`);
/** Same slugs as rehype-slug gives the rendered headings, so anchors land on them. */
const anchor = (heading: string | null) => (heading ? `#${slug(heading)}` : '');

function convertLink(bang: string, inner: string, { resolveNote, resolveAttachment }: WikilinkResolvers): string {
  const unescaped = inner.replace(/\\\|/g, '|');
  const pipe = unescaped.indexOf('|');
  const pathPart = pipe === -1 ? unescaped : unescaped.slice(0, pipe);
  const alias = pipe === -1 ? null : unescaped.slice(pipe + 1).trim();
  const hash = pathPart.indexOf('#');
  const target = (hash === -1 ? pathPart : pathPart.slice(0, hash)).trim();
  const heading = hash === -1 ? null : pathPart.slice(hash + 1).trim() || null;

  if (bang && IMAGE.test(target)) {
    const text = escapeText(alias && !IMAGE_SIZE.test(alias) ? alias : target);
    const file = resolveAttachment(target);
    return file ? `![${text}](</api/vault-file?path=${encodeURIComponent(file)}>)` : `[${text}](${MISSING_HREF})`;
  }
  if (!target) {
    return heading ? `[${escapeText(alias || heading)}](${anchor(heading)})` : escapeText(`[[${inner}]]`);
  }
  const text = escapeText(alias || (heading ? `${target} › ${heading}` : target));
  const note = resolveNote(target);
  return note ? `[${text}](<${noteHref(note)}${anchor(heading)}>)` : `[${text}](${MISSING_HREF})`;
}

/** Rewrites Obsidian wikilinks and embeds as plain markdown links the app can render; fenced and inline code is left untouched. */
export function wikilinksToMarkdown(markdown: string, resolvers: WikilinkResolvers): string {
  let fence: string | null = null;
  return markdown
    .split('\n')
    .map((line) => {
      const marker = FENCE.exec(line.trim())?.[1];
      if (fence) {
        // A fence closes only with the same character, at least as long as the opener.
        if (marker && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) fence = null;
        return line;
      }
      if (marker) {
        fence = marker;
        return line;
      }
      return line
        .split(/(`[^`]*`)/)
        .map((part) =>
          part.startsWith('`')
            ? part
            : part.replace(LINK, (_m, bang: string, inner: string) => convertLink(bang, inner, resolvers)),
        )
        .join('');
    })
    .join('\n');
}
