import Link from 'next/link';
import { CaptureDialog } from '@/features/capture/CaptureDialog';
import { SearchDialog } from '@/features/search/SearchDialog';
import { getMessages } from '@/shared/i18n/server';
import { LampToggle } from './LampToggle';
import { LanguageToggle } from './LanguageToggle';
import { SectionTabs } from './SectionTabs';
import styles from './header.module.css';

export async function SiteHeader({ owner, noteCount }: { owner: string; noteCount: number | null }) {
  const t = await getMessages();
  return (
    <header className={styles.header}>
      <div className={styles.top}>
        <Link href="/" className={styles.brand}>
          <span className={styles.plate}>
            <span className="grotesk">{t.header.drawerPlate(owner)}</span>
          </span>
          {noteCount !== null && (
            <span className={styles.subtitle}>
              {t.header.noteCount(noteCount)}
              <br />
              {t.header.noteCountJoke}
            </span>
          )}
        </Link>
        <div className={styles.actions}>
          <SearchDialog />
          <CaptureDialog className={`grotesk ${styles.newNote}`} />
          <LampToggle />
          <LanguageToggle />
        </div>
      </div>
      <SectionTabs />
    </header>
  );
}
