import { z } from 'zod';
import { PropertyConflictError } from '@/authoring/properties';
import { createTaskTemplate } from '@/authoring/projects';
import { getIndex } from '@/vault-index/index-service';
import { refreshAfterWrite } from '../../refresh-after-write';
import { findProject, projectWriteError } from '../project-ref';

/** Writes a task template for a project that has none, and links it from its project note (ADR 0012). */
export async function POST(request: Request) {
  const parsed = z.object({ project: z.string().max(200) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid request' }, { status: 400 });
  const found = findProject(parsed.data.project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  try {
    const path = await createTaskTemplate(getIndex().settings, found.ref);
    await refreshAfterWrite();
    return Response.json({ path }, { status: 201 });
  } catch (error) {
    // The project note changed outside the app: the index may not have caught up yet, and the board reloads from it.
    if (error instanceof PropertyConflictError) await refreshAfterWrite();
    return projectWriteError(error);
  }
}
