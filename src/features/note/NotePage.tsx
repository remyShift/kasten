import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { configuredSemanticSearch } from '@/archivist/configured-search';
import { EditableNote } from '@/features/editor/EditableNote';
import { formatDate } from '@/shared/dates';
import { getMessages } from '@/shared/i18n/server';
import { obsidianOpenUri } from '@/shared/obsidian-uri';
import { corkboardHref, folderHref, noteHref, notePathFromSegments } from '@/shared/routes';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { getIndex } from '@/vault-index/index-service';
import { findNeighbours } from './neighbours';
import { NoteBody } from './NoteBody';
import { noteView, type NoteView } from './note-data';
import { wikilinksToMarkdown } from './wikilink-markdown';
import styles from './note.module.css';

async function Neighbours({ note }: { note: NoteView }) {
  const t = await getMessages();
  const { db, settings } = getIndex();
  const linked = new Set([...note.backlinks, ...note.outgoing].map((n) => n.path));
  const paths = await findNeighbours(configuredSemanticSearch(settings, db), note, linked, 3);
  if (paths.length === 0) return <p className={styles.small}>{t.note.noNeighbours}</p>;
  const titles = db.prepare(`SELECT path, title FROM notes WHERE path IN (${paths.map(() => '?').join(',')})`).all(...paths) as { path: string; title: string }[];
  const byPath = new Map(titles.map((t) => [t.path, t.title]));
  return (
    <ul className={styles.refList}>
      {paths.map((p) => (
        <li key={p}>
          <Link href={noteHref(p)}>{byPath.get(p) ?? p}</Link>
        </li>
      ))}
    </ul>
  );
}

export async function NotePage({ segments }: { segments: string[] }) {
  const t = await getMessages();
  await connection();
  const { db, settings, drawers, attachments } = getIndex();
  const note = await noteView(db, settings.vaultDir, notePathFromSegments(segments));
  if (!note) notFound();

  const allPaths = db.prepare('SELECT path FROM notes').pluck().all() as string[];
  const resolveNote = createLinkResolver(allPaths);
  const resolveAttachment = createLinkResolver(attachments);
  const markdown = wikilinksToMarkdown(note.body, {
    resolveNote: (target) => resolveNote(target, note.path),
    resolveAttachment: (target) => resolveAttachment(target, note.path),
  });
  const drawer = drawers.find((d) => d.id === note.drawer);
  const color = drawerColor(drawers.map((d) => d.id), note.drawer);
  const crumbs = note.folder ? note.folder.split('/') : [];

  return (
    <main className={styles.page}>
      <nav aria-label={t.note.pathLabel} className={styles.crumbs}>
        <Link href={folderHref('')}>{t.sections.drawer}</Link>
        {crumbs.map((name, i) => (
          <span key={i}>
            <span aria-hidden="true"> › </span>
            <Link href={folderHref(crumbs.slice(0, i + 1).join('/'))}>{name}</Link>
          </span>
        ))}
      </nav>

      <div className={styles.layout}>
        <article className={styles.card} style={{ borderTopColor: color }}>
          <div className={styles.margin} aria-hidden="true" />
          <div className={styles.meta}>
            <span>{drawer ? `${drawer.key} · ${note.folder}` : note.folder || '/'}</span>
            <span>{t.note.meta(note.words, formatDate(note.modifiedAt, t.dates.fullDay, t.locale))}</span>
          </div>
          <h1 className={`grotesk ${styles.title}`}>{note.title}</h1>
          {note.tags.length > 0 && (
            <div className={styles.tags}>
              {note.tags.map((t) => (
                <span key={t} className={styles.tag}>
                  #{t}
                </span>
              ))}
            </div>
          )}
          <EditableNote path={note.path}>
            <NoteBody markdown={markdown} strictLineBreaks={settings.strictLineBreaks} missingLinkTitle={t.note.missingLink} />
          </EditableNote>
        </article>

        <aside className={styles.aside}>
          <a className={`grotesk ${styles.outlineButton}`} href={obsidianOpenUri(settings.vaultDir, note.path)}>
            {t.note.openInObsidian}
          </a>
          <Link className={`grotesk ${styles.outlineButton}`} href={corkboardHref(note.path)}>
            {t.note.seeOnCorkboard}
          </Link>
          <section>
            <h2 className={styles.label}>{t.note.backlinks(note.backlinks.length)}</h2>
            {note.backlinks.length === 0 ? (
              <p className={styles.small}>{t.note.noBacklinks}</p>
            ) : (
              <ul className={styles.refList}>
                {note.backlinks.map((n) => (
                  <li key={n.path}>
                    <Link href={noteHref(n.path)}>{n.title}</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {note.outgoing.length > 0 && (
            <section>
              <h2 className={styles.label}>{t.note.outgoing}</h2>
              <ul className={styles.chips}>
                {note.outgoing.map((n) => (
                  <li key={n.path}>
                    <Link href={noteHref(n.path)}>→ {n.title}</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {note.unresolved.length > 0 && (
            <section>
              <h2 className={styles.label}>{t.note.unresolved}</h2>
              <ul className={styles.chips}>
                {note.unresolved.map((t) => (
                  <li key={t} className={styles.missing}>
                    {t}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {settings.semanticSearch && (
            <section className={styles.kraft}>
              <h2 className={`grotesk ${styles.kraftTitle}`}>{t.note.neighbours}</h2>
              <p className={styles.small}>{t.note.neighboursHint}</p>
              <Suspense fallback={<p className={styles.small}>{t.note.neighboursLoading}</p>}>
                <Neighbours note={note} />
              </Suspense>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
