import Link from 'next/link';
import { CaptureDialog } from '@/features/capture/CaptureDialog';
import { SearchDialog } from '@/features/search/SearchDialog';
import { getMessages } from '@/shared/i18n/server';
import { LampToggle } from './LampToggle';
import { LanguageToggle } from './LanguageToggle';
import type { TabsLayout } from '@/settings/header-tabs';
import { SectionTabs, type ExtraTab } from './SectionTabs';

export async function SiteHeader({
  owner,
  noteCount,
  pinned,
  layout,
}: {
  owner: string;
  noteCount: number | null;
  pinned: ExtraTab[];
  layout: TabsLayout;
}) {
  const t = await getMessages();
  return (
    <header className="mx-auto max-w-page px-gutter pt-4.5">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <Link href="/" className="group flex items-center gap-4 hover:no-underline">
          <span className="border-2 border-edge bg-linear-to-b/srgb from-metal-light to-metal px-4 py-2 text-18 font-bold tracking-plate text-metal-ink shadow-plate group-hover:translate-px group-hover:shadow-plate-hover group-active:translate-1 group-active:shadow-plate-pressed">
            <span className="font-grotesk">{t.header.plate(owner)}</span>
          </span>
          {noteCount !== null && (
            <span className="text-13 leading-cozy text-muted max-md:hidden">
              {t.header.noteCount(noteCount)}
              <br />
              {t.header.noteCountJoke}
            </span>
          )}
        </Link>
        <div className="flex items-center gap-2.5">
          <SearchDialog />
          <CaptureDialog className="btn btn-primary btn-lg" />
          <SettingsLink label={t.header.settings} />
          <LampToggle />
          <LanguageToggle />
        </div>
      </div>
      <SectionTabs pinned={pinned} layout={layout} />
    </header>
  );
}

function SettingsLink({ label }: { label: string }) {
  return (
    <Link href="/settings" className="icon-btn" aria-label={label} title={label}>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
        <circle cx="15" cy="6" r="2" />
        <circle cx="9" cy="12" r="2" />
        <circle cx="17" cy="18" r="2" />
      </svg>
    </Link>
  );
}
