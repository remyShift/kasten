import Form from 'next/form';
import { fr } from '@/shared/i18n/fr';
import styles from './desk.module.css';

/** Sends the question to the archivist page, which asks it with the default mode. */
export function AskCard() {
  return (
    <Form action="/archivist" className={`${styles.ruled} ${styles.askCard}`}>
      <div className={styles.margin} aria-hidden="true" />
      <div className={styles.cardMeta}>
        <span>{fr.desk.askLabel}</span>
        <span>{fr.desk.askHint}</span>
      </div>
      <label htmlFor="ask" className={`grotesk ${styles.askTitle}`}>
        {fr.desk.askTitle}
      </label>
      <input id="ask" name="q" className={styles.askInput} placeholder={fr.desk.askPlaceholder} required autoComplete="off" />
      <button type="submit" className={styles.visuallyHidden}>
        {fr.desk.askSubmit}
      </button>
    </Form>
  );
}
