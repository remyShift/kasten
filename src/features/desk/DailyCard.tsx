import { formatDate } from '@/shared/dates';
import { fr } from '@/shared/i18n/fr';
import styles from './desk.module.css';

interface Props {
  today: Date;
  locale: string;
  exists: boolean;
  lastDate: Date | null;
  href: string;
}

export function DailyCard({ today, locale, exists, lastDate, href }: Props) {
  return (
    <section className={`${styles.card} ${styles.dailyCard}`}>
      <div className={styles.label}>{fr.desk.dailyLabel(formatDate(today, 'L', locale))}</div>
      <div className={`grotesk ${styles.cardTitle}`}>{exists ? fr.desk.dailyDone : fr.desk.dailyMissing}</div>
      {!exists && lastDate && <p className={`hand ${styles.note}`}>{fr.desk.dailyNudge(formatDate(lastDate, 'D MMMM', locale))}</p>}
      <a className={`grotesk ${styles.outlineButton}`} href={href}>
        {fr.desk.dailyOpen}
      </a>
    </section>
  );
}
