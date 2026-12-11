import { z } from 'zod';
import { createNote, InvalidNotePathError, NoteExistsError, noteFileName } from '@/authoring/writer';
import { noteHref } from '@/shared/routes';
import { getIndex, refreshIndex } from '@/vault-index/index-service';

const bodySchema = z.object({ title: z.string().max(500), body: z.string().max(200_000) });

/** Files an accepted Draft into the Capture folder, through the single writer. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const fileName = parsed.success ? noteFileName(parsed.data.title) : null;
  if (!parsed.success || !fileName) return Response.json({ error: 'invalid draft' }, { status: 400 });
  const { settings } = getIndex();
  try {
    const path = await createNote(settings.vaultDir, settings.captureFolder ? `${settings.captureFolder}/${fileName}` : fileName, parsed.data.body);
    await refreshIndex();
    return Response.json({ path, href: noteHref(path) }, { status: 201 });
  } catch (error) {
    if (error instanceof NoteExistsError) return Response.json({ error: 'exists' }, { status: 409 });
    const code = (error as NodeJS.ErrnoException).code;
    // A name the file system refuses (too long, invalid on this disk) is the draft's fault, not the server's.
    if (error instanceof InvalidNotePathError || code === 'ENAMETOOLONG' || code === 'EINVAL' || code === 'EILSEQ') {
      return Response.json({ error: 'invalid draft' }, { status: 400 });
    }
    throw error;
  }
}
