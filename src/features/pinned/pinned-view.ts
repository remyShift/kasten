import { folderView, isInside, type FolderView } from '@/features/drawer/drawer-data';
import type { PinnedProject } from '@/settings/settings';
import type { Drawer } from '@/vault-index/drawers';
import type { Database } from '@/vault-index/sqlite';

export interface PinnedView {
  label: string;
  /** The folder shown: the tab's own, or one under it. */
  folder: string;
  /** Down from the tab to the folder shown; empty at the tab's own folder. */
  breadcrumb: { name: string; folder: string }[];
  /** Null while the tab's own folder holds no note. */
  contents: FolderView | null;
  /** Their order gives their colour. */
  drawerIds: string[];
}

/** A pinned tab open on one folder, or null when that folder is not under the tab's, or holds no note (ADR 0031). */
export function pinnedView(
  { db, drawers }: { db: Database; drawers: Drawer[] },
  tab: PinnedProject,
  folder: string,
): PinnedView | null {
  if (!isInside(folder, tab.folder)) return null;
  const contents = folderView(db, folder);
  // The tab's own folder may hold no note yet; a folder under it that holds none is not there.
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
