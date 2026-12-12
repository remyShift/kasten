import { z } from 'zod';
import { PropertyConflictError } from '@/authoring/properties';
import { createProject, updateProjectNote } from '@/authoring/projects';
import { projectHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder, listProjects, projectsFolderName } from '@/vault-index/projects';
import { refreshAfterWrite } from '../refresh-after-write';
import { findProject, projectWriteError } from './project-ref';

const name = z.string().max(200);
const columnName = z.string().trim().min(1).max(200);
const columns = z
  .array(columnName)
  .min(1)
  .max(50)
  .refine((c) => new Set(c).size === c.length);
/** The project note settings the site changes: its columns and its task template. */
const settingsChanges = z.object({ columns: columns.optional(), template: z.string().max(1000).nullable().optional() }).strict();
const expected = z.object({ columns: z.array(z.string()).nullable().optional(), template: z.string().nullable().optional() }).strict();
const patchSchema = z.object({ project: name, set: settingsChanges, expect: expected });

/** Creates a project, and the projects folder when the vault has none (named in the vault's language). */
export async function POST(request: Request) {
  const parsed = z.object({ name }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid project' }, { status: 400 });
  const { db, settings } = getIndex();
  const root = findProjectsFolder(db, settings) ?? projectsFolderName(settings.locale);
  const wanted = parsed.data.name.trim().normalize('NFC').toLowerCase();
  if (listProjects(db, settings).some((p) => p.name.normalize('NFC').toLowerCase() === wanted)) return Response.json({ error: 'exists' }, { status: 409 });
  try {
    const project = await createProject(settings, root, parsed.data.name);
    await refreshAfterWrite();
    return Response.json({ name: project.name, folder: project.folder, href: projectHref(project.name) }, { status: 201 });
  } catch (error) {
    return projectWriteError(error);
  }
}

/** Changes a project's settings in its project note: its columns, its task template (ADR 0012). */
export async function PATCH(request: Request) {
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid project settings' }, { status: 400 });
  const found = findProject(parsed.data.project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  const { set, expect } = parsed.data;
  const unchecked = Object.keys(set).filter((key) => !(key in expect));
  if (unchecked.length > 0) return Response.json({ error: `No expected value for: ${unchecked.join(', ')}` }, { status: 400 });
  try {
    const { settings } = getIndex();
    await updateProjectNote(settings, found.ref, {
      set: Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) as Record<string, string[] | string | null>,
      expect: Object.fromEntries(Object.entries(expect).filter(([key]) => key in set)) as Record<string, string[] | string | null>,
    });
    await refreshAfterWrite();
    return Response.json({});
  } catch (error) {
    // The project note changed outside the app: the index may not have caught up yet, and the board reloads from it.
    if (error instanceof PropertyConflictError) await refreshAfterWrite();
    return projectWriteError(error);
  }
}
