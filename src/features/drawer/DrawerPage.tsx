import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { folderFromSegments, folderHref, noteHref } from '@/shared/routes';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { drawerStats } from '@/vault-index/graph-queries';
import { getIndex } from '@/vault-index/index-service';
import { folderView } from './drawer-data';

export async function DrawerPage({ segments }: { segments: string[] | undefined }) {
  const t = await getMessages();
  await connection();
  const { db, drawers } = getIndex();
  const folder = folderFromSegments(segments);
  const view = folderView(db, folder);
  if (!view) notFound();

  const ids = drawers.map((d) => d.id);
  const counts = new Map(drawerStats(db).map((s) => [s.drawer, s.notes]));
  const current = drawers.find((d) => folder === d.folder || folder.startsWith(`${d.folder}/`));

  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <nav aria-label={t.drawer.drawersLabel} className="flex flex-wrap items-end gap-1.5 border-b-2 border-line">
        <Link
          href={folderHref('')}
          aria-current={folder === '' ? 'page' : undefined}
          className="flex items-baseline gap-1.5 border border-t-5 border-b-0 border-line bg-desk px-3.5 pt-2.25 pb-1.75 font-grotesk text-14 font-bold hover:bg-card hover:no-underline aria-[current=page]:bg-card aria-[current=page]:pt-3.25"
        >
          {t.drawer.root}
        </Link>
        {drawers.map((d) => (
          <Link
            key={d.id}
            href={folderHref(d.folder)}
            aria-current={current?.id === d.id ? 'page' : undefined}
            className="flex items-baseline gap-1.5 border border-t-5 border-b-0 border-line bg-desk px-3.5 pt-2.25 pb-1.75 font-grotesk text-14 font-bold hover:bg-card hover:no-underline aria-[current=page]:bg-card aria-[current=page]:pt-3.25"
            style={{ borderTopColor: drawerColor(ids, d.id) }}
          >
            <span>{d.key}</span> <span className="font-medium">{d.label}</span>{' '}
            <span className="font-typewriter text-12 font-normal text-muted">{counts.get(d.id) ?? 0}</span>
          </Link>
        ))}
      </nav>

      {view.breadcrumb.length > 0 && (
        <nav aria-label={t.note.pathLabel} className="mt-3.5 text-14 [&_a[aria-current=page]]:font-bold">
          {view.breadcrumb.map((c, i) => (
            <span key={c.folder}>
              {i > 0 && <span aria-hidden="true"> › </span>}
              <Link href={folderHref(c.folder)} aria-current={c.folder === folder ? 'page' : undefined}>
                {c.name}
              </Link>
            </span>
          ))}
        </nav>
      )}

      <div className="mt-5.5 grid grid-cols-[minmax(240px,320px)_minmax(0,1fr)] items-start gap-8 *:only:col-span-full max-md:grid-cols-1">
        {view.subfolders.length > 0 && (
          <section>
            <h2 className="eyebrow">{t.drawer.subfolders}</h2>
            <ul className="mt-2.5 flex flex-col gap-1.5">
              {view.subfolders.map((f) => (
                <li key={f.folder}>
                  <Link
                    href={folderHref(f.folder)}
                    className="kraft flex items-baseline justify-between gap-2.5 px-3 py-2.5 font-bold shadow-dense hover:no-underline hover:shadow-dense-lift hover:brightness-103"
                  >
                    <span className="font-grotesk">{f.name}</span>
                    <span className="font-typewriter text-12 font-normal text-muted">{t.drawer.notes(f.notes)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="eyebrow">{t.drawer.notes(view.notes.length).toUpperCase()}</h2>
          {view.notes.length === 0 ? (
            <p className="my-3.5 text-14 text-muted">{t.drawer.empty}</p>
          ) : (
            <ul className="mt-2.5 columns-[280px] gap-x-4 *:-mt-px *:break-inside-avoid">
              {view.notes.map((n) => (
                <li key={n.path}>
                  <Link
                    href={noteHref(n.path)}
                    className="block min-h-8.5 border border-l-4 border-line bg-card px-3 py-1.75 text-14 shadow-dense hover:translate-x-1.5 hover:no-underline hover:shadow-dense-lift"
                    style={{ borderLeftColor: drawerColor(ids, n.drawer) }}
                  >
                    {n.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
