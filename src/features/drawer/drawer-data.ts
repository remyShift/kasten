import { pluck, type Database, selectAll } from '@/vault-index/sqlite';
import type { NoteRef } from '@/vault-index/graph-queries';

export interface FolderView {
  /** Vault-relative folder, '' for the vault root. */
  folder: string;
  breadcrumb: { name: string; folder: string }[];
  /** Drawer of the folder's own notes, null at the root or outside every drawer. */
  drawer: string | null;
  subfolders: { name: string; folder: string; notes: number }[];
  notes: NoteRef[];
}

const isInside = (folder: string, parent: string) =>
  parent === '' || folder === parent || folder.startsWith(`${parent}/`);

/** One folder of the vault as seen from the index, or null when no note lives in or under it. */
export function folderView(db: Database, folder: string): FolderView | null {
  const counts = selectAll<{
    folder: string;
    notes: number;
  }>(db.prepare('SELECT folder, COUNT(*) AS notes FROM notes GROUP BY folder'));
  const inside = counts.filter((c) => isInside(c.folder, folder));
  if (folder !== '' && inside.length === 0) return null;

  const children = new Map<string, number>();
  for (const c of inside) {
    if (c.folder === folder) continue;
    const rest = folder === '' ? c.folder : c.folder.slice(folder.length + 1);
    const [name = ''] = rest.split('/');
    children.set(name, (children.get(name) ?? 0) + c.notes);
  }

  const notes = selectAll<NoteRef>(
    db.prepare('SELECT path, title, drawer FROM notes WHERE folder = ? ORDER BY title COLLATE NOCASE'),
    folder,
  );
  const drawer =
    folder === ''
      ? null
      : ((pluck(db.prepare("SELECT drawer FROM notes WHERE folder = ? OR folder LIKE ? ESCAPE '\\' LIMIT 1")).get(
          folder,
          `${folder.replace(/[\\%_]/g, '\\$&')}/%`,
        ) as string | null) ?? null);
  const parts = folder === '' ? [] : folder.split('/');

  return {
    folder,
    breadcrumb: parts.map((name, i) => ({ name, folder: parts.slice(0, i + 1).join('/') })),
    drawer,
    subfolders: [...children]
      .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
      .map(([name, notes]) => ({ name, folder: folder === '' ? name : `${folder}/${name}`, notes })),
    notes,
  };
}
