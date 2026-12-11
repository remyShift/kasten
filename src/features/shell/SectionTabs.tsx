'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { fr } from '@/shared/i18n/fr';
import styles from './header.module.css';

const SECTIONS = [
  { href: '/', label: fr.sections.desk, ready: true, prefixes: [] },
  { href: '/drawer', label: fr.sections.drawer, ready: true, prefixes: ['/drawer', '/notes'] },
  { href: '/corkboard', label: fr.sections.corkboard, ready: false, prefixes: ['/corkboard'] },
  { href: '/archivist', label: fr.sections.archivist, ready: false, prefixes: ['/archivist'] },
  { href: '/registers', label: fr.sections.registers, ready: false, prefixes: ['/registers'] },
];

export function SectionTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label={fr.header.sectionsLabel} className={styles.tabs}>
      {SECTIONS.map((s) => {
        const current = s.href === '/' ? pathname === '/' : s.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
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
