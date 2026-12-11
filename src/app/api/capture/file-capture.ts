import { captureNote } from '@/authoring/capture';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/writer';
import { noteHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { refreshAfterWrite } from '../refresh-after-write';

/** Files a Capture or an accepted Draft through the single writer, and answers where it landed. */
export async function fileCapture(title: string, text: string): Promise<Response> {
  const { settings } = getIndex();
  try {
    const path = await captureNote(settings, { title, text }, new Date());
    await refreshAfterWrite();
    return Response.json({ path, href: noteHref(path) }, { status: 201 });
  } catch (error) {
    if (error instanceof NoteExistsError) return Response.json({ error: 'exists' }, { status: 409 });
    const code = (error as NodeJS.ErrnoException).code;
    // A name the file system refuses (too long, invalid on this disk) is the request's fault, not the server's.
    if (error instanceof InvalidNotePathError || code === 'ENAMETOOLONG' || code === 'EINVAL' || code === 'EILSEQ') {
      return Response.json({ error: 'invalid title' }, { status: 400 });
    }
    throw error;
  }
}
