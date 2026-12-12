import { formatDate } from '@/shared/dates';
import { getMessages } from '@/shared/i18n/server';
import { TodaysDailyButton } from './TodaysDailyButton';

interface Props {
  today: Date;
  exists: boolean;
  lastDate: Date | null;
  href: string;
}

export async function DailyCard({ today, exists, lastDate, href }: Props) {
  const t = await getMessages();
  return (
    <section className="card relative border-t-6 border-t-daily px-5.5 py-5">
      <div className="eyebrow">{t.desk.dailyLabel(formatDate(today, 'L', t.locale))}</div>
      <div className="mt-2.5 font-grotesk text-24 font-bold">{exists ? t.desk.dailyDone : t.desk.dailyMissing}</div>
      {!exists && lastDate && <p className="mt-2 font-hand text-23 leading-tight text-accent-text">{t.desk.dailyNudge(formatDate(lastDate, t.dates.day, t.locale))}</p>}
      <div className="flex flex-wrap gap-x-2.5">
        <TodaysDailyButton className="btn btn-primary btn-lg mt-3.5" />
        <a className="btn btn-lg mt-3.5" href={href}>
          {t.desk.dailyOpen}
        </a>
      </div>
    </section>
  );
}
