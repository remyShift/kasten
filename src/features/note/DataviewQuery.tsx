import type { ExtraProps } from 'react-markdown';
import type { Messages } from '@/shared/i18n/fr';

export type DataviewQueryText = Messages['note']['dataview'];

export interface DataviewBlocks {
  text: DataviewQueryText;
  jsKeyword: string;
  obsidianHref?: string | undefined;
}

export function dataviewQuery(pre: ExtraProps['node'], jsKeyword: string): string | null {
  const code = pre?.children[0];
  if (code?.type !== 'element' || code.tagName !== 'code') return null;
  const classes = code.properties.className;
  const languages = new Set(['language-dataview', `language-${jsKeyword}`]);
  if (!Array.isArray(classes) || !classes.some((name) => languages.has(String(name)))) return null;
  const text = code.children.map((child) => (child.type === 'text' ? child.value : '')).join('');
  return text.replace(/\n$/, '');
}

export function DataviewQuery({
  query,
  text,
  obsidianHref,
}: {
  query: string;
  text: DataviewQueryText;
  obsidianHref?: string | undefined;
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
