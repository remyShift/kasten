import { fr } from '@/shared/i18n/fr';
import styles from './desk.module.css';

interface PileNote {
  path: string;
  title: string;
  href: string;
  color: string;
  key: string;
}

const TILTS = ['-1.2deg', '0.9deg', '-0.5deg', '1.1deg'];

export function PileCard({ notes }: { notes: PileNote[] }) {
  return (
    <section className={styles.pile}>
      <div className={styles.label}>{fr.desk.pile}</div>
      {notes.map((n, i) => (
        <a key={n.path} href={n.href} className={styles.pileCard} style={{ borderTopColor: n.color, transform: `rotate(${TILTS[i % TILTS.length]})` }}>
          <div className={styles.pileMeta}>
            {n.key && `${n.key} · `}
            {n.path.split('/').slice(-2, -1)[0] ?? ''}
          </div>
          <div className={`grotesk ${styles.pileTitle}`}>{n.title}</div>
        </a>
      ))}
    </section>
  );
}
