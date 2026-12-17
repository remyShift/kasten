import { z } from 'zod';
import { findProject } from '@/authoring/find-project';
import { PropertyConflictError } from '@/authoring/properties';
import { createTaskTemplate } from '@/authoring/projects';
import { getIndex } from '@/vault-index/index-service';
import { refreshAfterWrite } from '../../refresh-after-write';
import { MAX_NAME_LENGTH } from '@/shared/limits';
import { projectAuthoring, projectWriteError } from '../project-writes';
import { vaultNotOpen } from '../../vault-guard';

/** For a project that has none; links it from the project note (ADR 0014). */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = z
    .object({ project: z.string().max(MAX_NAME_LENGTH) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid request' }, { status: 400 });
  const found = findProject(getIndex(), parsed.data.project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  try {
    const path = await createTaskTemplate(projectAuthoring(getIndex().settings), found.ref);
    await refreshAfterWrite();
    return Response.json({ path }, { status: 201 });
  } catch (error) {
    // The project note changed outside the app: the index may not have caught up yet, and the board reloads from it.
    if (error instanceof PropertyConflictError) await refreshAfterWrite();
    return projectWriteError(error);
  }
}
