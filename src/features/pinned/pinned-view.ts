import { folderView, isInside, type FolderView } from '@/features/drawer/drawer-data';
import type { PinnedProject } from '@/settings/settings';
import type { Drawer } from '@/vault-index/drawers';
import type { Database } from '@/vault-index/sqlite';

export interface PinnedView {
  label: string;
  folder: string;
  breadcrumb: { name: string; folder: string }[];
  contents: FolderView | null;
  drawerIds: string[];
}

export function pinnedView(
  { db, drawers }: { db: Database; drawers: Drawer[] },
  tab: PinnedProject,
  folder: string,
): PinnedView | null {
  if (!isInside(folder, tab.folder)) return null;
  const contents = folderView(db, folder);
  if (!contents && folder !== tab.folder) return null;
  return {
    ...{ label: tab.label, folder, contents },
    breadcrumb: breadcrumb(tab, folder),
    drawerIds: drawers.map((drawer) => drawer.id),
  };
}

function breadcrumb(tab: PinnedProject, folder: string): PinnedView['breadcrumb'] {
  if (folder === tab.folder) return [];
  const names = folder.slice(tab.folder.length + 1).split('/');
  return [
    { name: tab.label, folder: tab.folder },
    ...names.map((name, at) => ({ name, folder: `${tab.folder}/${names.slice(0, at + 1).join('/')}` })),
  ];
}
