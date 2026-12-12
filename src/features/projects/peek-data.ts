import type Database from 'better-sqlite3';
import { editableBody, type EditableBody } from '@/authoring/properties';
import { NoteEncodingError, NoteNotFoundError, readForEdit } from '@/authoring/writer';
import { wikilinksToMarkdown } from '@/features/note/wikilink-markdown';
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

/** What a board's panel shows: one of its tasks, or another note of its project. */
export type PeekView =
  | ({ kind: 'task'; card: CardView } & PeekBody)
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
  const note = board.notes.find((candidate) => candidate.path === path);
  if (!card && !note) return null;
  const body = await readBody(index.settings.vaultDir, path);
  const read = { body, markdown: body ? linkedMarkdown(index, path, body.body) : null };
  if (card) return { kind: 'task', card, ...read };
  return { kind: 'note', note: note!, projectNote: path === `${board.folder}/${board.name}.md`, ...read };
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
