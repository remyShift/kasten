import { z } from 'zod';
import { PropertyConflictError, updateTask } from '@/authoring/properties';
import { NoteConflictError } from '@/authoring/writer';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder } from '@/vault-index/projects';
import { noteErrorStatus } from '../notes/note-errors';
import { refreshAfterWrite } from '../refresh-after-write';

const scalar = z.union([z.string().max(10_000), z.number().finite(), z.boolean()]);
const value = z.union([scalar, z.array(scalar).max(500), z.null()]);
/** A property name YAML reads back as written: no colon, no leading sign or quote. */
const key = z.string().regex(/^[\p{L}\p{N}_][\p{L}\p{N} _.-]{0,99}$/u);
const changes = z.record(key, value);
const bodySchema = z.object({ path: z.string().min(1), set: changes, expect: changes });

const isInside = (path: string, folder: string) => path.startsWith(`${folder}/`);

/** Sets a task's properties, only if those the user saw are unchanged (ADR 0010). */
export async function PATCH(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task update' }, { status: 400 });
  const { db, settings } = getIndex();
  const { path, set, expect } = parsed.data;
  const projects = findProjectsFolder(db, settings);
  if (!projects || !isInside(path, projects)) return Response.json({ error: 'not a note of the projects folder' }, { status: 400 });
  try {
    const saved = await updateTask(settings.vaultDir, path, { set, expect });
    await refreshAfterWrite();
    return Response.json(saved);
  } catch (error) {
    if (error instanceof PropertyConflictError) return Response.json({ properties: error.current }, { status: 409 });
    // The note changed between the read and the write, a few milliseconds: the client reloads and retries.
    if (error instanceof NoteConflictError) return Response.json({ error: error.message }, { status: 409 });
    const status = noteErrorStatus(error);
    if (status === null) throw error;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
