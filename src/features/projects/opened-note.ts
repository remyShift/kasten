import type { ProjectNote } from '@/vault-index/projects';
import type { BoardView, CardView } from './projects-data';

/** What the panel of a project opens: one of its tasks, or one of its other notes. */
export type OpenedNote = { kind: 'task'; card: CardView } | { kind: 'note'; note: ProjectNote; projectNote: boolean };

/** Null for a note the project does not show, another project's included. */
export function openedNote(board: BoardView, path: string): OpenedNote | null {
  const card = board.columns.flatMap((column) => column.cards).find((candidate) => candidate.path === path);
  if (card) return { kind: 'task', card };
  const note = board.notes.find((candidate) => candidate.path === path);
  return note ? { kind: 'note', note, projectNote: path === `${board.folder}/${board.name}.md` } : null;
}
