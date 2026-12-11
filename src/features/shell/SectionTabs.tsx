'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Messages } from '@/shared/i18n/fr';
import styles from './header.module.css';

const SECTIONS: { href: string; label: keyof Messages['sections']; prefixes: string[] }[] = [
  { href: '/', label: 'desk', prefixes: [] },
  { href: '/drawer', label: 'drawer', prefixes: ['/drawer', '/notes'] },
  { href: '/corkboard', label: 'corkboard', prefixes: ['/corkboard'] },
  { href: '/archivist', label: 'archivist', prefixes: ['/archivist'] },
  { href: '/registers', label: 'registers', prefixes: ['/registers'] },
];

export function SectionTabs() {
  const pathname = usePathname();
  const t = useMessages();
  return (
    <nav aria-label={t.header.sectionsLabel} className={styles.tabs}>
      {SECTIONS.map((s) => {
        const current = s.href === '/' ? pathname === '/' : s.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
        return (
          <Link key={s.href} href={s.href} aria-current={current ? 'page' : undefined} className={`grotesk ${styles.tab} ${current ? styles.tabCurrent : ''}`}>
            {t.sections[s.label]}
          </Link>
        );
      })}
    </nav>
  );
}
