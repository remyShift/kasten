import { z } from 'zod';
import { findProject } from '@/authoring/find-project';
import { PropertyConflictError, type PropertyChanges } from '@/authoring/properties';
import { createProject, updateProjectNote } from '@/authoring/projects';
import { MAX_COLUMNS, MAX_NAME_LENGTH } from '@/shared/limits';
import { projectHref } from '@/shared/routes';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder, listProjects, projectsFolderName } from '@/vault-index/projects';
import { refreshAfterWrite } from '../refresh-after-write';
import { propertyText } from '../property-text';
import { projectAuthoring, projectWriteError } from './project-writes';
import { vaultNotOpen } from '../vault-guard';

/** Items of `colors`: one per column, and those the board cannot read, carried over as written. */
const MAX_COLOR_ITEMS = 200;

const name = z.string().max(MAX_NAME_LENGTH);
/** A column is the status of the tasks in it: it takes the same text. */
const columnName = propertyText.pipe(z.string().trim().min(1).max(MAX_NAME_LENGTH));
const columns = z
  .array(columnName)
  .min(1)
  .max(MAX_COLUMNS)
  .refine((names) => new Set(names).size === names.length);
const propertyValue: z.ZodType<PropertyValue> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.array(propertyValue)]),
);
/**
 * Columns and their colours (ADR 0020), null removing the colours. Each colour is `Status: colour`;
 * the items the board cannot read come back as they were written. The task template is linked when
 * it is created.
 */
const settingsChanges = z
  .object({
    columns: columns.exactOptional(),
    colors: z.array(propertyValue).max(MAX_COLOR_ITEMS).nullable().exactOptional(),
  })
  .strict();
/** What the user saw, only compared: whatever the note holds, a text or a list of numbers included. */
const expected = z.object({ columns: z.json().exactOptional(), colors: z.json().exactOptional() }).strict();
/** Each value set comes with the value the user saw. */
const patchSchema = z
  .object({ project: name, set: settingsChanges, expect: expected })
  .refine(({ set }) => set.columns !== undefined || set.colors !== undefined)
  .refine(({ set, expect }) => set.columns === undefined || expect.columns !== undefined)
  .refine(({ set, expect }) => set.colors === undefined || expect.colors !== undefined);

/** Creates the projects folder too when the vault has none, named in the vault's language. */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = z.object({ name }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid project' }, { status: 400 });
  const { db, settings } = getIndex();
  const root = findProjectsFolder(db, settings) ?? projectsFolderName(settings.locale);
  const wanted = parsed.data.name.trim().normalize('NFC').toLowerCase();
  if (listProjects(db, settings).some((project) => project.name.normalize('NFC').toLowerCase() === wanted))
    return Response.json({ error: 'exists' }, { status: 409 });
  try {
    const project = await createProject(projectAuthoring(settings), root, parsed.data.name);
    await refreshAfterWrite();
    return Response.json(
      { name: project.name, folder: project.folder, href: projectHref(project.name) },
      { status: 201 },
    );
  } catch (error) {
    return projectWriteError(error);
  }
}

/** In the project note (ADR 0010, 0020). */
export async function PATCH(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid project settings' }, { status: 400 });
  const found = findProject(getIndex(), parsed.data.project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  const { set, expect } = parsed.data;
  try {
    const { settings } = getIndex();
    await updateProjectNote(projectAuthoring(settings), found.ref, { set, expect: expect as PropertyChanges });
    await refreshAfterWrite();
    return Response.json({});
  } catch (error) {
    // The project note changed outside the app: the index may not have caught up yet, and the board reloads from it.
    if (error instanceof PropertyConflictError) await refreshAfterWrite();
    return projectWriteError(error);
  }
}
