import Link from 'next/link';
import { fr } from '@/shared/i18n/fr';
import { LampToggle } from './LampToggle';
import { SectionTabs } from './SectionTabs';
import styles from './header.module.css';

export function SiteHeader({ owner, noteCount }: { owner: string; noteCount: number | null }) {
  return (
    <header className={styles.header}>
      <div className={styles.top}>
        <Link href="/" className={styles.brand}>
          <span className={styles.plate}>
            <span className="grotesk">{fr.header.drawerPlate(owner)}</span>
          </span>
          {noteCount !== null && (
            <span className={styles.subtitle}>
              {fr.header.noteCount(noteCount)}
              <br />
              {fr.header.noteCountJoke}
            </span>
          )}
        </Link>
        <div className={styles.actions}>
          <button type="button" className={styles.search} disabled title={fr.header.comingSoon}>
            <span>{fr.header.search}</span>
            <kbd>⌘K</kbd>
          </button>
          <button type="button" className={`grotesk ${styles.newNote}`} disabled title={fr.header.comingSoon}>
            {fr.header.newNote}
          </button>
          <LampToggle />
        </div>
      </div>
      <SectionTabs />
    </header>
  );
}
