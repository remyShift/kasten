import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { folderFromSegments, folderHref } from '@/shared/routes';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { drawerStats } from '@/vault-index/graph-queries';
import { getIndex } from '@/vault-index/index-service';
import { folderView } from './drawer-data';
import { FolderContents } from './FolderContents';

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

      <FolderContents view={view} folderHrefOf={folderHref} drawerIds={ids} copy={t.drawer} />
    </main>
  );
}
