import { NoDailyNotesError, openTodaysDaily } from '@/authoring/daily';
import { noteHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { refreshAfterWrite } from '../../refresh-after-write';
import { vaultNotOpen } from '../../vault-guard';
import { pluck } from '@/vault-index/sqlite';

/** 200 when it was already there, 201 when it was just created from its template. */
export async function POST() {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const { settings, db } = getIndex();
  try {
    const known = pluck(db.prepare('SELECT path FROM notes')).all() as string[];
    const { path, created } = await openTodaysDaily(settings, new Date(), known);
    if (created) await refreshAfterWrite();
    return Response.json({ path, href: noteHref(path) }, { status: created ? 201 : 200 });
  } catch (error) {
    if (error instanceof NoDailyNotesError) return Response.json({ error: error.message }, { status: 404 });
    throw error;
  }
}
