import { formatDate } from '@/shared/dates';
import { getMessages } from '@/shared/i18n/server';
import { TodaysDailyButton } from './TodaysDailyButton';
import styles from './desk.module.css';

interface Props {
  today: Date;
  exists: boolean;
  lastDate: Date | null;
  href: string;
}

export async function DailyCard({ today, exists, lastDate, href }: Props) {
  const t = await getMessages();
  return (
    <section className={`${styles.card} ${styles.dailyCard}`}>
      <div className={styles.label}>{t.desk.dailyLabel(formatDate(today, 'L', t.locale))}</div>
      <div className={`grotesk ${styles.cardTitle}`}>{exists ? t.desk.dailyDone : t.desk.dailyMissing}</div>
      {!exists && lastDate && <p className={`hand ${styles.note}`}>{t.desk.dailyNudge(formatDate(lastDate, t.dates.day, t.locale))}</p>}
      <div className={styles.dailyActions}>
        <TodaysDailyButton className={`grotesk ${styles.outlineButton} ${styles.primaryButton}`} />
        <a className={`grotesk ${styles.outlineButton}`} href={href}>
          {t.desk.dailyOpen}
        </a>
      </div>
    </section>
  );
}
