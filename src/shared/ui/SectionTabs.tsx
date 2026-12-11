'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { fr } from '@/shared/i18n/fr';
import styles from './header.module.css';

const SECTIONS = [
  { href: '/', label: fr.sections.desk, ready: true },
  { href: '/drawer', label: fr.sections.drawer, ready: false },
  { href: '/corkboard', label: fr.sections.corkboard, ready: false },
  { href: '/archivist', label: fr.sections.archivist, ready: false },
  { href: '/registers', label: fr.sections.registers, ready: false },
];

export function SectionTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label={fr.header.sectionsLabel} className={styles.tabs}>
      {SECTIONS.map((s) => {
        const current = s.href === '/' ? pathname === '/' : pathname.startsWith(s.href);
        if (!s.ready) {
          return (
            <span key={s.href} className={`grotesk ${styles.tab} ${styles.tabSoon}`} aria-disabled="true" title={fr.header.comingSoon}>
              {s.label}
            </span>
          );
        }
        return (
          <Link key={s.href} href={s.href} aria-current={current ? 'page' : undefined} className={`grotesk ${styles.tab} ${current ? styles.tabCurrent : ''}`}>
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
