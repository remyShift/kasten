import type { ComponentType } from 'react';
import { formatDate } from '@/shared/dates';
import type { SharedMessages } from '@/shared/i18n/shared-messages';

export interface DailyButtonProps {
  className: string;
  /** The vault holds no daily yet: this one starts them. */
  first: boolean;
}

/** Writes today's daily, each caller its own way. */
export type DailyButton = ComponentType<DailyButtonProps>;

interface Props {
  today: Date;
  /**
   * Null when the vault has no daily notes set up. `started`: today's or an earlier daily was found,
   * or, in a vault-root setup, some note is named like one even where dailies are not looked for.
   */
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

/** Nothing shows the owner keeps dailies yet (see `started`): the card invites to start the first one. */
function isFirstDaily(daily: Props['daily']): boolean {
  return daily !== null && !daily.started;
}
