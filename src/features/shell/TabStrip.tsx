import type { LinkComponent } from '@/shared/ui/link';

export interface Tab {
  href: string;
  label: string;
  current: boolean;
}

const TAB =
  'flex-none border-2 border-b-0 border-edge bg-card px-4.5 pt-2.5 pb-2.25 font-grotesk text-15 font-bold whitespace-nowrap text-ink hover:no-underline aria-[current=page]:bg-accent aria-[current=page]:px-5 aria-[current=page]:pt-3.5 aria-[current=page]:pb-2.75 aria-[current=page]:text-on-accent';

/** The header's tabs: the site's, and those of the Obsidian plugin (ADR 0041). */
export function TabStrip({ label, tabs, Link }: { label: string; tabs: Tab[]; Link: LinkComponent }) {
  return (
    <nav aria-label={label} className="mt-4.5 flex items-end gap-1.5 overflow-x-auto border-b-3 border-accent">
      {tabs.map((tab) => (
        <Link key={tab.href} href={tab.href} aria-current={tab.current ? 'page' : undefined} className={TAB}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
