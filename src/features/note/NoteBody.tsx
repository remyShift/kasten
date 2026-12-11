import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { noteUrlTransform } from './url-transform';
import { MISSING_HREF } from './wikilink-markdown';
import styles from './note.module.css';

const VAULT_FILE = /^\/api\/vault-file\?/;

/**
 * Renders a note's markdown. Raw HTML is never rendered; links to missing notes become plain marks.
 * `imagesFromVaultOnly` is for text the app did not read from the vault (a model's answer): an image
 * loads without a click, so one pointing elsewhere could carry vault content out in its URL.
 * `missingLinkTitle` comes from the caller's dictionary: this component renders on the server and in the client.
 */
export function NoteBody({ markdown, strictLineBreaks, missingLinkTitle, imagesFromVaultOnly = false }: { markdown: string; strictLineBreaks: boolean; missingLinkTitle: string; imagesFromVaultOnly?: boolean }) {
  return (
    <div className={`serif ${styles.body}`}>
      <Markdown
        remarkPlugins={strictLineBreaks ? [remarkGfm] : [remarkGfm, remarkBreaks]}
        rehypePlugins={[rehypeSlug]}
        urlTransform={noteUrlTransform}
        components={{
          a({ href, children }) {
            if (href === MISSING_HREF) {
              return (
                <span className={styles.missing} title={missingLinkTitle}>
                  {children}
                </span>
              );
            }
            const external = href !== undefined && /^(https?|obsidian):/.test(href);
            return (
              <a href={href} className={styles.link} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                {children}
              </a>
            );
          },
          img({ src, alt }) {
            if (imagesFromVaultOnly && !(typeof src === 'string' && VAULT_FILE.test(src))) return <span>{alt ?? ''}</span>;
            // eslint-disable-next-line @next/next/no-img-element -- vault images are served as-is, not optimised
            return <img src={typeof src === 'string' ? src : undefined} alt={alt ?? ''} className={styles.image} loading="lazy" />;
          },
        }}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
