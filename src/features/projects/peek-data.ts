import { pluck, type Database } from '@/vault-index/sqlite';
import { editableBody } from '@/authoring/body-version';
import type { EditableBody } from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError } from '@/authoring/vault-access';
import { readForEdit, type TrashOption } from '@/authoring/writer';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
import { readTrashOption } from '@/settings/obsidian-settings';
import type { VaultSettings } from '@/settings/settings';
import { createLinkResolver } from '@/vault-index/link-resolver';
import type { ProjectNote } from '@/vault-index/projects';
import type { BoardView, CardView } from './projects-data';

interface PeekBody {
  /** Null when the note is not text the editor can keep intact (ADR 0015). */
  body: EditableBody | null;
  markdown: string | null;
}

/** ADR 0019: `trash` is where Obsidian sends a deleted note. */
export interface TaskDeletion {
  version: string;
  trash: TrashOption;
}

export type PeekView =
  | ({ kind: 'task'; card: CardView; deletion: TaskDeletion | null } & PeekBody)
  | ({ kind: 'note'; note: ProjectNote; projectNote: boolean } & PeekBody);

interface PeekIndex {
  db: Database;
  settings: VaultSettings;
  attachments: string[];
}

export async function peekView(index: PeekIndex, board: BoardView, path: string): Promise<PeekView | null> {
  const card = board.columns.flatMap((column) => column.cards).find((candidate) => candidate.path === path);
  const other = board.notes.find((candidate) => candidate.path === path);
  if (!card && !other) return null;
  const note = await readNote(index.settings.vaultDir, path);
  const body = note ? editableBody(note.body) : null;
  const read = { body, markdown: body ? linkedMarkdown(index, path, body.body) : null };
  if (card) return { kind: 'task', card, ...read, deletion: note && (await deletionOf(index.settings, note.version)) };
  return { kind: 'note', note: other!, projectNote: path === `${board.folder}/${board.name}.md`, ...read };
}

/** A task is deleted only from the version the panel shows: one not read as text offers no deletion. */
async function deletionOf(settings: VaultSettings, version: string): Promise<TaskDeletion> {
  return { version, trash: await readTrashOption(settings.vaultDir) };
}

async function readNote(vaultDir: string, path: string): Promise<{ body: string; version: string } | null> {
  try {
    return await readForEdit(vaultDir, path);
  } catch (error) {
    // Not UTF-8 text, or gone since the board was read: the panel shows the properties alone.
    if (error instanceof NoteEncodingError || error instanceof NoteNotFoundError) return null;
    throw error;
  }
}

function linkedMarkdown(index: PeekIndex, path: string, body: string): string {
  const resolveNote = createLinkResolver(pluck(index.db.prepare('SELECT path FROM notes')).all() as string[]);
  const resolveAttachment = createLinkResolver(index.attachments);
  return wikilinksToMarkdown(body, {
    resolveNote: (target) => resolveNote(target, path),
    resolveAttachment: (target) => resolveAttachment(target, path),
  });
}
