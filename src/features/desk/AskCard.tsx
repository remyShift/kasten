import Form from 'next/form';
import { getMessages } from '@/shared/i18n/server';
import styles from './desk.module.css';

/** Takes the question to the archivist page, where it is asked with one click. */
export async function AskCard() {
  const t = await getMessages();
  return (
    <Form action="/archivist" className={`${styles.ruled} ${styles.askCard}`}>
      <div className={styles.margin} aria-hidden="true" />
      <div className={styles.cardMeta}>
        <span>{t.desk.askLabel}</span>
        <span>{t.desk.askHint}</span>
      </div>
      <label htmlFor="ask" className={`grotesk ${styles.askTitle}`}>
        {t.desk.askTitle}
      </label>
      <input id="ask" name="q" className={styles.askInput} placeholder={t.desk.askPlaceholder} required autoComplete="off" />
      <button type="submit" className={styles.visuallyHidden}>
        {t.desk.askSubmit}
      </button>
    </Form>
  );
}
