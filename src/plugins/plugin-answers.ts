import { bodyChange, editableBody, type VersionOf } from '@/authoring/body-change';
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
} from '@/authoring/properties';
import {
  InvalidNotePathError,
  NoteEncodingError,
  NoteExistsError,
  NoteNotFoundError,
  type NoteEditingAccess,
} from '@/authoring/vault-access';
import type { VaultSettings } from '@/settings/settings';
import { vaultSegments } from '@/shared/vault-path';
import { readProperties, type Properties } from '@/vault-index/frontmatter';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { defaultColumns, folderBoard } from '@/vault-index/projects';
import { pluck, selectAll, selectOne, type Database } from '@/vault-index/sqlite';
import { extractWikilinks } from '@/vault-index/wikilinks';
import { NOTE_WRITING_API_VERSION } from './api-versions';

/**
 * A plugin's requests (ADR 0031, 0035), answered for its folder alone and in the API version it speaks,
 * over the index and the vault the caller gives (ADR 0049). The caller vouches for a request's shape:
 * the site checks what a frame sends in `plugin-requests.ts`.
 */

export type PluginRequest =
  | { type: 'listNotes' }
  | { type: 'readNote'; path: string }
  | { type: 'setProperties'; path: string; set: PropertyChanges; expect: PropertyChanges }
  | { type: 'setBody'; path: string; text: string; version: string }
  | { type: 'createNote'; name: string; text: string }
  | { type: 'openWikilink'; path: string; target: string };
type RequestOf<Type extends PluginRequest['type']> = Extract<PluginRequest, { type: Type }>;

/** What bounds a plugin's requests: the folder the user gave it, and the API version it speaks. */
export interface PluginScope {
  /** As the index spells it: composed (NFC), with no slash at either end. */
  folder: string;
  apiVersion: number;
}

export interface PluginAnswering {
  db: Database;
  settings: VaultSettings;
  vault: NoteEditingAccess;
  versionOf: VersionOf;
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

export const INVALID_REQUEST: PluginAnswer = { status: 400, body: { error: 'invalid plugin request' } };
const NOT_IN_FOLDER: PluginAnswer = { status: 404, body: { error: 'not a note of the plugin folder' } };
const NOTE_WRITING_REQUESTS: ReadonlySet<PluginRequest['type']> = new Set(['setBody', 'createNote', 'openWikilink']);

/** What the vault fails at for a reason of its own, a full disk for instance, is thrown. */
export async function answerPlugin(
  answering: PluginAnswering,
  plugin: PluginScope,
  request: PluginRequest,
): Promise<PluginAnswer> {
  if (NOTE_WRITING_REQUESTS.has(request.type) && !writesNotes(plugin)) return INVALID_REQUEST;
  if (request.type === 'listNotes') return { status: 200, body: listNotes(answering, plugin.folder) };
  if (request.type === 'createNote') return createNote(answering, plugin.folder, request);
  if (!isNoteOfFolder(answering.db, plugin.folder, request.path)) return NOT_IN_FOLDER;
  return answerAboutNote(answering, plugin, request);
}

const writesNotes = ({ apiVersion }: PluginScope) => apiVersion >= NOTE_WRITING_API_VERSION;

/** The note is one of the plugin's folder: the caller checked it. */
function answerAboutNote(
  answering: PluginAnswering,
  plugin: PluginScope,
  request: RequestOf<'readNote' | 'setProperties' | 'setBody' | 'openWikilink'>,
): Promise<PluginAnswer> | PluginAnswer {
  switch (request.type) {
    case 'readNote':
      return writesNotes(plugin) ? readNoteToWrite(answering, request.path) : readNote(answering.vault, request.path);
    case 'setProperties':
      return setProperties(answering.vault, request);
    case 'setBody':
      return setBody(answering, request);
    case 'openWikilink':
      return linkedNote(answering.db, request);
  }
}

function listNotes({ db, settings }: PluginAnswering, folder: string): { notes: PluginNote[]; statuses: string[] } {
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

async function readNote(vault: NoteEditingAccess, path: string): Promise<PluginAnswer> {
  try {
    const raw = await vault.readForEdit(path.normalize('NFC'));
    return { status: 200, body: { properties: readProperties(raw), body: bodyOf(raw) } };
  } catch (error) {
    return noteFailure(error);
  }
}

/** As `readNote`, with the version `setBody` must give back. */
async function readNoteToWrite({ vault, versionOf }: PluginAnswering, path: string): Promise<PluginAnswer> {
  try {
    const raw = await vault.readForEdit(path.normalize('NFC'));
    return { status: 200, body: { properties: readProperties(raw), ...editableBody(raw, versionOf) } };
  } catch (error) {
    return noteFailure(error);
  }
}

async function setProperties(
  vault: NoteEditingAccess,
  { path, set, expect }: RequestOf<'setProperties'>,
): Promise<PluginAnswer> {
  try {
    await updateTask(vault, path.normalize('NFC'), { set, expect });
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
async function setBody(
  { vault, versionOf }: PluginAnswering,
  { path, text, version }: RequestOf<'setBody'>,
): Promise<PluginAnswer> {
  try {
    await updateTask(vault, path.normalize('NFC'), {
      set: {},
      expect: {},
      body: bodyChange({ text, version }, versionOf),
    });
    return { status: 200, body: { version: versionOf(text) } };
  } catch (error) {
    if (error instanceof BodyConflictError) return { status: 409, body: error.current };
    if (error instanceof BodyReadsAsPropertiesError || error instanceof UnreadablePropertiesError)
      return { status: 422, body: { error: error.message } };
    return noteFailure(error);
  }
}

/** The plugin gives a name, never a path: the note lands in its folder itself. */
async function createNote(
  { vault, versionOf }: PluginAnswering,
  folder: string,
  { name, text }: RequestOf<'createNote'>,
): Promise<PluginAnswer> {
  const fileName = `${name.normalize('NFC')}.md`;
  if (noteFileName(name) !== fileName) return { status: 400, body: { error: 'not a name a note can have' } };
  if (await isFolderSpelledOtherwise(vault, folder)) return NOT_IN_FOLDER;
  try {
    const path = await vault.createNote(`${folder}/${fileName}`, text);
    return { status: 200, body: { path: path.normalize('NFC'), version: editableBody(text, versionOf).version } };
  } catch (error) {
    if (error instanceof NoteExistsError) return { status: 409, body: { error: error.message } };
    return noteFailure(error);
  }
}

/**
 * The vault files a note in `Jobs/` when asked for `jobs/`, where the plugin would never read it back.
 * Each folder on the way counts: the last ones may still have to be created.
 */
async function isFolderSpelledOtherwise(vault: NoteEditingAccess, folder: string): Promise<boolean> {
  const segments = folder.normalize('NFC').split('/');
  const wanted = segments.map((_, at) => segments.slice(0, at + 1).join('/'));
  const onDisk = await Promise.all(wanted.map((path) => vault.findPath(path)));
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
 * What the vault refuses about the note itself, as `/api/tasks` answers it: the index may still hold
 * a note the disk no longer has.
 */
function noteFailure(error: unknown): PluginAnswer {
  if (error instanceof NoteNotFoundError) return { status: 404, body: { error: error.message } };
  if (error instanceof NoteEncodingError) return { status: 422, body: { error: error.message } };
  if (error instanceof InvalidNotePathError) return { status: 400, body: { error: error.message } };
  throw error;
}
