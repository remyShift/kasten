import { z } from 'zod';
import { writeObsidianView } from '@/authoring/projects';
import { getIndex } from '@/vault-index/index-service';
import { findProject, projectWriteError } from '../project-ref';

/** Writes a project's Obsidian Bases file, with the board's columns, never over an existing one (ADR 0011). */
export async function POST(request: Request) {
  const parsed = z.object({ project: z.string().max(200) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid request' }, { status: 400 });
  const found = findProject(parsed.data.project);
  if (!found) return Response.json({ error: 'no such project' }, { status: 404 });
  try {
    const path = await writeObsidianView(getIndex().settings, found.ref, found.board.columns);
    return Response.json({ path }, { status: 201 });
  } catch (error) {
    return projectWriteError(error);
  }
}
