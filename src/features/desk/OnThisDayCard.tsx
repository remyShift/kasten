import { getMessages } from '@/shared/i18n/server';
import styles from './desk.module.css';

export async function OnThisDayCard({ title, href }: { title: string; href: string }) {
  const t = await getMessages();
  return (
    <section className={styles.card}>
      <svg aria-hidden="true" width="22" height="48" viewBox="0 0 22 48" className={styles.clip} fill="none" stroke="#8F8A80" strokeWidth="2">
        <path d="M6 14V36a5 5 0 0010 0V8a3.5 3.5 0 00-7 0v26" />
      </svg>
      <div className={styles.label}>{t.desk.onThisDay}</div>
      <div className={`grotesk ${styles.cardTitle}`}>{title}</div>
      <p className={styles.text}>{t.desk.onThisDayText}</p>
      <a href={href} className={styles.accentLink}>
        {t.desk.open}
      </a>
    </section>
  );
}
