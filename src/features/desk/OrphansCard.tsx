import { fr } from '@/shared/i18n/fr';
import styles from './desk.module.css';

export function OrphansCard({ orphans, captured }: { orphans: number; captured: number | null }) {
  return (
    <section className={styles.card}>
      <div className={styles.label}>{fr.desk.toFile}</div>
      <div className={styles.stamp}>{fr.desk.orphansStamp(orphans)}</div>
      <p className={styles.text}>{fr.desk.orphansText(orphans)}</p>
      {captured !== null && captured > 0 && <div className={styles.label}>{fr.desk.captured(captured)}</div>}
    </section>
  );
}
