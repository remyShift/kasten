import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { FolderContents } from '@/features/drawer/FolderContents';
import { folderView } from '@/features/drawer/drawer-data';
import { getMessages } from '@/shared/i18n/server';
import { noteHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { findPinnedTab, pinnedBreadcrumb, pinnedFolder, pinnedHref } from './pinned-data';

/** A drawer of the tab's folder (ADR 0031): its notes and subfolders, nothing above it. */
export async function PinnedPage({ slug, segments }: { slug: string; segments: string[] | undefined }) {
  const messages = await getMessages();
  await connection();
  const { db, settings, drawers } = getIndex();
  const tab = findPinnedTab(settings, slug);
  const folder = tab && pinnedFolder(tab, segments);
  if (!tab || !folder) notFound();
  const view = folderView(db, folder);
  // The tab's own folder may hold no note yet; a folder under it that holds none is not there.
  if (!view && folder !== tab.folder) notFound();

  return (
    <main className="mx-auto flex max-w-page flex-col gap-6 px-gutter pt-6 pb-16 max-md:px-4">
      <header className="flex flex-col gap-1.5">
        <p className="eyebrow tracking-wide wrap-anywhere">{messages.pinned.folder(folder)}</p>
        <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter wrap-anywhere">{tab.label}</h1>
      </header>
      <Breadcrumb crumbs={pinnedBreadcrumb(tab, folder)} label={messages.drawer.pathLabel} />
      {view ? (
        <FolderContents
          view={view}
          links={{ Link, noteHref, folderHref: (below) => pinnedHref(tab, below) }}
          drawerIds={drawers.map((drawer) => drawer.id)}
          copy={messages.drawer}
        />
      ) : (
        <p className="card px-5 py-4">{messages.pinned.empty(tab.folder)}</p>
      )}
    </main>
  );
}

/** Down from the tab to the folder shown; none at the tab's own folder. */
function Breadcrumb({ crumbs, label }: { crumbs: { name: string; href: string }[]; label: string }) {
  if (crumbs.length === 0) return null;
  return (
    <nav aria-label={label} className="text-14 [&_a[aria-current=page]]:font-bold">
      {crumbs.map((crumb, at) => (
        <span key={crumb.href}>
          {at > 0 && <span aria-hidden="true"> › </span>}
          <Link href={crumb.href} aria-current={at === crumbs.length - 1 ? 'page' : undefined}>
            {crumb.name}
          </Link>
        </span>
      ))}
    </nav>
  );
}
