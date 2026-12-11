import { getMessages } from '@/shared/i18n/server';
import styles from './desk.module.css';

interface Item {
  path: string;
  title: string;
  overdue: boolean;
  href: string;
}

export async function ShelfCard({ label, items }: { label: string; items: Item[] }) {
  const t = await getMessages();
  const anyOverdue = items.some((i) => i.overdue);
  return (
    <section className={styles.card}>
      <div className={styles.label}>{label.toUpperCase()}</div>
      {items.length === 0 ? (
        <p className={styles.text}>{t.desk.emptyShelf}</p>
      ) : (
        <ul className={styles.list}>
          {items.map((i) => (
            <li key={i.path} className={styles.listRow}>
              <a href={i.href} className={`${styles.grow} ${i.overdue ? styles.overdue : ''}`}>
                {i.title}
              </a>
            </li>
          ))}
        </ul>
      )}
      {anyOverdue && <p className={`hand ${styles.note}`}>{t.desk.overdueNote}</p>}
    </section>
  );
}
