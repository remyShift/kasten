'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Messages } from '@/shared/i18n/fr';
import { decodeSegments } from '@/shared/routes';

const SECTIONS: { href: string; label: keyof Messages['sections']; prefixes: string[] }[] = [
  { href: '/', label: 'desk', prefixes: [] },
  { href: '/drawer', label: 'drawer', prefixes: ['/drawer', '/notes'] },
  { href: '/corkboard', label: 'corkboard', prefixes: ['/corkboard'] },
  { href: '/archivist', label: 'archivist', prefixes: ['/archivist'] },
  { href: '/registers', label: 'registers', prefixes: ['/registers'] },
];

const TAB =
  'flex-none rounded-t-tab border border-b-0 border-line bg-card px-4.5 pt-2.5 pb-2.25 font-grotesk text-15 font-bold whitespace-nowrap text-ink hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:px-5 aria-[current=page]:pt-3.5 aria-[current=page]:pb-2.75 aria-[current=page]:text-on-accent';

/** A path as the router may give it, encoded or not, in one comparable form. */
const decoded = (path: string) => decodeSegments(path.split('/'));

/** The site's sections, then a tab for each project the config pins (ADR 0012), which the server passes in. */
export function SectionTabs({ pinned }: { pinned: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const t = useMessages();
  return (
    <nav aria-label={t.header.sectionsLabel} className="mt-4.5 flex items-end gap-1.5 overflow-x-auto border-b-3 border-accent">
      {SECTIONS.map((s) => {
        const current = s.href === '/' ? pathname === '/' : s.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
        return (
          <Link key={s.href} href={s.href} aria-current={current ? 'page' : undefined} className={TAB}>
            {t.sections[s.label]}
          </Link>
        );
      })}
      {pinned.map((p) => {
        const current = decoded(pathname) === decoded(p.href) || decoded(pathname).startsWith(`${decoded(p.href)}/`);
        return (
          <Link key={p.href} href={p.href} aria-current={current ? 'page' : undefined} className={TAB}>
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
