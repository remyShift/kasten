import { fr } from '@/shared/i18n/fr';
import styles from './desk.module.css';

interface Hub {
  path: string;
  title: string;
  count: number;
  href: string;
  color: string;
  key: string;
}

export function HubsCard({ hubs }: { hubs: Hub[] }) {
  return (
    <section className={styles.card}>
      <div className={styles.label}>{fr.desk.mostCited}</div>
      <ol className={styles.list}>
        {hubs.map((h) => (
          <li key={h.path} className={styles.listRow}>
            <b style={{ color: h.color }}>{h.key}</b>
            <a href={h.href} className={styles.grow}>
              {h.title}
            </a>
            <span className={styles.small}>{fr.desk.citations(h.count)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
