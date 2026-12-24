import type { Database } from '@/vault-index/sqlite';
import { z } from 'zod';
import { bodyChange } from '@/authoring/body-change';
import { bodyVersion } from '@/authoring/body-version';
import { findProject } from '@/authoring/find-project';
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
import { siteVault } from '@/authoring/site-vault';
import { deleteNote, NoteConflictError } from '@/authoring/writer';
import { readTrashOption } from '@/settings/obsidian-settings';
import { noteHref } from '@/shared/routes';
import { vaultSegments } from '@/shared/vault-path';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder } from '@/vault-index/projects';
import { noteErrorStatus } from '../notes/note-errors';
import { MAX_NAME_LENGTH, MAX_NOTE_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';
import { projectAuthoring, projectWriteError } from '../projects/project-writes';
import { propertyText as text } from '../property-text';
import { refreshAfterWrite } from '../refresh-after-write';
import { vaultNotOpen } from '../vault-guard';

const MAX_LIST_ITEMS = 500;
const MAX_CHANGED_PROPERTIES = 50;
const BODY_READS_AS_PROPERTIES = 'body-reads-as-properties';

const scalar = z.union([text, z.number().finite(), z.boolean()]);
const value = z.union([scalar, z.array(scalar).max(MAX_LIST_ITEMS), z.null()]);
/** A property name YAML reads back as written: starts with a letter or `_`, no colon, no trailing space. */
const key = z.string().regex(/^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u);
const changes = z.record(key, value).refine((changed) => Object.keys(changed).length <= MAX_CHANGED_PROPERTIES);
/** The values the user saw are only compared, never written: anything a note holds, an unquoted `[[link]]` read as a list in a list included. */
const expected = z.record(key, z.json()).refine((seen) => Object.keys(seen).length <= MAX_CHANGED_PROPERTIES);
/** `version` is the body the user started from (ADR 0015). */
const newBody = z.object({ text: z.string().max(MAX_NOTE_LENGTH), version: z.string().regex(/^[0-9a-f]{64}$/) });
const bodySchema = z.object({ path: z.string().min(1), set: changes, expect: expected, body: newBody.optional() });

/**
 * Only if the properties the user saw are unchanged (ADR 0010); the body goes with them (ADR 0015). A
 * task of the projects folder only: a pinned tab changes no note, a plugin writes through its own route (ADR 0031).
 */
export async function PATCH(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task update' }, { status: 400 });
  const { db, settings } = getIndex();
  const { path, set, expect, body } = parsed.data;
  const projects = findProjectsFolder(db, settings);
  const inProject = projects !== null && isInProject(path, projects);
  if (!inProject) return Response.json({ error: 'not a note of a project' }, { status: 400 });
  if (!isIndexed(db, path)) return Response.json({ error: 'not a note of the vault index' }, { status: 404 });
  try {
    await updateTask(siteVault(settings.vaultDir), path, {
      set,
      expect: expect as PropertyChanges,
      body: body && bodyChange(body, bodyVersion),
    });
    await refreshAfterWrite();
    return Response.json({});
  } catch (error) {
    return taskWriteFailure(error);
  }
}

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

const MAX_PATH_LENGTH = 1000;
const newTaskSchema = z.object({
  project: z.string().max(MAX_NAME_LENGTH),
  title: z.string().max(MAX_TITLE_LENGTH),
  status: text.pipe(z.string().trim().min(1).max(MAX_NAME_LENGTH)),
  parent: z.string().max(MAX_PATH_LENGTH).optional(),
});

/** From the project's task template (ADR 0014). */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = newTaskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task' }, { status: 400 });
  const { project, title, status, parent } = parsed.data;
  const found = findProject(getIndex(), project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  if (parent !== undefined && !found.board.tasks.some((task) => task.path === parent))
    return Response.json({ error: 'not a task of this project' }, { status: 400 });
  try {
    const { settings } = getIndex();
    const path = await createTask(projectAuthoring(settings), found.ref, {
      title,
      status,
      parent,
      createdAt: new Date(),
    });
    await refreshAfterWrite();
    return Response.json({ path, href: noteHref(path) }, { status: 201 });
  } catch (error) {
    return projectWriteError(error);
  }
}

const HAS_SUBTASKS = 'has-subtasks';
const TRASH_CHANGED = 'trash-changed';
/** `trash` is the one the confirmation named (ADR 0019). */
const deletionSchema = z.object({
  path: z.string().min(1).max(MAX_PATH_LENGTH),
  version: z.string().regex(/^[0-9a-f]{64}$/),
  trash: z.enum(['system', 'local', 'none']),
});

/**
 * Deletes where Obsidian would put the note, only if it is still the note the panel read, has no
 * sub-task left, and Obsidian still sends it where the user was told (ADR 0019).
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

function boardTask(path: string) {
  const { db, settings } = getIndex();
  const projects = findProjectsFolder(db, settings);
  if (projects === null || !isInProject(path, projects)) return null;
  const [project = ''] = path.slice(projects.length + 1).split('/');
  return findProject({ db, settings }, project)?.board.tasks.find((task) => task.path === path) ?? null;
}

async function deletionFailure(error: unknown): Promise<Response> {
  if (error instanceof NoteConflictError) {
    await refreshAfterWrite();
    return Response.json({ error: error.message }, { status: 409 });
  }
  const status = noteErrorStatus(error);
  if (status === null) throw error;
  return Response.json({ error: (error as Error).message }, { status });
}

/** The project note included; not a loose note of the projects folder. */
function isInProject(path: string, projects: string): boolean {
  const segments = vaultSegments(path);
  if (!segments || !path.startsWith(`${projects}/`)) return false;
  return path.slice(projects.length + 1).includes('/');
}

/**
 * The guards above read the path as text, while the writer follows symlinks; the index never holds
 * one, so a symlink in a project cannot lead the write elsewhere.
 */
function isIndexed(db: Database, path: string): boolean {
  return db.prepare('SELECT 1 FROM notes WHERE path = ?').get(path) !== undefined;
}
