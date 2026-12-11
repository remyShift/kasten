import { z } from 'zod';
import { InvalidNotePathError, NoteConflictError, NoteNotFoundError, readForEdit, updateNote } from '@/authoring/writer';
import { getIndex, refreshIndex } from '@/vault-index/index-service';

const MAX_BODY = 2_000_000;
const bodySchema = z.object({ body: z.string().max(MAX_BODY), version: z.string().regex(/^[0-9a-f]{64}$/) });

const pathOf = (request: Request) => new URL(request.url).searchParams.get('path') ?? '';

function failure(error: unknown): Response {
  if (error instanceof NoteNotFoundError) return Response.json({ error: 'not found' }, { status: 404 });
  if (error instanceof InvalidNotePathError) return Response.json({ error: 'invalid path' }, { status: 400 });
  throw error;
}

/** A note's whole content and its Version, to edit it. */
export async function GET(request: Request) {
  const { settings } = getIndex();
  try {
    return Response.json(await readForEdit(settings.vaultDir, pathOf(request)));
  } catch (error) {
    return failure(error);
  }
}

/** Saves an edit, only if the note is still at the Version it was read at (ADR 0007). */
export async function PUT(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid edit' }, { status: 400 });
  const { settings } = getIndex();
  try {
    const saved = await updateNote(settings.vaultDir, pathOf(request), parsed.data.body, parsed.data.version);
    await refreshIndex();
    return Response.json(saved);
  } catch (error) {
    if (error instanceof NoteConflictError) return Response.json(error.current, { status: 409 });
    return failure(error);
  }
}
