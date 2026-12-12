import { z } from 'zod';
import { PropertyConflictError, PropertyWriteError, UnexpectedChangeError, UnreadablePropertiesError, updateTask } from '@/authoring/properties';
import type { VaultSettings } from '@/settings/settings';
import { vaultSegments } from '@/shared/vault-path';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder } from '@/vault-index/projects';
import { noteErrorStatus } from '../notes/note-errors';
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
const bodySchema = z.object({ path: z.string().min(1), set: changes, expect: changes });

/** A note inside a project, the project note included; not a loose note of the projects folder. */
function isInProject(path: string, projects: string): boolean {
  const segments = vaultSegments(path);
  if (!segments || !path.startsWith(`${projects}/`)) return false;
  return path.slice(projects.length + 1).split('/').length >= 2;
}

/** A note inside a folder the config pins as a project, wherever it is in the vault (ADR 0011). */
function isInPinnedFolder(path: string, settings: VaultSettings): boolean {
  return vaultSegments(path) !== null && settings.projects.pinned.some((p) => path.startsWith(`${p.folder}/`));
}

/** Sets a task's properties, only if those the user saw are unchanged (ADR 0010). */
export async function PATCH(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid task update' }, { status: 400 });
  const { db, settings } = getIndex();
  const { path, set, expect } = parsed.data;
  const projects = findProjectsFolder(db, settings);
  const inProject = projects !== null && isInProject(path, projects);
  if (!inProject && !isInPinnedFolder(path, settings)) return Response.json({ error: 'not a note of a project' }, { status: 400 });
  try {
    const saved = await updateTask(settings.vaultDir, path, { set, expect });
    await refreshAfterWrite();
    return Response.json(saved);
  } catch (error) {
    if (error instanceof PropertyConflictError) return Response.json({ properties: error.current }, { status: 409 });
    if (error instanceof UnexpectedChangeError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof UnreadablePropertiesError || error instanceof PropertyWriteError) return Response.json({ error: error.message }, { status: 422 });
    const status = noteErrorStatus(error);
    if (status === null) throw error;
    return Response.json({ error: (error as Error).message }, { status });
  }
}
