import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { getIndex } from '@/vault-index/index-service';
import { ArrivalsView } from './ArrivalsView';
import { FollowUpsView } from './FollowUpsView';
import { HistoryView } from './HistoryView';
import { findPinnedTab, getPinnedData, pickView, pinnedViews, type PinnedData, type PinnedTab } from './pinned-data';
import { localDay } from './task-days';

const VIEW_LINK =
  'border border-line bg-card px-3 py-2 font-grotesk text-14 font-bold hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent';

/** What to create when the pinned folder holds no note yet. */
function Missing({ tab, data, t }: { tab: PinnedTab; data: PinnedData; t: Messages }) {
  return (
    <section className="kraft max-w-[46em] px-5.5 py-5 shadow-kraft">
      <h2 className="font-grotesk text-22 font-bold">{t.pinned.missingTitle}</h2>
      <p className="mt-2.5">{t.pinned.missing(tab.folder)}</p>
      <pre className="mt-2.5 font-code text-13 leading-code">{`---\nstatus: ${data.columns[0]}\n---`}</pre>
      <p className="mt-2.5">{t.pinned.missingColumns(data.expectedNote, data.columns)}</p>
    </section>
  );
}

/** A project the config pins as a tab of its own (ADR 0012), in one of its day-by-day views. */
export async function PinnedPage({ slug, view: requested }: { slug: string; view: string | string[] | undefined }) {
  const t = await getMessages();
  await connection();
  const { db, settings } = getIndex();
  const tab = findPinnedTab(settings, slug);
  if (!tab) notFound();

  const now = new Date();
  const today = localDay(now);
  const data = getPinnedData(db, settings, tab, now);
  const view = pickView(tab, requested);

  return (
    <main className="mx-auto flex max-w-page flex-col gap-6 px-gutter pt-6 pb-16 max-md:px-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="eyebrow tracking-wide wrap-anywhere">{t.pinned.folder(tab.folder)}</p>
          <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter wrap-anywhere">{tab.label}</h1>
          {data.project && (
            <p className="font-serif text-16 text-muted italic">
              {t.pinned.tasks(data.tasks.length)}
              {data.project.noteHref && (
                <>
                  {' · '}
                  <Link href={data.project.noteHref}>{t.pinned.projectNote}</Link>
                </>
              )}
            </p>
          )}
        </div>
        {data.counts.length > 0 && (
          <ul aria-label={t.pinned.countsLabel} className="flex flex-wrap gap-2">
            {data.counts.map((c) => (
              <li key={c.status} className={c.count === 0 ? 'stamp px-2.5 py-0.5 text-13 tracking-wide opacity-40' : 'stamp px-2.5 py-0.5 text-13 tracking-wide'}>
                {t.pinned.field(c.status)} {c.count}
              </li>
            ))}
          </ul>
        )}
      </header>

      {data.project === null ? (
        <Missing tab={tab} data={data} t={t} />
      ) : data.tasks.length === 0 ? (
        <p className="card px-5 py-4">{t.pinned.noTasks}</p>
      ) : (
        <>
          <nav aria-label={t.pinned.viewsLabel} className="flex flex-wrap gap-1.5">
            {pinnedViews(tab).map((v) => (
              <Link key={v} href={`${tab.href}?view=${v}`} aria-current={v === view ? 'page' : undefined} className={VIEW_LINK}>
                {t.pinned.views[v]}
                {v === 'followUps' && <span className="ml-1.5 font-typewriter font-normal">{data.followUps.length}</span>}
              </Link>
            ))}
          </nav>
          {view === 'arrivals' && <ArrivalsView tasks={data.tasks} columns={data.columns} today={today} />}
          {view === 'history' && <HistoryView tasks={data.tasks} today={today} t={t} />}
          {view === 'followUps' && <FollowUpsView followUps={data.followUps} rules={tab.followUp} columns={data.columns} today={today} t={t} />}
        </>
      )}
    </main>
  );
}
