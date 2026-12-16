import { basename } from 'node:path';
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
import { TagStamps } from './TagStamps';
import { noteView, type NoteView } from './note-data';
import { TickableCheckboxes } from './TickableCheckboxes';
import { wikilinksToMarkdown } from './wikilink-markdown';
import { pluck, selectAll } from '@/vault-index/sqlite';

async function Neighbours({ note }: { note: NoteView }) {
  const t = await getMessages();
  const { db, settings } = getIndex();
  const linked = new Set([...note.backlinks, ...note.outgoing].map((n) => n.path));
  const paths = await findNeighbours(configuredSemanticSearch(settings, db), note, linked, 3);
  if (paths.length === 0) return <p className="mt-1.5 text-13">{t.note.noNeighbours}</p>;
  const titles = selectAll<{ path: string; title: string }>(
    db.prepare(`SELECT path, title FROM notes WHERE path IN (${paths.map(() => '?').join(',')})`),
    ...paths,
  );
  const byPath = new Map(titles.map((t) => [t.path, t.title]));
  return (
    <ul className="mt-2.5 *:-mt-px">
      {paths.map((p) => (
        <li key={p}>
          <Link href={noteHref(p)} className="ref-link">
            {byPath.get(p) ?? p}
          </Link>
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

  const allPaths = pluck(db.prepare('SELECT path FROM notes')).all() as string[];
  const resolveNote = createLinkResolver(allPaths);
  const resolveAttachment = createLinkResolver(attachments);
  const markdown = wikilinksToMarkdown(note.body, {
    resolveNote: (target) => resolveNote(target, note.path),
    resolveAttachment: (target) => resolveAttachment(target, note.path),
  });
  const drawer = drawers.find((d) => d.id === note.drawer);
  const color = drawerColor(
    drawers.map((d) => d.id),
    note.drawer,
  );
  const crumbs = note.folder ? note.folder.split('/') : [];
  const obsidianHref = obsidianOpenUri(basename(settings.vaultDir), note.path);

  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <nav aria-label={t.note.pathLabel} className="text-14 text-muted [&_a]:text-ink">
        <Link href={folderHref('')}>{t.sections.drawer}</Link>
        {crumbs.map((name, i) => (
          <span key={i}>
            <span aria-hidden="true"> › </span>
            <Link href={folderHref(crumbs.slice(0, i + 1).join('/'))}>{name}</Link>
          </span>
        ))}
      </nav>

      <div className="mt-4.5 grid grid-cols-[minmax(0,1fr)_300px] items-start gap-8 max-xl:grid-cols-1">
        <article
          className="paper ruled margin-rule min-w-0 border-t-8 bg-position-[0_14px] pt-3.5 pr-9 pb-10 pl-19 max-md:pr-4.5 max-md:pb-8 max-md:pl-10 max-md:[--margin-rule:24px]"
          style={{ borderTopColor: color }}
        >
          <div className="flex flex-wrap justify-between gap-1.5 text-13 leading-rule text-muted">
            <span>{drawer ? `${drawer.key} · ${note.folder}` : note.folder || '/'}</span>
            <span>{t.note.meta(note.words, formatDate(note.modifiedAt, t.dates.fullDay, t.locale))}</span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 max-md:grid-cols-1">
            <h1 className="font-grotesk text-48 leading-16 font-bold tracking-tighter wrap-anywhere">{note.title}</h1>
            {/* A note outside every drawer has the line's grey, too pale for ink: it takes the stamp's red. */}
            <TagStamps tags={note.tags} color={drawer ? color : 'var(--color-stamp)'} />
          </div>
          <EditableNote path={note.path}>
            <TickableCheckboxes path={note.path} version={note.version}>
              <NoteBody
                markdown={markdown}
                strictLineBreaks={settings.strictLineBreaks}
                missingLinkTitle={t.note.missingLink}
                dataview={{ text: t.note.dataview, jsKeyword: settings.dataviewJsKeyword, obsidianHref }}
              />
            </TickableCheckboxes>
          </EditableNote>
        </article>

        <aside className="flex flex-col gap-5.5">
          <a className="btn px-3.5 hover:bg-card" href={obsidianHref}>
            {t.note.openInObsidian}
          </a>
          <Link className="btn px-3.5 hover:bg-card" href={corkboardHref(note.path)}>
            {t.note.seeOnCorkboard}
          </Link>
          <section>
            <h2 className="eyebrow">{t.note.backlinks(note.backlinks.length)}</h2>
            {note.backlinks.length === 0 ? (
              <p className="mt-1.5 text-13 text-muted">{t.note.noBacklinks}</p>
            ) : (
              <ul className="mt-2.5 *:-mt-px">
                {note.backlinks.map((n) => (
                  <li key={n.path}>
                    <Link href={noteHref(n.path)} className="ref-link">
                      {n.title}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {note.outgoing.length > 0 && (
            <section>
              <h2 className="eyebrow">{t.note.outgoing}</h2>
              <ul className="mt-2.5 flex flex-wrap gap-1.5 *:text-13">
                {note.outgoing.map((n) => (
                  <li key={n.path}>
                    <Link href={noteHref(n.path)} className="inline-block border border-line bg-card px-2.25 py-1">
                      → {n.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {note.unresolved.length > 0 && (
            <section>
              <h2 className="eyebrow">{t.note.unresolved}</h2>
              <ul className="mt-2.5 flex flex-wrap gap-1.5 *:text-13">
                {note.unresolved.map((t) => (
                  <li key={t} className="cursor-help text-muted underline decoration-dashed">
                    {t}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {settings.semanticSearch && (
            <section className="kraft px-4.5 py-4">
              <h2 className="font-grotesk text-14 font-bold tracking-wider">{t.note.neighbours}</h2>
              <p className="mt-1.5 text-13">{t.note.neighboursHint}</p>
              <Suspense fallback={<p className="mt-1.5 text-13">{t.note.neighboursLoading}</p>}>
                <Neighbours note={note} />
              </Suspense>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
