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
  colors,
  today,
  messages,
}: {
  followUps: FollowUp<PinnedTask>[];
  rules: Record<string, number>;
  columns: string[];
  colors: Record<string, string>;
  today: string;
  messages: Messages;
}) {
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-wrap gap-x-5 gap-y-1 font-hand text-20 leading-tight text-accent-text">
        {Object.entries(rules).map(([status, days]) => (
          <li key={status}>{messages.pinned.rule(status, days)}</li>
        ))}
      </ul>
      {followUps.length === 0 ? (
        <p className="card px-5 py-4">{messages.pinned.noFollowUps}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {followUps.map((followUp) => (
            <TaskLine key={followUp.task.path} task={followUp.task} columns={columns} colors={colors} today={today}>
              <p className="mt-0.5 text-14 text-stamp">
                {messages.pinned.waiting(followUp.days, followUp.task.status)} ·{' '}
                {messages.pinned.since(dayLabel(followUp.since, today, messages))}
                {!followUp.dated && <Undated label={messages.pinned.undated} />}
              </p>
            </TaskLine>
          ))}
        </ul>
      )}
    </div>
  );
}
