import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { checkboxLines, checkboxPlace } from './checkbox-lines';
import { Checkbox } from './TickableCheckboxes';
import { noteUrlTransform } from './url-transform';
import { MISSING_HREF } from './wikilink-markdown';

const VAULT_FILE = /^\/api\/vault-file\?/;

/**
 * Renders a note's markdown. Raw HTML is never rendered; links to missing notes become plain marks.
 * `imagesFromVaultOnly` is for text the app did not read from the vault (a model's answer): an image
 * loads without a click, so one pointing elsewhere could carry vault content out in its URL.
 * `missingLinkTitle` comes from the caller's dictionary: this component renders on the server and in the client.
 */
export function NoteBody({
  markdown,
  strictLineBreaks,
  missingLinkTitle,
  imagesFromVaultOnly = false,
}: {
  markdown: string;
  strictLineBreaks: boolean;
  missingLinkTitle: string;
  imagesFromVaultOnly?: boolean;
}) {
  return (
    <div className="note-prose">
      <Markdown
        remarkPlugins={strictLineBreaks ? [remarkGfm] : [remarkGfm, remarkBreaks]}
        rehypePlugins={[rehypeSlug, checkboxLines]}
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
