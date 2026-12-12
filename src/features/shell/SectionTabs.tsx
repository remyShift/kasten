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
  { href: '/projects', label: 'projects', prefixes: ['/projects'] },
  { href: '/archivist', label: 'archivist', prefixes: ['/archivist'] },
  { href: '/registers', label: 'registers', prefixes: ['/registers'] },
];

const TAB =
  'flex-none rounded-t-tab border border-b-0 border-line bg-card px-4.5 pt-2.5 pb-2.25 font-grotesk text-15 font-bold whitespace-nowrap text-ink hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:px-5 aria-[current=page]:pt-3.5 aria-[current=page]:pb-2.75 aria-[current=page]:text-on-accent';

/** The site's sections, then a tab for each project the config pins (ADR 0012), which the server passes in. */
export function SectionTabs({ pinned }: { pinned: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const t = useMessages();
  return (
    <nav
      aria-label={t.header.sectionsLabel}
      className="mt-4.5 flex items-end gap-1.5 overflow-x-auto border-b-3 border-accent"
    >
      {SECTIONS.map((s) => {
        const current =
          s.href === '/' ? pathname === '/' : s.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
        return (
          <Link key={s.href} href={s.href} aria-current={current ? 'page' : undefined} className={TAB}>
            {t.sections[s.label]}
          </Link>
        );
      })}
      {pinned.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={isOpen(pathname, tab.href) ? 'page' : undefined}
          className={TAB}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** Whether the page at this path is the tab's, the router giving the path encoded or not. */
function isOpen(pathname: string, href: string): boolean {
  const [path, tab] = [pathname, href].map((address) => decodeSegments(address.split('/')));
  return path === tab || path.startsWith(`${tab}/`);
}
