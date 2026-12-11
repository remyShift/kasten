'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { fr } from '@/shared/i18n/fr';
import styles from './header.module.css';

const SECTIONS = [
  { href: '/', label: fr.sections.desk, prefixes: [] },
  { href: '/drawer', label: fr.sections.drawer, prefixes: ['/drawer', '/notes'] },
  { href: '/corkboard', label: fr.sections.corkboard, prefixes: ['/corkboard'] },
  { href: '/archivist', label: fr.sections.archivist, prefixes: ['/archivist'] },
  { href: '/registers', label: fr.sections.registers, prefixes: ['/registers'] },
];

export function SectionTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label={fr.header.sectionsLabel} className={styles.tabs}>
      {SECTIONS.map((s) => {
        const current = s.href === '/' ? pathname === '/' : s.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
        return (
          <Link key={s.href} href={s.href} aria-current={current ? 'page' : undefined} className={`grotesk ${styles.tab} ${current ? styles.tabCurrent : ''}`}>
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
