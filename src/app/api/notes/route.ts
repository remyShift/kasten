import { z } from 'zod';
import { NoteConflictError, readForEdit, updateNote } from '@/authoring/writer';
import { getIndex } from '@/vault-index/index-service';
import { refreshAfterWrite } from '../refresh-after-write';
import { noteErrorStatus } from './note-errors';
import { vaultNotOpen } from '../vault-guard';

const MAX_BODY = 2_000_000;
const bodySchema = z.object({ body: z.string().max(MAX_BODY), version: z.string().regex(/^[0-9a-f]{64}$/) });

const pathOf = (request: Request) => new URL(request.url).searchParams.get('path') ?? '';

function failure(error: unknown): Response {
  const status = noteErrorStatus(error);
  if (status === null) throw error;
  return Response.json({ error: (error as Error).message }, { status });
}

/** A note's whole content and its Version, to edit it. */
export async function GET(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const { settings } = getIndex();
  try {
    return Response.json(await readForEdit(settings.vaultDir, pathOf(request)));
  } catch (error) {
    return failure(error);
  }
}

/** Saves an edit, only if the note is still at the Version it was read at (ADR 0007). */
export async function PUT(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid edit' }, { status: 400 });
  const { settings } = getIndex();
  try {
    const saved = await updateNote(settings.vaultDir, pathOf(request), parsed.data.body, parsed.data.version);
    await refreshAfterWrite();
    return Response.json(saved);
  } catch (error) {
    if (error instanceof NoteConflictError) return Response.json(error.current, { status: 409 });
    return failure(error);
  }
}
