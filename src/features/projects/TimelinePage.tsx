import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { formatDate, parseDate } from '@/shared/dates';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { noteHref, projectFromSegment } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { ProjectHeader } from './ProjectHeader';
import { boardView, type BoardView } from './projects-data';
import { timelineView, type TimelineRow, type TimelineView } from './timeline';

/** Today's line runs through the middle of its day. */
const MIDDLE_OF_DAY = 0.5;
const percent = (count: number, of: number) => `${(count / of) * 100}%`;
/** A `YYYY-MM-DD` day or a `YYYY-MM` month of the timeline, as a date to format. */
const isoDate = (iso: string) =>
  parseDate(iso, iso.length === 'YYYY-MM'.length ? 'YYYY-MM' : 'YYYY-MM-DD') ?? new Date(iso);

/** A project's tasks placed on a timeline by their start and end dates, read-only; undated tasks listed apart. */
export async function TimelinePage({ segment }: { segment: string }) {
  const messages = await getMessages();
  await connection();
  const { db, settings } = getIndex();
  const board = await boardView(db, settings, projectFromSegment(segment));
  if (!board) notFound();
  const { timeline } = settings.projects;
  const view = timelineView(board.tasks, timeline, new Date());
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <ProjectHeader messages={messages} board={board} view="timeline" />
      {view.rows.length === 0 ? (
        <p className="mt-6 text-15 text-muted">{messages.projects.noDates(timeline.start, timeline.end)}</p>
      ) : (
        <TimelineChart messages={messages} board={board} view={view} />
      )}
      {view.unscheduled.length > 0 && (
        <section className="mt-7">
          <h2 className="eyebrow">{messages.projects.unscheduled}</h2>
          <ul className="mt-2.5 columns-[260px] gap-x-4 *:-mt-px *:break-inside-avoid">
            {view.unscheduled.map((task) => (
              <li key={task.path}>
                <Link href={noteHref(task.path)} className="ref-link hover:no-underline">
                  {task.title} <span className="text-12 text-muted">· {task.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function TimelineChart({ messages, board, view }: { messages: Messages; board: BoardView; view: TimelineView }) {
  const titles = new Map(board.tasks.map((task) => [task.path, task.title]));
  return (
    <section aria-label={messages.projects.timelineLabel(board.name)} className="paper mt-5 overflow-x-auto">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[minmax(180px,260px)_minmax(0,1fr)] border-b border-line">
          <div />
          <div className="relative h-8">
            {view.months.map((month) => (
              <span
                key={month.month}
                className="absolute top-0 bottom-0 truncate border-l border-line px-1.5 pt-1.5 font-grotesk text-12 font-bold text-muted"
                style={{ left: percent(month.offset, view.days), width: percent(month.length, view.days) }}
              >
                {formatDate(isoDate(month.month), messages.dates.month, messages.locale)}
              </span>
            ))}
          </div>
        </div>
        <ol className="relative">
          {view.rows.map((row) => (
            <TimelineBar
              key={row.path}
              messages={messages}
              row={row}
              context={{
                view,
                doneColumn: board.doneColumn,
                parentTitle: row.parent ? (titles.get(row.parent) ?? '') : null,
              }}
            />
          ))}
        </ol>
        {view.today !== null && (
          <p className="px-3 py-1.5 text-right text-12 text-stamp">
            {messages.projects.today} · {formatDate(new Date(), messages.dates.day, messages.locale)}
          </p>
        )}
      </div>
    </section>
  );
}

/** One task: its title and status on the left, its bar from its first to its last day on the right. */
function TimelineBar({
  messages,
  row,
  context,
}: {
  messages: Messages;
  row: TimelineRow;
  context: { view: TimelineView; doneColumn: string; parentTitle: string | null };
}) {
  const { view } = context;
  const day = (iso: string) => formatDate(isoDate(iso), messages.dates.day, messages.locale);
  const label = messages.projects.bar(row.title, day(row.from), day(row.to));
  return (
    <li className="grid grid-cols-[minmax(180px,260px)_minmax(0,1fr)] items-center border-b border-dotted border-line">
      <div className="min-w-0 px-3 py-1.5">
        <Link href={noteHref(row.path)} className="block truncate text-14">
          {context.parentTitle === null ? row.title : `↳ ${row.title}`}
        </Link>
        <span className="block truncate text-12 text-muted">
          {context.parentTitle === null ? row.status : `${row.status} · ${context.parentTitle}`}
        </span>
      </div>
      <div className="relative h-11">
        {view.today !== null && (
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-stamp opacity-60"
            style={{ left: percent(view.today + MIDDLE_OF_DAY, view.days) }}
          />
        )}
        <span
          role="img"
          aria-label={label}
          title={label}
          data-done={row.status === context.doneColumn || undefined}
          className="absolute top-3 h-5 min-w-1.5 rounded-plate bg-accent shadow-pile data-done:bg-daily"
          style={{ left: percent(row.offset, view.days), width: percent(row.length, view.days) }}
        />
      </div>
    </li>
  );
}
