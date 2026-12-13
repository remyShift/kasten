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
 * Every page, under the header. While no vault is open the page renders nothing, and this shows in its
 * place the vault dialog, or why the app could not start when the dialog cannot fix it (ADR 0022).
 */
export default async function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { owner, noteCount, pinned } = headerData();
  return (
    <>
      <SiteHeader owner={owner} noteCount={noteCount} pinned={pinned} />
      {isIndexReady() ? children : <NoVault />}
    </>
  );
}

async function NoVault() {
  const missingVault = await vaultSetupData();
  return missingVault ? <VaultSetupDialog {...missingVault} /> : <StartupFailure />;
}
