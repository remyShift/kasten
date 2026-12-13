import type { ExtraProps } from 'react-markdown';
import type { Messages } from '@/shared/i18n/fr';

export type DataviewQueryText = Messages['note']['dataview'];

/**
 * What a note body needs to show Dataview blocks: the card's strings, the vault's DataviewJS keyword
 * (a setting of the plugin), and the link that opens the note in Obsidian when there is a note.
 */
export interface DataviewBlocks {
  text: DataviewQueryText;
  jsKeyword: string;
  obsidianHref?: string;
}

/**
 * The query of a ```dataview block, or of a block fenced with the vault's DataviewJS keyword, from the
 * `<pre>` react-markdown renders for it; null for any other block. Kasten does not run them (ADR 0025).
 */
export function dataviewQuery(pre: ExtraProps['node'], jsKeyword: string): string | null {
  const code = pre?.children[0];
  if (code?.type !== 'element' || code.tagName !== 'code') return null;
  const classes = code.properties.className;
  const languages = new Set(['language-dataview', `language-${jsKeyword}`]);
  if (!Array.isArray(classes) || !classes.some((name) => languages.has(String(name)))) return null;
  const text = code.children.map((child) => (child.type === 'text' ? child.value : '')).join('');
  return text.replace(/\n$/, '');
}

/**
 * A Dataview block, shown as a card that says Obsidian computes it, its query folded. The link opens
 * the note in Obsidian; without one (an archivist's answer has no note) the card offers none.
 * Strings come as props: NoteBody renders on the server and in the client (ADR 0008).
 */
export function DataviewQuery({
  query,
  text,
  obsidianHref,
}: {
  query: string;
  text: DataviewQueryText;
  obsidianHref?: string;
}) {
  return (
    <aside aria-label={text.label} className="kraft mt-8 px-5 pt-4 pb-4.5 font-typewriter text-15 leading-normal">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="stamp -rotate-2 px-2 text-13">{text.stamp}</span>
        {obsidianHref && (
          <a className="btn btn-sm" href={obsidianHref}>
            {text.openInObsidian}
          </a>
        )}
      </div>
      <p className="mt-3">{text.explain}</p>
      <details className="mt-3">
        <summary className="btn btn-sm cursor-pointer list-none">{text.showQuery}</summary>
        <pre className="mt-3">
          <code>{query}</code>
        </pre>
      </details>
    </aside>
  );
}
