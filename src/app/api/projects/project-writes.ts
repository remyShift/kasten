import { PropertyConflictError, PropertyWriteError, UnreadablePropertiesError } from '@/authoring/properties';
import { ProjectExistsError, type ProjectAuthoring } from '@/authoring/projects';
import { siteVault } from '@/authoring/site-vault';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import type { VaultSettings } from '@/settings/settings';
import { noteErrorStatus } from '../notes/note-errors';

export const projectAuthoring = (settings: VaultSettings): ProjectAuthoring => ({
  vault: siteVault(settings.vaultDir),
  settings,
});

/** Rethrows a failure the request does not explain. */
export function projectWriteError(error: unknown): Response {
  if (error instanceof PropertyConflictError) return Response.json({ properties: error.current }, { status: 409 });
  if (error instanceof NoteExistsError || error instanceof ProjectExistsError)
    return Response.json({ error: 'exists' }, { status: 409 });
  if (error instanceof UnreadablePropertiesError || error instanceof PropertyWriteError)
    return Response.json({ error: error.message }, { status: 422 });
  if (error instanceof InvalidNotePathError || (error as NodeJS.ErrnoException | null)?.code === 'EILSEQ')
    return Response.json({ error: 'invalid name' }, { status: 400 });
  const status = noteErrorStatus(error);
  if (status === null) throw error;
  return Response.json({ error: (error as Error).message }, { status });
}
