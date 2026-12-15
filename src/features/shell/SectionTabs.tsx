'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Messages } from '@/shared/i18n/fr';
import { arrangedTabs, type SectionTab, type TabsLayout } from '@/settings/header-tabs';
import { decodeSegments } from '@/shared/routes';

/** A pinned or plugin tab, which the server passes in. */
export interface ExtraTab {
  id: string;
  href: string;
  label: string;
}

const SECTIONS: { href: string; label: SectionTab & keyof Messages['sections']; prefixes: string[] }[] = [
  { href: '/', label: 'desk', prefixes: [] },
  { href: '/drawer', label: 'drawer', prefixes: ['/drawer', '/notes'] },
  { href: '/corkboard', label: 'corkboard', prefixes: ['/corkboard'] },
  { href: '/projects', label: 'projects', prefixes: ['/projects'] },
  { href: '/archivist', label: 'archivist', prefixes: ['/archivist'] },
  { href: '/registers', label: 'registers', prefixes: ['/registers'] },
];

const TAB =
  'flex-none border-2 border-b-0 border-edge bg-card px-4.5 pt-2.5 pb-2.25 font-grotesk text-15 font-bold whitespace-nowrap text-ink hover:no-underline aria-[current=page]:bg-accent aria-[current=page]:px-5 aria-[current=page]:pt-3.5 aria-[current=page]:pb-2.75 aria-[current=page]:text-on-accent';

/**
 * The site's sections and a tab for each pinned folder (ADR 0012) and active plugin (ADR 0031), in the
 * order the config gives, without the tabs it hides (ADR 0032).
 */
export function SectionTabs({ pinned, layout }: { pinned: ExtraTab[]; layout: TabsLayout }) {
  const pathname = usePathname();
  const t = useMessages();
  const sections = SECTIONS.map((s) => ({
    id: s.label,
    href: s.href,
    label: t.sections[s.label],
    current: s.href === '/' ? pathname === '/' : s.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`)),
  }));
  const others = pinned.map((tab) => ({ ...tab, current: isOpen(pathname, tab.href) }));
  const shown = arrangedTabs([...sections, ...others], layout).filter((tab) => !tab.hidden);
  return (
    <nav
      aria-label={t.header.sectionsLabel}
      className="mt-4.5 flex items-end gap-1.5 overflow-x-auto border-b-3 border-accent"
    >
      {shown.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.current ? 'page' : undefined} className={TAB}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** Whether the page at this path is the tab's, the router giving the path encoded or not. */
function isOpen(pathname: string, href: string): boolean {
  const path = decodeSegments(pathname.split('/'));
  const tab = decodeSegments(href.split('/'));
  return path === tab || path.startsWith(`${tab}/`);
}
