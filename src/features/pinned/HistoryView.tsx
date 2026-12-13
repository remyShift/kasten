import Link from 'next/link';
import type { Messages } from '@/shared/i18n/fr';
import { noteHref } from '@/shared/routes';
import { dayLabel } from './day-label';
import type { PinnedTask } from './pinned-data';
import { historyByDay } from './task-days';
import { Undated } from './TaskLine';

/**
 * The status changes of every task of a pinned project, day by day. Never empty: the page shows no
 * view without tasks, and a task without history still has a day, its note's last change.
 */
export function HistoryView({ tasks, today, messages }: { tasks: PinnedTask[]; today: string; messages: Messages }) {
  const days = historyByDay(tasks);
  return (
    <div className="flex flex-col gap-10">
      {days.map((day) => (
        <section key={day.day} aria-label={dayLabel(day.day, today, messages)}>
          <h2 className="font-grotesk text-22 font-bold first-letter:uppercase">
            {dayLabel(day.day, today, messages)}
          </h2>
          <ul className="card dotted-rows mt-3 px-4 py-1.5 *:last:border-b-0">
            {day.entries.map((entry, order) => (
              <li key={`${entry.path}-${order}`} className="py-1.5">
                <span className="font-grotesk font-bold">{messages.pinned.field(entry.status)}</span>{' '}
                <Link href={noteHref(entry.path)}>{entry.title}</Link>
                {!entry.dated && <Undated label={messages.pinned.undated} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
