import { defaultConfigPath } from '@/settings/settings';
import { findMissingVault, type MissingVault } from '@/settings/vault-folder';
import { getStartupError, isIndexReady, isIndexStarting, startIndexing } from '@/vault-index/index-service';

export async function vaultSetupData(configPath = defaultConfigPath()): Promise<MissingVault | null> {
  try {
    return await findMissingVault(configPath);
  } catch (error) {
    console.error('[kasten] could not read the config file to find the vault', error);
    return null;
  }
}

export function startIndexIfIdle(): void {
  if (isIndexReady() || isIndexStarting() || getStartupError() !== null) return;
  startIndexing().catch((error: unknown) => console.error('[kasten] index startup failed:', error));
}
