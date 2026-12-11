import { fr } from '@/shared/i18n/fr';
import styles from './desk.module.css';

export function AskCard() {
  return (
    <section className={`${styles.ruled} ${styles.askCard}`}>
      <div className={styles.margin} aria-hidden="true" />
      <div className={styles.cardMeta}>
        <span>{fr.desk.askLabel}</span>
        <span>{fr.desk.askComingSoon}</span>
      </div>
      <label htmlFor="ask" className={`grotesk ${styles.askTitle}`}>
        {fr.desk.askTitle}
      </label>
      <input id="ask" className={styles.askInput} placeholder={fr.desk.askPlaceholder} disabled />
    </section>
  );
}
