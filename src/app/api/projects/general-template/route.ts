import { createGeneralTemplate, GeneralTemplateSetError } from '@/authoring/projects';
import { getIndex } from '@/vault-index/index-service';
import { findProjectsFolder } from '@/vault-index/projects';
import { refreshAfterWrite } from '../../refresh-after-write';
import { vaultNotOpen } from '../../vault-guard';
import { projectAuthoring, projectWriteError } from '../project-writes';

/** At its default place, when the config names none (ADR 0022). */
export async function POST() {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const { db, settings } = getIndex();
  const root = findProjectsFolder(db, settings);
  if (!root) return Response.json({ error: 'no projects folder' }, { status: 404 });
  try {
    const path = await createGeneralTemplate(projectAuthoring(settings), root);
    await refreshAfterWrite();
    return Response.json({ path }, { status: 201 });
  } catch (error) {
    if (error instanceof GeneralTemplateSetError) return Response.json({ error: 'configured' }, { status: 409 });
    return projectWriteError(error);
  }
}
