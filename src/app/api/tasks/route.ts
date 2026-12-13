import type Database from 'better-sqlite3';
import { z } from 'zod';
import {
  BodyConflictError,
  BodyReadsAsPropertiesError,
  PropertyConflictError,
  PropertyWriteError,
  UnexpectedChangeError,
  UnreadablePropertiesError,
  updateTask,
  type PropertyChanges,
} from '@/authoring/properties';
import { createTask } from '@/authoring/projects';
import { deleteNote, NoteConflictError } from '@/authoring/writer';
import { readTrashOption } from '@/settings/obsidian-settings';
import type { VaultSettings } from '@/settings/settings';
import { noteHref } from '@/shared/routes';
import { vaultSegments } from '@/shared/vault-path';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder } from '@/vault-index/projects';
import { noteErrorStatus } from '../notes/note-errors';
import { findProject, MAX_NAME_LENGTH, projectWriteError } from '../projects/project-ref';
import { refreshAfterWrite } from '../refresh-after-write';
import { vaultNotOpen } from '../vault-guard';

const MAX_TEXT_LENGTH = 10_000;
const MAX_LIST_ITEMS = 500;
const MAX_CHANGED_PROPERTIES = 50;
const MAX_BODY_LENGTH = 2_000_000;
/** The code of a refused body that would read as properties, for the panel to say so. */
const BODY_READS_AS_PROPERTIES = 'body-reads-as-properties';

/** Text YAML can hold as written: no control character but line breaks and tabs, no lone surrogate. */
const text = z
  .string()
  .max(MAX_TEXT_LENGTH)
  .refine(
    (candidate) =>
      !/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(candidate) &&
      !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(candidate),
  );
const scalar = z.union([text, z.number().finite(), z.boolean()]);
const value = z.union([scalar, z.array(scalar).max(MAX_LIST_ITEMS), z.null()]);
/** A property name YAML reads back as written: starts with a letter or `_`, no colon, no trailing space. */
const key = z.string().regex(/^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u);
const changes = z.record(key, value).refine((changed) => Object.keys(changed).length <= MAX_CHANGED_PROPERTIES);
/** The values the user saw are only compared, never written: anything a note holds, an unquoted `[[link]]` read as a list in a list included. */
const expected = z.record(key, z.json()).refine((seen) => Object.keys(seen).length <= MAX_CHANGED_PROPERTIES);
/** A task's new body, and the version of the body the user started from (ADR 0015). */
const newBody = z.object({ text: z.string().max(MAX_BODY_LENGTH), version: z.string().regex(/^[0-9a-f]{64}$/) });
const bodySchema = z.object({ path: z.string().min(1), set: changes, expect: expected, body: newBody.optional() });

/** Sets a task's properties, only if those the user saw are unchanged (ADR 0010), and its body with them (ADR 0015). */
export async function PATCH(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task update' }, { status: 400 });
  const { db, settings } = getIndex();
  const { path, set, expect, body } = parsed.data;
  const projects = findProjectsFolder(db, settings);
  const inProject = projects !== null && isInProject(path, projects);
  if (!inProject && !isInPinnedFolder(path, settings))
    return Response.json({ error: 'not a note of a project' }, { status: 400 });
  if (!isIndexed(db, path)) return Response.json({ error: 'not a note of the vault index' }, { status: 404 });
  try {
    const saved = await updateTask(settings.vaultDir, path, { set, expect: expect as PropertyChanges, body });
    await refreshAfterWrite();
    return Response.json(saved);
  } catch (error) {
    return taskWriteFailure(error);
  }
}

/** The answer to a refused change of a task: a conflict gives what the disk holds now. */
async function taskWriteFailure(error: unknown): Promise<Response> {
  if (error instanceof PropertyConflictError) {
    // The note changed outside the app: the index may not have caught up yet, and the board reloads from it.
    await refreshAfterWrite();
    return Response.json({ properties: error.current }, { status: 409 });
  }
  if (error instanceof BodyConflictError) {
    await refreshAfterWrite();
    return Response.json({ body: error.current.body, bodyVersion: error.current.version }, { status: 409 });
  }
  if (error instanceof UnexpectedChangeError) return Response.json({ error: error.message }, { status: 400 });
  if (error instanceof BodyReadsAsPropertiesError)
    return Response.json({ error: error.message, code: BODY_READS_AS_PROPERTIES }, { status: 422 });
  if (error instanceof UnreadablePropertiesError || error instanceof PropertyWriteError)
    return Response.json({ error: error.message }, { status: 422 });
  const status = noteErrorStatus(error);
  if (status === null) throw error;
  return Response.json({ error: (error as Error).message }, { status });
}

