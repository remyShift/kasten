import { pluck, type Database } from '@/vault-index/sqlite';
import { editableBody } from '@/authoring/body-change';
import { bodyVersion } from '@/authoring/body-version';
import type { EditableBody } from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError } from '@/authoring/vault-access';
import { readForEdit, type TrashOption } from '@/authoring/writer';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
import { readTrashOption } from '@/settings/obsidian-settings';
import type { VaultSettings } from '@/settings/settings';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { openedNote, type OpenedNote } from './opened-note';
import type { BoardView } from './projects-data';

export interface PeekView {
  opened: OpenedNote;
  /** Null when the note is not text the editor can keep intact (ADR 0015). */
  body: EditableBody | null;
  markdown: string | null;
  /** Null for a note that is not a task, or not read as text: neither is deleted here. */
  deletion: TaskDeletion | null;
}

/** ADR 0019: `trash` is where Obsidian sends a deleted note. */
export interface TaskDeletion {
  version: string;
  trash: TrashOption;
}

interface PeekIndex {
  db: Database;
  settings: VaultSettings;
  attachments: string[];
}

export async function peekView(index: PeekIndex, board: BoardView, path: string): Promise<PeekView | null> {
  const opened = openedNote(board, path);
  if (!opened) return null;
  const note = await readNote(index.settings.vaultDir, path);
  const body = note ? editableBody(note.body, bodyVersion) : null;
  return {
    opened,
    body,
    markdown: body ? linkedMarkdown(index, path, body.body) : null,
    deletion: opened.kind === 'task' && note ? await deletionOf(index.settings, note.version) : null,
  };
}

/** A task is deleted only from the version the panel shows. */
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
