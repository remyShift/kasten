import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { corkboardHref, noteHref, notePathFromSegments } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { cachedLayout } from './cached-layout';
import { corkboardView, defaultCentre, type Scope } from './corkboard-data';
import { SiteCorkboard } from './SiteCorkboard';

/** `/corkboard` without a note: the most cited one, or an empty board when no note links to another. */
export async function CorkboardHome() {
  const copy = await getMessages();
  await connection();
  const centre = defaultCentre(getIndex().db);
  if (centre) redirect(corkboardHref(centre));
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <p className="card my-4 px-5.5 py-5">{copy.corkboard.emptyVault}</p>
    </main>
  );
}

export async function CorkboardPage({ segments, scope }: { segments: string[]; scope: Scope }) {
  await connection();
  const view = corkboardView(
    getIndex(),
    { path: notePathFromSegments(segments), scope },
    // Laid out here, on the server: the page only draws, and never loads d3.
    { noteHref, boardHref: corkboardHref, layout: cachedLayout },
  );
  if (!view) notFound();
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <SiteCorkboard view={view} />
    </main>
  );
}
