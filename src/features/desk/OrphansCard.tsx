import { getMessages } from '@/shared/i18n/server';
import styles from './desk.module.css';

export async function OrphansCard({ orphans, captured }: { orphans: number; captured: number | null }) {
  const t = await getMessages();
  return (
    <section className={styles.card}>
      <div className={styles.label}>{t.desk.toFile}</div>
      <div className={styles.stamp}>{t.desk.orphansStamp(orphans)}</div>
      <p className={styles.text}>{t.desk.orphansText(orphans)}</p>
      {captured !== null && captured > 0 && <div className={styles.label}>{t.desk.captured(captured)}</div>}
    </section>
  );
}
