import type { Messages } from '@/shared/i18n/fr';
import { dayLabel } from './day-label';
import type { PinnedTask } from './pinned-data';
import type { FollowUp } from './task-days';
import { TaskLine, Undated } from './TaskLine';

/** The tasks of a pinned project left in a status longer than its tab allows, longest waiting first. */
export function FollowUpsView({
  followUps,
  rules,
  columns,
  today,
  t,
}: {
  followUps: FollowUp<PinnedTask>[];
  rules: Record<string, number>;
  columns: string[];
  today: string;
  t: Messages;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 font-hand text-20 leading-tight text-accent-text">
        {Object.entries(rules).map(([status, days]) => (
          <li key={status}>{t.pinned.rule(status, days)}</li>
        ))}
      </ul>
      {followUps.length === 0 ? (
        <p className="card px-5 py-4">{t.pinned.noFollowUps}</p>
      ) : (
        <ul className="card px-4 *:border-b *:border-dotted *:border-line *:last:border-b-0">
          {followUps.map((f) => (
            <TaskLine key={f.task.path} task={f.task} columns={columns}>
              <p className="mt-0.5 text-14 text-stamp">
                {t.pinned.waiting(f.days, f.task.status)} · {t.pinned.since(dayLabel(f.since, today, t))}
                {!f.dated && <Undated />}
              </p>
            </TaskLine>
          ))}
        </ul>
      )}
    </div>
  );
}
