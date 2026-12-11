import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';
import { fr } from '@/shared/i18n/fr';
import { noteUrlTransform } from './url-transform';
import { MISSING_HREF } from './wikilink-markdown';
import styles from './note.module.css';

/** Renders a note's markdown. Raw HTML is never rendered; links to missing notes become plain marks. */
export function NoteBody({ markdown, strictLineBreaks }: { markdown: string; strictLineBreaks: boolean }) {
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
                <span className={styles.missing} title={fr.note.missingLink}>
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
