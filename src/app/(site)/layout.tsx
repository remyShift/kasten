import { pinnedTabs } from '@/features/pinned/pinned-data';
import type { ExtraTab } from '@/features/shell/SectionTabs';
import { SiteHeader } from '@/features/shell/SiteHeader';
import { pinnedTabId, pluginTabId, type TabsLayout } from '@/settings/header-tabs';
import { StartupNotice } from '@/features/vault-setup/StartupNotice';
import { startIndexIfIdle, vaultSetupData } from '@/features/vault-setup/vault-setup-data';
import { VaultSetupDialog } from '@/features/vault-setup/VaultSetupDialog';
import { getIndex, isIndexReady } from '@/vault-index/index-service';
import { pluck } from '@/vault-index/sqlite';

type HeaderData = { owner: string; noteCount: number | null; pinned: ExtraTab[]; layout: TabsLayout };

function headerData(): HeaderData {
  try {
    const { db, settings } = getIndex();
    const pinned = [
      ...pinnedTabs(settings).map(({ folder, href, label }) => ({ id: pinnedTabId(folder), href, label })),
      ...settings.plugins.map(({ id, tabLabel }) => ({
        id: pluginTabId(id),
        href: `/plugins/${encodeURIComponent(id)}`,
        label: tabLabel,
      })),
    ];
    return {
      owner: settings.owner,
      noteCount: pluck(db.prepare('SELECT COUNT(*) FROM notes')).get() as number,
      pinned,
      layout: settings.tabs,
    };
  } catch {
    return { owner: '', noteCount: null, pinned: [], layout: { order: [], hidden: [] } };
  }
}

/**
 * While no vault is open the pages that read it render nothing: this shows the vault dialog in their
 * place, or, when the config names a vault, why the app could not start (or that it is starting),
 * above the page, so the settings page still shows its form (ADR 0023).
 */
export default async function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const header = headerData();
  return (
    <>
      <SiteHeader {...header} />
      {isIndexReady() ? children : <NoVault>{children}</NoVault>}
    </>
  );
}

async function NoVault({ children }: Readonly<{ children: React.ReactNode }>) {
  const missingVault = await vaultSetupData();
  if (missingVault) return <VaultSetupDialog {...missingVault} />;
  startIndexIfIdle();
  return (
    <>
      <StartupNotice />
      {children}
    </>
  );
}
