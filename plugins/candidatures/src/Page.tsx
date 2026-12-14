import { useState, type CSSProperties } from 'react';
import { ArrivalsView } from './ArrivalsView';
import { NoteLink, usePlugin } from './context';
import { FollowUpsView } from './FollowUpsView';
import { HistoryView } from './HistoryView';
import type { Messages } from './i18n/fr';
import { pickView, type JobSearch } from './model';
import { localDay } from './task-days';
import type { PinnedView } from './view-settings';

interface PageParts {
  label: string;
  folder: string;
  search: JobSearch;
  messages: Messages;
}

const VIEW_BUTTON =
  'cursor-pointer border border-line bg-card px-3 py-2 font-grotesk text-14 font-bold aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent';
const STATUS_COUNT = 'status-stamp px-2.5 py-0.5 text-13';
const EMPTY_STATUS_COUNT = 'status-stamp px-2.5 py-0.5 text-13 opacity-40';

/**
 * The job search page Kasten's pinned tab drew, in the plugin's frame: the view is chosen here, not in
 * the address. No top padding: the tab's page already sets the one the pinned tab has.
 */
export function Page({ search, today }: { search: JobSearch; today: Date }) {
  const { kasten, messages } = usePlugin();
  const [requested, setRequested] = useState<PinnedView | null>(null);
  const parts = {
    label: kasten.init.settings.tabLabel ?? '',
    folder: kasten.init.settings.folder ?? '',
    search,
    messages,
  };
  return (
    <main className="mx-auto flex max-w-page flex-col gap-6 pb-16">
      <PageHeader {...parts} />
      <PageBody {...parts} view={pickView(search, requested)} onView={setRequested} today={localDay(today)} />
    </main>
  );
}

function PageHeader({ label, folder, search, messages }: PageParts) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        <p className="eyebrow tracking-wide wrap-anywhere">{messages.pinned.folder(folder)}</p>
        <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter wrap-anywhere">{label}</h1>
        {search.project && (
          <p className="font-serif text-16 text-muted italic">
            {messages.pinned.tasks(search.tasks.length)}
            {search.project.note && (
              <>
                {' · '}
                <NoteLink path={search.project.note}>{messages.pinned.projectNote}</NoteLink>
              </>
            )}
          </p>
        )}
      </div>
      {search.counts.length > 0 && (
        <ul aria-label={messages.pinned.countsLabel} className="flex flex-wrap gap-2">
          {search.counts.map(({ status, count }) => (
            <li
              key={status}
              className={count === 0 ? EMPTY_STATUS_COUNT : STATUS_COUNT}
              style={{ '--status': search.colors[status] } as CSSProperties}
            >
              {messages.pinned.field(status)} {count}
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

function PageBody({
  view,
  onView,
  today,
  ...parts
}: PageParts & { view: PinnedView; onView: (view: PinnedView) => void; today: string }) {
  const { search, messages } = parts;
  if (search.project === null) return <Missing {...parts} />;
  if (search.tasks.length === 0) return <p className="card px-5 py-4">{messages.pinned.noTasks}</p>;
  return (
    <>
      <ViewButtons {...parts} current={view} onView={onView} />
      {view === 'arrivals' && (
        <ArrivalsView tasks={search.tasks} columns={search.columns} colors={search.colors} today={today} />
      )}
      {view === 'history' && <HistoryView tasks={search.tasks} today={today} messages={messages} />}
      {view === 'followUps' && (
        <FollowUpsView
          followUps={search.followUps}
          rules={search.followUp}
          columns={search.columns}
          colors={search.colors}
          today={today}
          messages={messages}
        />
      )}
    </>
  );
}

function ViewButtons({
  search,
  messages,
  current,
  onView,
}: PageParts & { current: PinnedView; onView: (view: PinnedView) => void }) {
  return (
    <nav aria-label={messages.pinned.viewsLabel} className="flex flex-wrap gap-1.5">
      {search.views.map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={view === current}
          className={VIEW_BUTTON}
          onClick={() => onView(view)}
        >
          {messages.pinned.views[view]}
          {view === 'followUps' && (
            <>
              {' '}
              <span className="font-typewriter font-normal">{search.followUps.length}</span>
            </>
          )}
        </button>
      ))}
    </nav>
  );
}

function Missing({ folder, search, messages }: PageParts) {
  return (
    <section className="kraft max-w-[46em] px-5.5 py-5">
      <h2 className="font-grotesk text-22 font-bold">{messages.pinned.missingTitle}</h2>
      <p className="mt-2.5">{messages.pinned.missing(folder)}</p>
      <pre className="mt-2.5 font-code text-13 leading-code">{`---\nstatus: ${search.columns[0]}\n---`}</pre>
      <p className="mt-2.5">{messages.pinned.missingColumns(search.expectedNote, search.columns)}</p>
    </section>
  );
}
