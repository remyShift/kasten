import type Database from 'better-sqlite3';
import { editableBody, type EditableBody } from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError, readForEdit, type TrashOption } from '@/authoring/writer';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
import { readTrashOption } from '@/settings/obsidian-settings';
import type { VaultSettings } from '@/settings/settings';
import { createLinkResolver } from '@/vault-index/link-resolver';
import type { ProjectNote } from '@/vault-index/projects';
import type { BoardView, CardView } from './projects-data';

/** The body of the note a panel shows, to edit and to render. */
interface PeekBody {
  /** The body to edit and its version (ADR 0015), null when the note is not text the editor can keep intact. */
  body: EditableBody | null;
  /** The body as markdown to render, its wikilinks turned into the site's links. */
  markdown: string | null;
}

/** What deleting a task needs (ADR 0019): the note's version as read, and where Obsidian sends a deleted note. */
export interface TaskDeletion {
  version: string;
  trash: TrashOption;
}

/** What a board's panel shows: one of its tasks, or another note of its project. */
export type PeekView =
  | ({ kind: 'task'; card: CardView; deletion: TaskDeletion | null } & PeekBody)
  | ({ kind: 'note'; note: ProjectNote; projectNote: boolean } & PeekBody);

/** What the index holds that the panel needs. */
interface PeekIndex {
  db: Database.Database;
  settings: VaultSettings;
  attachments: string[];
}

/** The task or note of this project a board's panel shows, or null when the path is neither. */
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

/** The note as read for the editor, with its version; null when it is not text or is gone. */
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
  const resolveNote = createLinkResolver(index.db.prepare('SELECT path FROM notes').pluck().all() as string[]);
  const resolveAttachment = createLinkResolver(index.attachments);
  return wikilinksToMarkdown(body, {
    resolveNote: (target) => resolveNote(target, path),
    resolveAttachment: (target) => resolveAttachment(target, path),
  });
}
