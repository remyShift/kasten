import type { ProjectNote } from '@/vault-index/projects';
import type { BoardView, CardView } from './projects-data';

export type OpenedNote = { kind: 'task'; card: CardView } | { kind: 'note'; note: ProjectNote; projectNote: boolean };

export function openedNote(board: BoardView, path: string): OpenedNote | null {
  const card = board.columns.flatMap((column) => column.cards).find((candidate) => candidate.path === path);
  if (card) return { kind: 'task', card };
  const note = board.notes.find((candidate) => candidate.path === path);
  return note ? { kind: 'note', note, projectNote: path === `${board.folder}/${board.name}.md` } : null;
}
