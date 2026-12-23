import { FolderContents } from '@/features/drawer/FolderContents';
import type { VaultLinks } from '@/features/shell/link';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import type { PinnedView } from './pinned-view';

interface PinnedFolderProps {
  view: PinnedView;
  /** A folder opens in the tab. */
  links: VaultLinks;
  messages: Pick<SharedMessages, 'drawer' | 'pinned'>;
}

/** A drawer of the tab's folder (ADR 0031): its notes and subfolders, nothing above it. Drawn by the site and by the Obsidian plugin (ADR 0045). */
export function PinnedFolder({ view, links, messages }: PinnedFolderProps) {
  const { label, folder, breadcrumb, contents, drawerIds } = view;
  return (
    <main className="mx-auto flex max-w-page flex-col gap-6 px-gutter pt-6 pb-16 max-md:px-4">
      <header className="flex flex-col gap-1.5">
        <p className="eyebrow tracking-wide wrap-anywhere">{messages.pinned.folder(folder)}</p>
        <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter wrap-anywhere">{label}</h1>
      </header>
      {breadcrumb.length > 0 && <Breadcrumb view={view} links={links} messages={messages} />}
      {contents ? (
        <FolderContents view={contents} links={links} drawerIds={drawerIds} copy={messages.drawer} />
      ) : (
        <p className="card px-5 py-4">{messages.pinned.empty(folder)}</p>
      )}
    </main>
  );
}

function Breadcrumb({ view: { breadcrumb, folder }, links: { Link, folderHref }, messages }: PinnedFolderProps) {
  return (
    <nav aria-label={messages.drawer.pathLabel} className="text-14 [&_a[aria-current=page]]:font-bold">
      {breadcrumb.map((crumb, at) => (
        <span key={crumb.folder}>
          {at > 0 && <span aria-hidden="true"> › </span>}
          <Link href={folderHref(crumb.folder)} aria-current={crumb.folder === folder ? 'page' : undefined}>
            {crumb.name}
          </Link>
        </span>
      ))}
    </nav>
  );
}
