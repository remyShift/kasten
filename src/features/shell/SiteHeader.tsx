import Link from 'next/link';
import { SiteCaptureDialog } from '@/features/capture/SiteCaptureDialog';
import { SearchDialog } from '@/features/search/SearchDialog';
import { getMessages } from '@/shared/i18n/server';
import { LampToggle } from './LampToggle';
import { LanguageToggle } from './LanguageToggle';
import { NamePlate } from './NamePlate';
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
  const messages = await getMessages();
  return (
    <header className="mx-auto max-w-page px-gutter pt-4.5">
      <div className="flex flex-wrap items-center justify-between gap-3.5">
        <NamePlate owner={owner} noteCount={noteCount} href="/" messages={messages} Link={Link} />
        <div className="flex items-center gap-2.5">
          <SearchDialog />
          <SiteCaptureDialog className="btn btn-primary btn-lg" />
          <SettingsLink label={messages.header.settings} />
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
