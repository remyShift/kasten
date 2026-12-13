import { pinnedTabs } from '@/features/pinned/pinned-data';
import { SiteHeader } from '@/features/shell/SiteHeader';
import { StartupFailure } from '@/features/vault-setup/StartupFailure';
import { vaultSetupData } from '@/features/vault-setup/vault-setup-data';
import { VaultSetupDialog } from '@/features/vault-setup/VaultSetupDialog';
import { getIndex, isIndexReady } from '@/vault-index/index-service';

type HeaderData = { owner: string; noteCount: number | null; pinned: { href: string; label: string }[] };

function headerData(): HeaderData {
  try {
    const { db, settings } = getIndex();
    const pinned = pinnedTabs(settings).map(({ href, label }) => ({ href, label }));
    return {
      owner: settings.owner,
      noteCount: db.prepare('SELECT COUNT(*) FROM notes').pluck().get() as number,
      pinned,
    };
  } catch {
    return { owner: '', noteCount: null, pinned: [] };
  }
}

/**
 * Every page, under the header. While no vault is open the pages that read it render nothing: this
 * shows the vault dialog in their place, or, when the dialog cannot fix the config, why the app could
 * not start, above the page, so the settings page still shows its form to fix it (ADR 0023).
 */
export default async function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { owner, noteCount, pinned } = headerData();
  return (
    <>
      <SiteHeader owner={owner} noteCount={noteCount} pinned={pinned} />
      {isIndexReady() ? children : <NoVault>{children}</NoVault>}
    </>
  );
}

async function NoVault({ children }: Readonly<{ children: React.ReactNode }>) {
  const missingVault = await vaultSetupData();
  if (missingVault) return <VaultSetupDialog {...missingVault} />;
  return (
    <>
      <StartupFailure />
      {children}
    </>
  );
}
