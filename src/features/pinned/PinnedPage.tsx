import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import type { PinnedView } from '@/settings/user-config';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { positionColor } from '@/shared/ui/drawer-colors';
import { getIndex } from '@/vault-index/index-service';
import { ArrivalsView } from './ArrivalsView';
import { FollowUpsView } from './FollowUpsView';
import { HistoryView } from './HistoryView';
import { findPinnedTab, getPinnedData, pickView, pinnedViews, type PinnedData, type PinnedTab } from './pinned-data';
import { localDay } from './task-days';

/** What every part of the page reads: the tab, its project as of today, and the interface's words. */
interface PageParts {
  tab: PinnedTab;
  pinned: PinnedData;
  messages: Messages;
}

const VIEW_LINK =
  'border border-line bg-card px-3 py-2 font-grotesk text-14 font-bold hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent';
const STATUS_COUNT = 'stamp px-2.5 py-0.5 text-13 tracking-wide';
const EMPTY_STATUS_COUNT = 'stamp px-2.5 py-0.5 text-13 tracking-wide opacity-40';

/** A project the config pins as a tab of its own (ADR 0012), in one of its day-by-day views. */
export async function PinnedPage({ slug, view: requested }: { slug: string; view: string | string[] | undefined }) {
  const messages = await getMessages();
  await connection();
  const { db, settings } = getIndex();
  const tab = findPinnedTab(settings, slug);
  if (!tab) notFound();

  const now = new Date();
  const parts = { tab, pinned: getPinnedData(db, settings, { tab, today: now }), messages };
  return (
    <main className="mx-auto flex max-w-page flex-col gap-6 px-gutter pt-6 pb-16 max-md:px-4">
      <PinnedHeader {...parts} />
      <PinnedBody {...parts} view={pickView(tab, requested)} today={localDay(now)} />
    </main>
  );
}

function PinnedHeader({ tab, pinned, messages }: PageParts) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <p className="eyebrow tracking-wide wrap-anywhere">{messages.pinned.folder(tab.folder)}</p>
        <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter wrap-anywhere">{tab.label}</h1>
        {pinned.project && (
          <p className="font-serif text-16 text-muted italic">
            {messages.pinned.tasks(pinned.tasks.length)}
            {pinned.project.noteHref && (
              <>
                {' · '}
                <Link href={pinned.project.noteHref}>{messages.pinned.projectNote}</Link>
              </>
            )}
          </p>
        )}
      </div>
      {pinned.counts.length > 0 && (
        <ul aria-label={messages.pinned.countsLabel} className="flex flex-wrap gap-2">
          {pinned.counts.map(({ status, count }) => (
            <li
              key={status}
              className={count === 0 ? EMPTY_STATUS_COUNT : STATUS_COUNT}
              style={statusInk(pinned.columns, status)}
            >
              {messages.pinned.field(status)} {count}
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

/** A status count stamped in its status colour, the same as the edge of its tasks. */
function statusInk(columns: string[], status: string) {
  const color = positionColor(columns, status);
  return { color, borderColor: color };
}

/** The view asked for; what to create when the folder holds no note; a word when it holds no task. */
function PinnedBody({ view, today, ...parts }: PageParts & { view: PinnedView; today: string }) {
  const { tab, pinned, messages } = parts;
  if (pinned.project === null) return <Missing {...parts} />;
  if (pinned.tasks.length === 0) return <p className="card px-5 py-4">{messages.pinned.noTasks}</p>;
  return (
    <>
      <ViewLinks {...parts} current={view} />
      {view === 'arrivals' && <ArrivalsView tasks={pinned.tasks} columns={pinned.columns} today={today} />}
      {view === 'history' && <HistoryView tasks={pinned.tasks} today={today} messages={messages} />}
      {view === 'followUps' && (
        <FollowUpsView
          followUps={pinned.followUps}
          rules={tab.followUp}
          columns={pinned.columns}
          today={today}
          messages={messages}
        />
      )}
    </>
  );
}

function ViewLinks({ tab, pinned, messages, current }: PageParts & { current: PinnedView }) {
  return (
    <nav aria-label={messages.pinned.viewsLabel} className="flex flex-wrap gap-1.5">
      {pinnedViews(tab).map((view) => (
        <Link
          key={view}
          href={`${tab.href}?view=${view}`}
          aria-current={view === current ? 'page' : undefined}
          className={VIEW_LINK}
        >
          {messages.pinned.views[view]}
          {view === 'followUps' && (
            <>
              {' '}
              <span className="font-typewriter font-normal">{pinned.followUps.length}</span>
            </>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** What to create when the pinned folder holds no note yet. */
function Missing({ tab, pinned, messages }: PageParts) {
  return (
    <section className="kraft max-w-[46em] px-5.5 py-5 shadow-kraft">
      <h2 className="font-grotesk text-22 font-bold">{messages.pinned.missingTitle}</h2>
      <p className="mt-2.5">{messages.pinned.missing(tab.folder)}</p>
      <pre className="mt-2.5 font-code text-13 leading-code">{`---\nstatus: ${pinned.columns[0]}\n---`}</pre>
      <p className="mt-2.5">{messages.pinned.missingColumns(pinned.expectedNote, pinned.columns)}</p>
    </section>
  );
}
