'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMessages } from '@/shared/i18n/use-messages';
import type { Messages } from '@/shared/i18n/fr';
import { arrangedTabs, type SectionTab, type TabsLayout } from '@/settings/header-tabs';
import { decodeSegments } from '@/shared/routes';
import { TabStrip } from './TabStrip';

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

/**
 * The site's sections and a tab for each pinned folder (ADR 0012) and active plugin (ADR 0031), in the
 * order the config gives, without the tabs it hides (ADR 0032).
 */
export function SectionTabs({ pinned, layout }: { pinned: ExtraTab[]; layout: TabsLayout }) {
  const pathname = usePathname();
  const messages = useMessages();
  const sections = SECTIONS.map(({ href, label, prefixes }) => ({
    id: label,
    href,
    label: messages.sections[label],
    current:
      href === '/'
        ? pathname === '/'
        : prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)),
  }));
  const others = pinned.map((tab) => ({ ...tab, current: isOpen(pathname, tab.href) }));
  const shown = arrangedTabs([...sections, ...others], layout).filter((tab) => !tab.hidden);
  return <TabStrip label={messages.header.sectionsLabel} tabs={shown} Link={Link} />;
}

/** Whether the page at this path is the tab's, the router giving the path encoded or not. */
function isOpen(pathname: string, href: string): boolean {
  const path = decodeSegments(pathname.split('/'));
  const tab = decodeSegments(href.split('/'));
  return path === tab || path.startsWith(`${tab}/`);
}
