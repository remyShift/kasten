import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { checkboxLines, checkboxPlace } from './checkbox-lines';
import { DataviewQuery, dataviewQuery, type DataviewBlocks } from './DataviewQuery';
import { Checkbox } from './TickableCheckboxes';
import { noteUrlTransform } from './url-transform';
import { taskText } from './task-text';
import { MISSING_HREF } from './wikilink-markdown';

const VAULT_FILE = /^\/api\/vault-file\?/;

/**
 * Renders a note's markdown. Raw HTML is never rendered; links to missing notes become plain marks.
 * `imagesFromVaultOnly` is for text the app did not read from the vault (a model's answer): an image
 * loads without a click, so one pointing elsewhere could carry vault content out in its URL.
 * `missingLinkTitle` and `dataview.text` come from the caller's dictionary: this component renders on the server and in the client.
 * A Dataview block becomes a card that opens the note at `dataview.obsidianHref`, or offers no link without one.
 */
export function NoteBody({
  markdown,
  strictLineBreaks,
  missingLinkTitle,
  dataview,
  imagesFromVaultOnly = false,
}: {
  markdown: string;
  strictLineBreaks: boolean;
  missingLinkTitle: string;
  dataview: DataviewBlocks;
  imagesFromVaultOnly?: boolean;
}) {
  return (
    <div className="note-prose">
      <Markdown
        remarkPlugins={strictLineBreaks ? [remarkGfm] : [remarkGfm, remarkBreaks]}
        rehypePlugins={[rehypeSlug, checkboxLines, taskText]}
        urlTransform={noteUrlTransform}
        components={{
          input: ({ node, checked }) => <Checkbox checked={checked === true} {...checkboxPlace(node)} />,
          a({ href, children }) {
            if (href === MISSING_HREF) {
              return (
                <span className="cursor-help text-muted underline decoration-dashed" title={missingLinkTitle}>
                  {children}
                </span>
              );
            }
            const external = href !== undefined && /^(https?|obsidian):/.test(href);
            return (
              <a
                href={href}
                className="text-accent-text underline decoration-2"
                {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
              >
                {children}
              </a>
            );
          },
          pre({ node, children }) {
            const query = dataviewQuery(node, dataview.jsKeyword);
            if (query === null) return <pre>{children}</pre>;
            return <DataviewQuery query={query} text={dataview.text} obsidianHref={dataview.obsidianHref} />;
          },
          img({ src, alt }) {
            if (imagesFromVaultOnly && !(typeof src === 'string' && VAULT_FILE.test(src)))
              return <span>{alt ?? ''}</span>;
            return (
              // eslint-disable-next-line @next/next/no-img-element -- vault images are served as-is, not optimised
              <img
                src={typeof src === 'string' ? src : undefined}
                alt={alt ?? ''}
                className="my-4 block h-auto max-w-full border border-line"
                loading="lazy"
              />
            );
          },
        }}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
