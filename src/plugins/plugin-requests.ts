import { z } from 'zod';
import {
  PropertyConflictError,
  PropertyWriteError,
  UnexpectedChangeError,
  UnreadablePropertiesError,
  bodyOf,
  updateTask,
  type PropertyChanges,
  type TaskUpdate,
} from '@/authoring/properties';
import {
  InvalidNotePathError,
  NoteConflictError,
  NoteEncodingError,
  NoteNotFoundError,
  readForEdit,
} from '@/authoring/writer';
import type { VaultSettings } from '@/settings/settings';
import { vaultSegments } from '@/shared/vault-path';
import { readProperties, type Properties } from '@/vault-index/frontmatter';
import { defaultColumns, folderBoard } from '@/vault-index/projects';
import { selectAll, selectOne, type Database } from '@/vault-index/sqlite';

/**
 * The requests a plugin sends through its port (ADR 0031), answered for its folder alone: the server
 * holds the scope, whatever the frame sends.
 */

const MAX_LIST_ITEMS = 500;
const MAX_CHANGED_PROPERTIES = 50;

const key = z.string().regex(/^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u);
const scalar = z.union([z.string(), z.number().finite(), z.boolean()]);
const value = z.union([scalar, z.array(scalar).max(MAX_LIST_ITEMS), z.null()]);
const changes = z.record(key, value).refine((changed) => Object.keys(changed).length <= MAX_CHANGED_PROPERTIES);
const expected = z.record(key, z.json()).refine((seen) => Object.keys(seen).length <= MAX_CHANGED_PROPERTIES);

const requestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('listNotes') }),
  z.object({ type: z.literal('readNote'), path: z.string() }),
  z.object({ type: z.literal('setProperties'), path: z.string(), set: changes, expect: expected }),
]);

export type PluginRequest = z.infer<typeof requestSchema>;

export interface PluginAnswer {
  status: number;
  body: unknown;
}

export interface PluginNote {
  path: string;
  title: string;
  properties: Properties;
  /** Milliseconds since the epoch: the plugin dates it in the reader's own time zone. */
  modified: number;
}

interface Index {
  db: Database;
  settings: VaultSettings;
}

const NOT_IN_FOLDER: PluginAnswer = { status: 404, body: { error: 'not a note of the plugin folder' } };

export async function answerPluginRequest(index: Index, folder: string, raw: unknown): Promise<PluginAnswer> {
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return { status: 400, body: { error: 'invalid plugin request' } };
  const request = parsed.data;
  if (request.type === 'listNotes') return { status: 200, body: listNotes(index, folder) };
  if (!isNoteOfFolder(index.db, folder, request.path)) return NOT_IN_FOLDER;
  if (request.type === 'readNote') return readNote(index.settings.vaultDir, request.path);
  return setProperties(index.settings.vaultDir, request.path, {
    set: request.set,
    expect: request.expect as PropertyChanges,
  });
}

function listNotes({ db, settings }: Index, folder: string): { notes: PluginNote[]; statuses: string[] } {
  const escaped = folder.replace(/[\\%_]/g, '\\$&');
  const candidates = selectAll<{ path: string; folder: string; title: string; properties: string; mtime_ms: number }>(
    db.prepare(
      "SELECT path, folder, title, properties, mtime_ms FROM notes WHERE folder = ? OR folder LIKE ? ESCAPE '\\' ORDER BY path",
    ),
    folder,
    `${escaped}/%`,
  );
  // LIKE ignores ASCII case: `Jobs/%` also matches `jobs/`, a folder the plugin was never given.
  const rows = candidates.filter((row) => row.folder === folder || row.folder.startsWith(`${folder}/`));
  const statuses =
    folderBoard(db, settings, folder)?.statuses ?? settings.projects.columns ?? defaultColumns(settings.locale);
  return {
    notes: rows.map((row) => ({
      path: row.path,
      title: row.title,
      properties: JSON.parse(row.properties) as Properties,
      modified: row.mtime_ms,
    })),
    statuses,
  };
}

/** The index never holds a symlink, so a note it holds cannot lead a read or a write outside the vault (ADR 0012). */
function isNoteOfFolder(db: Database, folder: string, path: string): boolean {
  const normalized = path.normalize('NFC');
  if (vaultSegments(normalized) === null || !normalized.startsWith(`${folder}/`)) return false;
  return selectOne(db.prepare('SELECT 1 AS found FROM notes WHERE path = ?'), normalized) !== undefined;
}

async function readNote(vaultDir: string, path: string): Promise<PluginAnswer> {
  try {
    const { body: raw } = await readForEdit(vaultDir, path.normalize('NFC'));
    return { status: 200, body: { properties: readProperties(raw), body: bodyOf(raw) } };
  } catch (error) {
    return noteFailure(error);
  }
}

async function setProperties(vaultDir: string, path: string, change: TaskUpdate): Promise<PluginAnswer> {
  try {
    await updateTask(vaultDir, path.normalize('NFC'), change);
    return { status: 200, body: { ok: true } };
  } catch (error) {
    if (error instanceof PropertyConflictError) return { status: 409, body: { properties: error.current } };
    if (
      error instanceof UnexpectedChangeError ||
      error instanceof UnreadablePropertiesError ||
      error instanceof PropertyWriteError
    )
      return { status: 422, body: { error: error.message } };
    return noteFailure(error);
  }
}

/**
 * What the writer refuses about the note itself, as `/api/tasks` answers it: the index may still hold
 * a note the disk no longer has.
 */
function noteFailure(error: unknown): PluginAnswer {
  if (error instanceof NoteNotFoundError) return { status: 404, body: { error: error.message } };
  if (error instanceof NoteConflictError) return { status: 409, body: { error: error.message } };
  if (error instanceof NoteEncodingError) return { status: 422, body: { error: error.message } };
  if (error instanceof InvalidNotePathError) return { status: 400, body: { error: error.message } };
  throw error;
}
