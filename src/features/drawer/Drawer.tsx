import type { VaultLinks } from '@/features/shell/link';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import type { DrawerView } from './drawer-data';
import { FolderContents } from './FolderContents';

export interface DrawerProps {
  view: DrawerView;
  links: VaultLinks;
  copy: SharedMessages['drawer'];
}

/** The drawers and what the open one holds, drawn from what it is given: by the site and by the Obsidian plugin (ADR 0044). */
export function Drawer({ view, links, copy }: DrawerProps) {
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <Drawers view={view} links={links} copy={copy} />
      {view.breadcrumb.length > 0 && <Breadcrumb view={view} links={links} copy={copy} />}
      <FolderContents view={view} links={links} drawerIds={view.drawerIds} copy={copy} />
    </main>
  );
}

const TAB = 'folder-tab flex items-baseline gap-1.5';

function Drawers({ view, links: { Link, folderHref }, copy }: DrawerProps) {
  return (
    <nav aria-label={copy.drawersLabel} className="flex flex-wrap items-end gap-1.5 border-b-2 border-line">
      <Link href={folderHref('')} aria-current={view.folder === '' ? 'page' : undefined} className={TAB}>
        {copy.root}
      </Link>
      {view.tabs.map((tab) => (
        <Link
          key={tab.folder}
          href={folderHref(tab.folder)}
          aria-current={tab.current ? 'page' : undefined}
          className={TAB}
          style={{ borderTopColor: tab.color }}
        >
          <span>{tab.key}</span> <span className="font-medium">{tab.label}</span>{' '}
          <span className="font-typewriter text-12 font-normal text-muted">{tab.notes}</span>
        </Link>
      ))}
    </nav>
  );
}

function Breadcrumb({ view, links: { Link, folderHref }, copy }: DrawerProps) {
  return (
    <nav aria-label={copy.pathLabel} className="mt-3.5 text-14 [&_a[aria-current=page]]:font-bold">
      {view.breadcrumb.map((crumb, at) => (
        <span key={crumb.folder}>
          {at > 0 && <span aria-hidden="true"> › </span>}
          <Link href={folderHref(crumb.folder)} aria-current={crumb.folder === view.folder ? 'page' : undefined}>
            {crumb.name}
          </Link>
        </span>
      ))}
    </nav>
  );
}
