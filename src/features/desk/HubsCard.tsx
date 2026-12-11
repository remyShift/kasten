import { getMessages } from '@/shared/i18n/server';
import styles from './desk.module.css';

interface Hub {
  path: string;
  title: string;
  count: number;
  href: string;
  color: string;
  key: string;
}

export async function HubsCard({ hubs }: { hubs: Hub[] }) {
  const t = await getMessages();
  return (
    <section className={styles.card}>
      <div className={styles.label}>{t.desk.mostCited}</div>
      <ol className={styles.list}>
        {hubs.map((h) => (
          <li key={h.path} className={styles.listRow}>
            <b style={{ color: h.color }}>{h.key}</b>
            <a href={h.href} className={styles.grow}>
              {h.title}
            </a>
            <span className={styles.small}>{t.desk.citations(h.count)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
