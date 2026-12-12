import Link from 'next/link';
import type { Messages } from '@/shared/i18n/fr';
import { noteHref } from '@/shared/routes';
import { dayLabel } from './day-label';
import type { PinnedTask } from './pinned-data';
import { historyByDay } from './task-days';
import { Undated } from './TaskLine';

/** The status changes of every task of a pinned project, day by day. */
export function HistoryView({ tasks, today, t }: { tasks: PinnedTask[]; today: string; t: Messages }) {
  const days = historyByDay(tasks);
  if (days.length === 0) return <p className="card px-5 py-4">{t.pinned.noHistory}</p>;
  return (
    <div className="flex flex-col gap-6">
      {days.map((day) => (
        <section key={day.day} aria-label={dayLabel(day.day, today, t)}>
          <h2 className="font-grotesk text-18 font-bold first-letter:uppercase">{dayLabel(day.day, today, t)}</h2>
          <ul className="card mt-2 px-4 py-1.5 *:border-b *:border-dotted *:border-line *:last:border-b-0">
            {day.entries.map((entry, i) => (
              <li key={`${entry.path}-${i}`} className="py-1.5">
                <span className="font-grotesk font-bold">{t.pinned.field(entry.status)}</span>{' '}
                <Link href={noteHref(entry.path)}>{entry.title}</Link>
                {!entry.dated && <Undated />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
