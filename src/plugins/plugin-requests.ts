import { z } from 'zod';
import { bodyChange, bodyVersion, editableBody } from '@/authoring/body-version';
import { noteFileName } from '@/authoring/note-name';
import {
  BodyConflictError,
  BodyReadsAsPropertiesError,
  PropertyConflictError,
  PropertyWriteError,
  UnexpectedChangeError,
  UnreadablePropertiesError,
  bodyOf,
  updateTask,
  type PropertyChanges,
  type TaskUpdate,
} from '@/authoring/properties';
import { siteVault } from '@/authoring/site-vault';
import { InvalidNotePathError, NoteEncodingError, NoteExistsError, NoteNotFoundError } from '@/authoring/vault-access';
import { createNote as writeNewNote, findExistingNote, NoteConflictError, readForEdit } from '@/authoring/writer';
import type { VaultSettings } from '@/settings/settings';
import { MAX_NOTE_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';
import { vaultSegments } from '@/shared/vault-path';
import { readProperties, type Properties } from '@/vault-index/frontmatter';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { defaultColumns, folderBoard } from '@/vault-index/projects';
import { pluck, selectAll, selectOne, type Database } from '@/vault-index/sqlite';
import { extractWikilinks } from '@/vault-index/wikilinks';
import { NOTE_WRITING_API_VERSION } from './manifest';

/**
 * The requests a plugin sends through its port (ADR 0031, 0035), answered for its folder alone and in
 * the API version its manifest speaks: the server holds both, whatever the frame sends.
 */

const MAX_LIST_ITEMS = 500;
const MAX_CHANGED_PROPERTIES = 50;

const key = z.string().regex(/^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u);
const scalar = z.union([z.string(), z.number().finite(), z.boolean()]);
const value = z.union([scalar, z.array(scalar).max(MAX_LIST_ITEMS), z.null()]);
const changes = z.record(key, value).refine((changed) => Object.keys(changed).length <= MAX_CHANGED_PROPERTIES);
const expected = z.record(key, z.json()).refine((seen) => Object.keys(seen).length <= MAX_CHANGED_PROPERTIES);

const firstRequests = [
  z.object({ type: z.literal('listNotes') }),
  z.object({ type: z.literal('readNote'), path: z.string() }),
  z.object({ type: z.literal('setProperties'), path: z.string(), set: changes, expect: expected }),
] as const;
const noteText = z.string().max(MAX_NOTE_LENGTH);
const firstSchema = z.discriminatedUnion('type', [...firstRequests]);
const noteWritingSchema = z.discriminatedUnion('type', [
  ...firstRequests,
  z.object({ type: z.literal('setBody'), path: z.string(), text: noteText, version: z.string() }),
  z.object({ type: z.literal('createNote'), name: z.string().max(MAX_TITLE_LENGTH), text: noteText }),
  z.object({ type: z.literal('openWikilink'), path: z.string(), target: z.string().max(MAX_TITLE_LENGTH) }),
]);

export type PluginRequest = z.infer<typeof noteWritingSchema>;
type RequestOf<Type extends PluginRequest['type']> = Extract<PluginRequest, { type: Type }>;

/** What bounds a plugin's requests: the folder the user gave it, and the API version its manifest speaks. */
export interface PluginScope {
  folder: string;
  apiVersion: number;
}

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

export async function answerPluginRequest(index: Index, plugin: PluginScope, raw: unknown): Promise<PluginAnswer> {
  const schema = writesNotes(plugin) ? noteWritingSchema : firstSchema;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { status: 400, body: { error: 'invalid plugin request' } };
  const request: PluginRequest = parsed.data;
  if (request.type === 'listNotes') return { status: 200, body: listNotes(index, plugin.folder) };
  if (request.type === 'createNote') return createNote(index.settings.vaultDir, plugin.folder, request);
  if (!isNoteOfFolder(index.db, plugin.folder, request.path)) return NOT_IN_FOLDER;
  return answerAboutNote(index, plugin, request);
}

const writesNotes = ({ apiVersion }: PluginScope) => apiVersion >= NOTE_WRITING_API_VERSION;

/** The note is one of the plugin's folder: the caller checked it. */
function answerAboutNote(
  { db, settings: { vaultDir } }: Index,
  plugin: PluginScope,
  request: RequestOf<'readNote' | 'setProperties' | 'setBody' | 'openWikilink'>,
): Promise<PluginAnswer> | PluginAnswer {
  switch (request.type) {
    case 'readNote':
      return writesNotes(plugin) ? readNoteToWrite(vaultDir, request.path) : readNote(vaultDir, request.path);
    case 'setProperties':
      return setProperties(vaultDir, request.path, { set: request.set, expect: request.expect as PropertyChanges });
    case 'setBody':
      return setBody(vaultDir, request);
    case 'openWikilink':
      return linkedNote(db, request);
  }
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

/** As `readNote`, with the version `setBody` must give back. */
async function readNoteToWrite(vaultDir: string, path: string): Promise<PluginAnswer> {
  try {
    const { body: raw } = await readForEdit(vaultDir, path.normalize('NFC'));
    return { status: 200, body: { properties: readProperties(raw), ...editableBody(raw) } };
  } catch (error) {
    return noteFailure(error);
  }
}

async function setProperties(vaultDir: string, path: string, change: TaskUpdate): Promise<PluginAnswer> {
  try {
    await updateTask(siteVault(vaultDir), path.normalize('NFC'), change);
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

/** The version is the body's own: a property changed meanwhile is no conflict (ADR 0015). */
async function setBody(vaultDir: string, { path, text, version }: RequestOf<'setBody'>): Promise<PluginAnswer> {
  try {
    await updateTask(siteVault(vaultDir), path.normalize('NFC'), {
      set: {},
      expect: {},
      body: bodyChange({ text, version }),
    });
    return { status: 200, body: { version: bodyVersion(text) } };
  } catch (error) {
    if (error instanceof BodyConflictError) return { status: 409, body: error.current };
    if (error instanceof BodyReadsAsPropertiesError || error instanceof UnreadablePropertiesError)
      return { status: 422, body: { error: error.message } };
    return noteFailure(error);
  }
}

/** The plugin gives a name, never a path: the note lands in its folder itself. */
async function createNote(
  vaultDir: string,
  folder: string,
  { name, text }: RequestOf<'createNote'>,
): Promise<PluginAnswer> {
  const fileName = `${name.normalize('NFC')}.md`;
  if (noteFileName(name) !== fileName) return { status: 400, body: { error: 'not a name a note can have' } };
  if (await isFolderSpelledOtherwise(vaultDir, folder)) return NOT_IN_FOLDER;
  try {
    const path = await writeNewNote(vaultDir, `${folder}/${fileName}`, text);
    return { status: 200, body: { path: path.normalize('NFC'), version: editableBody(text).version } };
  } catch (error) {
    if (error instanceof NoteExistsError) return { status: 409, body: { error: error.message } };
    return noteFailure(error);
  }
}

/**
 * The writer files a note in `Jobs/` when asked for `jobs/`, where the plugin would never read it back.
 * Each folder on the way counts: the last ones may still have to be created.
 */
async function isFolderSpelledOtherwise(vaultDir: string, folder: string): Promise<boolean> {
  const segments = folder.normalize('NFC').split('/');
  const wanted = segments.map((_, at) => segments.slice(0, at + 1).join('/'));
  const onDisk = await Promise.all(wanted.map((path) => findExistingNote(vaultDir, path)));
  return onDisk.some((path, at) => path !== null && path.normalize('NFC') !== wanted[at]);
}

/** For Kasten's page to open: it keeps the path from the plugin, which may lead outside its folder. */
function linkedNote(db: Database, { path, target }: RequestOf<'openWikilink'>): PluginAnswer {
  const [link] = extractWikilinks(`[[${target}]]`);
  const resolve = createLinkResolver(pluck(db.prepare('SELECT path FROM notes')).all() as string[]);
  const linked = link ? resolve(link.target, path.normalize('NFC')) : null;
  return linked
    ? { status: 200, body: { path: linked } }
    : { status: 404, body: { error: 'the link leads to no note' } };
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
