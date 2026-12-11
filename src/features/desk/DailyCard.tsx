import { formatDate } from '@/shared/dates';
import { fr } from '@/shared/i18n/fr';
import { TodaysDailyButton } from './TodaysDailyButton';
import styles from './desk.module.css';

interface Props {
  today: Date;
  exists: boolean;
  lastDate: Date | null;
  href: string;
}

export function DailyCard({ today, exists, lastDate, href }: Props) {
  return (
    <section className={`${styles.card} ${styles.dailyCard}`}>
      <div className={styles.label}>{fr.desk.dailyLabel(formatDate(today, 'L', fr.locale))}</div>
      <div className={`grotesk ${styles.cardTitle}`}>{exists ? fr.desk.dailyDone : fr.desk.dailyMissing}</div>
      {!exists && lastDate && <p className={`hand ${styles.note}`}>{fr.desk.dailyNudge(formatDate(lastDate, 'D MMMM', fr.locale))}</p>}
      <div className={styles.dailyActions}>
        <TodaysDailyButton className={`grotesk ${styles.outlineButton} ${styles.primaryButton}`} />
        <a className={`grotesk ${styles.outlineButton}`} href={href}>
          {fr.desk.dailyOpen}
        </a>
      </div>
    </section>
  );
}
