import { NoteLink } from './context';
import { dayLabel } from './day-label';
import type { Messages } from './i18n/fr';
import type { TrackedTask } from './model';
import { historyByDay } from './task-days';
import { Undated } from './TaskLine';

/**
 * Never empty: the page shows no view without tasks, and a task without history still has a day,
 * its note's last change.
 */
export function HistoryView({ tasks, today, messages }: { tasks: TrackedTask[]; today: string; messages: Messages }) {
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
                <NoteLink path={entry.path}>{entry.title}</NoteLink>
                {!entry.dated && <Undated label={messages.pinned.undated} />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
