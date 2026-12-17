import type { VaultSettings } from '@/settings/settings';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { findProjectsFolder, projectBoard, type ProjectBoard } from '@/vault-index/projects';
import { pluck, type Database } from '@/vault-index/sqlite';
import type { ProjectRef } from './projects';

export interface FoundProject {
  ref: ProjectRef;
  board: ProjectBoard;
}

/** The project of this name, in the index its caller gives (ADR 0040); null when the index holds none. */
export function findProject(
  { db, settings }: { db: Database; settings: VaultSettings },
  name: string,
): FoundProject | null {
  const root = findProjectsFolder(db, settings);
  if (!root || !name || name.includes('/') || name.startsWith('.')) return null;
  const board = projectBoard(db, settings, `${root}/${name}`);
  if (!board) return null;
  const { project, properties, tasks, notes } = board;
  const resolve = createLinkResolver(pluck(db.prepare('SELECT path FROM notes')).all() as string[]);
  return {
    ref: {
      name: project.name,
      folder: project.folder,
      root,
      properties,
      findNote: (target) => resolve(target, project.folder),
      notes: [...tasks, ...notes].map((note) => note.path),
    },
    board,
  };
}
