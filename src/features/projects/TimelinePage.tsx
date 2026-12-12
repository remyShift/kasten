import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { formatDate } from '@/shared/dates';
import { getMessages } from '@/shared/i18n/server';
import { noteHref, projectFromSegment } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { ProjectHeader } from './ProjectHeader';
import { boardView } from './projects-data';
import { timelineView } from './timeline';

const fromIso = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)) || 1);
const percent = (n: number, of: number) => `${(n / of) * 100}%`;

/** A project's tasks placed on a timeline by their start and end dates, read-only; undated tasks listed apart. */
export async function TimelinePage({ segment }: { segment: string }) {
  const t = await getMessages();
  await connection();
  const { db, settings } = getIndex();
  const board = await boardView(db, settings, projectFromSegment(segment));
  if (!board) notFound();
  const p = t.projects;
  const view = timelineView(board.tasks, settings.projects.timeline, new Date());
  const titles = new Map(board.tasks.map((task) => [task.path, task.title]));
  const day = (iso: string) => formatDate(fromIso(iso), t.dates.day, t.locale);

  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <ProjectHeader t={t} board={board} view="timeline" />
      {view.rows.length === 0 ? (
        <p className="mt-6 text-15 text-muted">{p.noDates(settings.projects.timeline.start, settings.projects.timeline.end)}</p>
      ) : (
        <section aria-label={p.timelineLabel(board.name)} className="paper mt-5 overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[minmax(180px,260px)_minmax(0,1fr)] border-b border-line">
              <div />
              <div className="relative h-8">
                {view.months.map((m) => (
                  <span
                    key={m.month}
                    className="absolute top-0 bottom-0 truncate border-l border-line px-1.5 pt-1.5 font-grotesk text-12 font-bold text-muted"
                    style={{ left: percent(m.offset, view.days), width: percent(m.length, view.days) }}
                  >
                    {formatDate(fromIso(m.month), t.dates.month, t.locale)}
                  </span>
                ))}
              </div>
            </div>
            <ol className="relative">
              {view.rows.map((row) => (
                <li key={row.path} className="grid grid-cols-[minmax(180px,260px)_minmax(0,1fr)] items-center border-b border-dotted border-line">
                  <div className="min-w-0 px-3 py-1.5">
                    <Link href={noteHref(row.path)} className="block truncate text-14">
                      {row.parent ? `↳ ${row.title}` : row.title}
                    </Link>
                    <span className="block truncate text-12 text-muted">
                      {row.status}
                      {row.parent ? ` · ${titles.get(row.parent) ?? ''}` : ''}
                    </span>
                  </div>
                  <div className="relative h-11">
                    {view.today !== null && <span aria-hidden="true" className="absolute top-0 bottom-0 w-0.5 bg-stamp opacity-60" style={{ left: percent(view.today + 0.5, view.days) }} />}
                    <span
                      role="img"
                      aria-label={p.bar(row.title, day(row.from), day(row.to))}
                      title={p.bar(row.title, day(row.from), day(row.to))}
                      data-done={row.status === board.doneColumn || undefined}
                      className="absolute top-3 h-5 min-w-1.5 rounded-plate bg-accent shadow-pile data-done:bg-daily"
                      style={{ left: percent(row.offset, view.days), width: percent(row.length, view.days) }}
                    />
                  </div>
                </li>
              ))}
            </ol>
            {view.today !== null && (
              <p className="px-3 py-1.5 text-right text-12 text-stamp">
                {p.today} · {formatDate(new Date(), t.dates.day, t.locale)}
              </p>
            )}
          </div>
        </section>
      )}
      {view.unscheduled.length > 0 && (
        <section className="mt-7">
          <h2 className="eyebrow">{p.unscheduled}</h2>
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
