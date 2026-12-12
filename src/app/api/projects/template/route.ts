import { z } from 'zod';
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
    return projectWriteError(error);
  }
}