const MAX_TITLE_LENGTH = 500;
const MAX_PATH_LENGTH = 1000;
const newTaskSchema = z.object({
  project: z.string().max(MAX_NAME_LENGTH),
  title: z.string().max(MAX_TITLE_LENGTH),
  status: text.pipe(z.string().trim().min(1).max(MAX_NAME_LENGTH)),
  parent: z.string().max(MAX_PATH_LENGTH).optional(),
});

/** Creates a task in a column of a project's board, from the project's task template (ADR 0014). */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = newTaskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task' }, { status: 400 });
  const { project, title, status, parent } = parsed.data;
  const found = findProject(project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  if (parent !== undefined && !found.board.tasks.some((task) => task.path === parent))
    return Response.json({ error: 'not a task of this project' }, { status: 400 });
  try {
    const { settings } = getIndex();
    const path = await createTask(settings, found.ref, { title, status, parent, createdAt: new Date() });
    await refreshAfterWrite();
    return Response.json({ path, href: noteHref(path) }, { status: 201 });
  } catch (error) {
    return projectWriteError(error);
  }
}

/** The codes of a refused deletion the panel tells apart: sub-tasks left, another trash than the one confirmed. */
const HAS_SUBTASKS = 'has-subtasks';
const TRASH_CHANGED = 'trash-changed';
/** The note's version as the panel read it, and the trash its confirmation named (ADR 0019). */
const deletionSchema = z.object({
  path: z.string().min(1).max(MAX_PATH_LENGTH),
  version: z.string().regex(/^[0-9a-f]{64}$/),
  trash: z.enum(['system', 'local', 'none']),
});

/**
 * Deletes a task of a project's board where Obsidian would put it, only if it is still the note the
 * panel read, has no sub-task left, and Obsidian still sends a deleted note where the user was told
 * it would go (ADR 0019).
 */
export async function DELETE(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = deletionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task deletion' }, { status: 400 });
  const { path, version, trash } = parsed.data;
  const task = boardTask(path);
  if (!task) return Response.json({ error: 'not a task of a project' }, { status: 400 });
  if (task.subtasks.length > 0) return Response.json({ error: 'has sub-tasks', code: HAS_SUBTASKS }, { status: 409 });
  const { settings } = getIndex();
  const trashOption = await readTrashOption(settings.vaultDir);
  // A deletion confirmed as recoverable must never become one for good, nor the reverse.
  if (trashOption !== trash)
    return Response.json({ error: 'trash setting changed', code: TRASH_CHANGED }, { status: 409 });
  try {
    await deleteNote(settings.vaultDir, { path, version }, trashOption);
    await refreshAfterWrite();
    return Response.json({ deleted: path });
  } catch (error) {
    return deletionFailure(error);
  }
}

/** The task of a project's board at this path, as the index holds it; null for any other note. */
function boardTask(path: string) {
  const { db, settings } = getIndex();
  const projects = findProjectsFolder(db, settings);
  if (projects === null || !isInProject(path, projects)) return null;
  const project = path.slice(projects.length + 1).split('/')[0];
  return findProject(project)?.board.tasks.find((task) => task.path === path) ?? null;
}

/** The answer to a refused deletion: a task changed meanwhile is a conflict, and the board reloads. */
async function deletionFailure(error: unknown): Promise<Response> {
  if (error instanceof NoteConflictError) {
    await refreshAfterWrite();
    return Response.json({ error: error.message }, { status: 409 });
  }
  const status = noteErrorStatus(error);
  if (status === null) throw error;
  return Response.json({ error: (error as Error).message }, { status });
}

/** A note inside a project, the project note included; not a loose note of the projects folder. */
function isInProject(path: string, projects: string): boolean {
  const segments = vaultSegments(path);
  if (!segments || !path.startsWith(`${projects}/`)) return false;
  return path.slice(projects.length + 1).includes('/');
}

/** A note inside a folder the config pins as a project, wherever it is in the vault (ADR 0012). */
function isInPinnedFolder(path: string, settings: VaultSettings): boolean {
  return (
    vaultSegments(path) !== null && settings.projects.pinned.some((pinned) => path.startsWith(`${pinned.folder}/`))
  );
}

/**
 * A note the index holds. The guards above read the path as text, while the writer follows
 * symlinks; the index never holds one, so a symlink in a project cannot lead the write elsewhere.
 */
function isIndexed(db: Database.Database, path: string): boolean {
  return db.prepare('SELECT 1 FROM notes WHERE path = ?').get(path) !== undefined;
}
