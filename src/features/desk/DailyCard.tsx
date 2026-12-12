import { formatDate } from '@/shared/dates';
import { getMessages } from '@/shared/i18n/server';
import { TodaysDailyButton } from './TodaysDailyButton';

interface Props {
  today: Date;
  /**
   * Null when the vault has no daily notes set up. `started`: today's or an earlier daily was found,
   * or, in a vault-root setup, some note is named like one even where dailies are not looked for.
   */
  daily: { exists: boolean; lastDate: Date | null; started: boolean; href: string } | null;
}

export async function DailyCard({ today, daily }: Props) {
  const t = await getMessages();
  const first = daily !== null && !daily.started;
  const openable = daily !== null && (daily.exists || daily.lastDate !== null);
  const title = !daily ? t.desk.dailyOffTitle : first ? t.desk.dailyFirstTitle : daily.exists ? t.desk.dailyDone : t.desk.dailyMissing;
  const hint = !daily ? t.desk.dailyOffHint : first ? t.desk.dailyFirstHint : !daily.exists && daily.lastDate ? t.desk.dailyNudge(formatDate(daily.lastDate, t.dates.day, t.locale)) : null;
  return (
    <section className="card relative border-t-6 border-t-daily px-5.5 py-5">
      <div className="eyebrow">{t.desk.dailyLabel(formatDate(today, 'L', t.locale))}</div>
      <div className="mt-2.5 font-grotesk text-24 font-bold">{title}</div>
      {hint && <p className="mt-2 font-hand text-23 leading-tight text-accent-text">{hint}</p>}
      {daily && (
        <div className="flex flex-wrap gap-x-2.5">
          <TodaysDailyButton className="btn btn-primary btn-lg mt-3.5" first={first} />
          {openable && (
            <a className="btn btn-lg mt-3.5" href={daily.href}>
              {t.desk.dailyOpen}
            </a>
          )}
        </div>
      )}
    </section>
  );
}
