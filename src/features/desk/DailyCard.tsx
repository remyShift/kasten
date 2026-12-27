import type { ComponentType } from 'react';
import { formatDate } from '@/shared/dates';
import type { SharedMessages } from '@/shared/i18n/shared-messages';

export interface DailyButtonProps {
  className: string;
  first: boolean;
}

export type DailyButton = ComponentType<DailyButtonProps>;

interface Props {
  today: Date;
  daily: { exists: boolean; lastDate: Date | null; started: boolean; href: string } | null;
  messages: SharedMessages;
  DailyButton: DailyButton;
}

export function DailyCard({ today, daily, messages, DailyButton }: Props) {
  const first = isFirstDaily(daily);
  const openable = daily !== null && (daily.exists || daily.lastDate !== null);
  const title = dailyTitle(messages, daily);
  const hint = dailyHint(messages, daily);
  return (
    <section className="card relative border-t-6 border-t-daily px-5.5 py-5">
      <div className="eyebrow">{messages.desk.dailyLabel(formatDate(today, 'L', messages.locale))}</div>
      <div className="mt-2.5 font-grotesk text-24 font-bold">{title}</div>
      {hint && <p className="mt-2 font-hand text-23 leading-tight text-accent-text">{hint}</p>}
      {daily && (
        <div className="flex flex-wrap gap-x-2.5">
          <DailyButton className="btn btn-primary btn-lg mt-3.5" first={first} />
          {openable && (
            <a className="btn btn-lg mt-3.5" href={daily.href}>
              {messages.desk.dailyOpen}
            </a>
          )}
        </div>
      )}
    </section>
  );
}

function dailyTitle(messages: SharedMessages, daily: Props['daily']) {
  if (!daily) return messages.desk.dailyOffTitle;
  if (isFirstDaily(daily)) return messages.desk.dailyFirstTitle;
  return daily.exists ? messages.desk.dailyDone : messages.desk.dailyMissing;
}

function dailyHint(messages: SharedMessages, daily: Props['daily']) {
  if (!daily) return messages.desk.dailyOffHint;
  if (isFirstDaily(daily)) return messages.desk.dailyFirstHint;
  if (daily.exists || !daily.lastDate) return null;
  return messages.desk.dailyNudge(formatDate(daily.lastDate, messages.dates.day, messages.locale));
}

function isFirstDaily(daily: Props['daily']): boolean {
  return daily !== null && !daily.started;
}
