import { z } from 'zod';
import { writeObsidianView } from '@/authoring/projects';
import { getIndex } from '@/vault-index/index-service';
import { MAX_NAME_LENGTH } from '@/shared/limits';
import { findProject, projectAuthoring, projectWriteError } from '../project-ref';
import { vaultNotOpen } from '../../vault-guard';

/** With the board's columns, never over an existing one (ADR 0013). */
export async function POST(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = z
    .object({ project: z.string().max(MAX_NAME_LENGTH) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid request' }, { status: 400 });
  const found = findProject(parsed.data.project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  try {
    const path = await writeObsidianView(projectAuthoring(getIndex().settings), found.ref, found.board.columns);
    return Response.json({ path }, { status: 201 });
  } catch (error) {
    return projectWriteError(error);
  }
}
