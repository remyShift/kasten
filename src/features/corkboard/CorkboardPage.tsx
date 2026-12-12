import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { corkboardHref, notePathFromSegments } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { corkboardView, defaultCentre, type Depth } from './corkboard-data';

const DEPTHS: Depth[] = [1, 2];

/** `/corkboard` without a note: the most cited one, or an empty board when no note links to another. */
export async function CorkboardHome() {
  const t = await getMessages();
  await connection();
  const centre = defaultCentre(getIndex().db);
  if (centre) redirect(corkboardHref(centre));
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <p className="card my-4 px-5.5 py-5">{t.corkboard.emptyVault}</p>
    </main>
  );
}

export async function CorkboardPage({ segments, depth }: { segments: string[]; depth: Depth }) {
  const t = await getMessages();
  await connection();
  const { db, drawers } = getIndex();
  const view = corkboardView(db, drawers, notePathFromSegments(segments), depth);
  if (!view) notFound();
  const alone = view.nodes.length === 1;

  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <div className="grid grid-cols-[minmax(0,1fr)_280px] items-start gap-7 max-lg:grid-cols-1">
        <section className="cork relative">
          <Board cards={view.nodes} links={view.links} size={view.board} label={t.corkboard.board(view.centre.title)} />
          {alone && (
            <p className="kraft absolute bottom-6 left-1/2 max-w-[34em] -translate-x-1/2 px-3.5 py-2.5 text-center text-14">
              {t.corkboard.alone}
            </p>
          )}
        </section>

        <aside className="flex flex-col gap-5.5">
          <section
            className="card border-t-6 border-t-accent px-4 pt-3.5 pb-4"
            style={{ borderTopColor: view.centre.color }}
          >
            <h2 className="eyebrow">{t.corkboard.centre}</h2>
            <h1 className="mt-1.5 font-grotesk text-26 leading-snug font-bold wrap-anywhere">{view.centre.title}</h1>
            <p className="mt-1.5 text-13 text-muted">{t.corkboard.citations(view.centre.backlinks)}</p>
            <Link className="btn mt-3 px-3.5" href={view.centre.noteHref}>
              {t.corkboard.openNote}
            </Link>
          </section>

          <nav aria-label={t.corkboard.depthLabel}>
            <h2 className="eyebrow">{t.corkboard.depthLabel.toUpperCase()}</h2>
            <div className="mt-2 flex gap-1.5">
              {DEPTHS.map((d) => (
                <Link
                  key={d}
                  href={corkboardHref(view.centre.path, d)}
                  aria-current={d === depth ? 'page' : undefined}
                  className="border border-line bg-card px-3 py-2 font-grotesk text-14 font-bold hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
                >
                  {t.corkboard.depth[d]}
                </Link>
              ))}
            </div>
          </nav>

          {view.hidden > 0 && <p className="mt-1.5 text-13 text-muted">{t.corkboard.hidden(view.hidden)}</p>}
          {!alone && <p className="mt-1.5 text-13 text-muted">{t.corkboard.hint}</p>}

          {view.legend.length > 0 && (
            <section>
              <h2 className="eyebrow">{t.corkboard.legend}</h2>
              <ul className="mt-2 flex flex-col gap-1.5 text-14">
                {view.legend.map((d) => (
                  <li key={d.label ?? ''}>
                    <span
                      className="mr-2 inline-block size-3 rounded-full align-[-1px]"
                      style={{ background: d.color }}
                      aria-hidden="true"
                    />
                    {d.label === null ? t.corkboard.noDrawer : `${d.key} · ${d.label}`}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
