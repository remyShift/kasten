import { NoDailyNotesError, openTodaysDaily } from '@/authoring/daily';
import { noteHref } from '@/shared/routes';
import { getIndex, refreshIndex } from '@/vault-index/index-service';

/** Today's daily note: 200 when it was already there, 201 when it was just created from its template. */
export async function POST() {
  const { settings } = getIndex();
  try {
    const { path, created } = await openTodaysDaily(settings, new Date());
    if (created) await refreshIndex();
    return Response.json({ path, href: noteHref(path) }, { status: created ? 201 : 200 });
  } catch (error) {
    if (error instanceof NoDailyNotesError) return Response.json({ error: error.message }, { status: 404 });
    throw error;
  }
}
