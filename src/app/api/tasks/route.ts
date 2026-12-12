import { z } from 'zod';
import { PropertyConflictError, PropertyWriteError, UnexpectedChangeError, UnreadablePropertiesError, updateTask, type PropertyChanges } from '@/authoring/properties';
import { createTask } from '@/authoring/projects';
import { noteHref } from '@/shared/routes';
import { vaultSegments } from '@/shared/vault-path';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder } from '@/vault-index/projects';
import { noteErrorStatus } from '../notes/note-errors';
import { findProject, projectWriteError } from '../projects/project-ref';
import { refreshAfterWrite } from '../refresh-after-write';

/** Text YAML can hold as written: no control character but line breaks and tabs, no lone surrogate. */
const text = z
  .string()
  .max(10_000)
  .refine((s) => !/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(s) && !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s));
const scalar = z.union([text, z.number().finite(), z.boolean()]);
const value = z.union([scalar, z.array(scalar).max(500), z.null()]);
/** A property name YAML reads back as written: starts with a letter or `_`, no colon, no trailing space. */
const key = z.string().regex(/^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u);
const changes = z.record(key, value).refine((c) => Object.keys(c).length <= 50);
/** The values the user saw are only compared, never written: anything a note holds, an unquoted `[[link]]` read as a list in a list included. */
const expected = z.record(key, z.json()).refine((c) => Object.keys(c).length <= 50);
const bodySchema = z.object({ path: z.string().min(1), set: changes, expect: expected });

/** A note inside a project, the project note included; not a loose note of the projects folder. */
function isInProject(path: string, projects: string): boolean {
  const segments = vaultSegments(path);
  if (!segments || !path.startsWith(`${projects}/`)) return false;
  return path.slice(projects.length + 1).split('/').length >= 2;
}

/** Sets a task's properties, only if those the user saw are unchanged (ADR 0010). */
export async function PATCH(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task update' }, { status: 400 });
  const { db, settings } = getIndex();
  const { path, set, expect } = parsed.data;
  const projects = findProjectsFolder(db, settings);
  if (!projects || !isInProject(path, projects)) return Response.json({ error: 'not a note of a project' }, { status: 400 });
  try {
    const saved = await updateTask(settings.vaultDir, path, { set, expect: expect as PropertyChanges });
    await refreshAfterWrite();
    return Response.json(saved);
  } catch (error) {
    if (error instanceof PropertyConflictError) {
      // The note changed outside the app: the index may not have caught up yet, and the board reloads from it.
      await refreshAfterWrite();
      return Response.json({ properties: error.current }, { status: 409 });
    }
    if (error instanceof UnexpectedChangeError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof UnreadablePropertiesError || error instanceof PropertyWriteError) return Response.json({ error: error.message }, { status: 422 });
    const status = noteErrorStatus(error);
    if (status === null) throw error;
    return Response.json({ error: (error as Error).message }, { status });
  }
}

const newTaskSchema = z.object({
  project: z.string().max(200),
  title: z.string().max(500),
  status: text.pipe(z.string().trim().min(1).max(200)),
  parent: z.string().max(1000).optional(),
});

/** Creates a task in a column of a project's board, from the project's task template (ADR 0012). */
export async function POST(request: Request) {
  const parsed = newTaskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task' }, { status: 400 });
  const { project, title, status, parent } = parsed.data;
  const found = findProject(project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  if (parent !== undefined && !found.board.tasks.some((t) => t.path === parent)) return Response.json({ error: 'not a task of this project' }, { status: 400 });
  try {
    const { settings } = getIndex();
    const path = await createTask(settings, found.ref, { title, status, parent }, new Date(), found.findNote);
    await refreshAfterWrite();
    return Response.json({ path, href: noteHref(path) }, { status: 201 });
  } catch (error) {
    return projectWriteError(error);
  }
}
