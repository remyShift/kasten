import type Database from 'better-sqlite3';
import { editableBody, type EditableBody } from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError, readForEdit } from '@/authoring/writer';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
import type { VaultSettings } from '@/settings/settings';
import { createLinkResolver } from '@/vault-index/link-resolver';
import type { BoardView, CardView } from './projects-data';

export interface TaskPeekView {
  card: CardView;
  /** The body to edit and its version (ADR 0015), null when the note is not text the editor can keep intact. */
  body: EditableBody | null;
  /** The body as markdown to render, its wikilinks turned into the site's links. */
  markdown: string | null;
}

/** What the index holds that the panel needs. */
interface PeekIndex {
  db: Database.Database;
  settings: VaultSettings;
  attachments: string[];
}

/** The task a board's panel shows, or null when the path is not a task of this board. */
export async function taskPeekView(index: PeekIndex, board: BoardView, path: string): Promise<TaskPeekView | null> {
  const card = board.columns.flatMap((column) => column.cards).find((candidate) => candidate.path === path);
  if (!card) return null;
  const body = await readBody(index.settings.vaultDir, path);
  return { card, body, markdown: body ? linkedMarkdown(index, path, body.body) : null };
}

async function readBody(vaultDir: string, path: string): Promise<EditableBody | null> {
  try {
    return editableBody((await readForEdit(vaultDir, path)).body);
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
