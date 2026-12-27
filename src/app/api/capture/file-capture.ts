import { captureNote } from '@/authoring/capture';
import { siteVault } from '@/authoring/site-vault';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/vault-access';
import { noteHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { refreshAfterWrite } from '../refresh-after-write';

export async function fileCapture(title: string, text: string): Promise<Response> {
  const { settings } = getIndex();
  try {
    const path = await captureNote({ vault: siteVault(settings.vaultDir), settings }, { title, text }, new Date());
    await refreshAfterWrite();
    return Response.json({ path, href: noteHref(path) }, { status: 201 });
  } catch (error) {
    if (error instanceof NoteExistsError) return Response.json({ error: 'exists' }, { status: 409 });
    const code = (error as NodeJS.ErrnoException).code;
    if (error instanceof InvalidNotePathError || code === 'ENAMETOOLONG' || code === 'EINVAL' || code === 'EILSEQ') {
      return Response.json({ error: 'invalid title' }, { status: 400 });
    }
    throw error;
  }
}
