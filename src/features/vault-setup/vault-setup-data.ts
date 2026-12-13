import { defaultConfigPath } from '@/settings/settings';
import { findMissingVault, type MissingVault } from '@/settings/vault-folder';
import { getStartupError, isIndexReady, isIndexStarting, startIndexing } from '@/vault-index/index-service';

/**
 * What the vault dialog needs while no vault is open, or null when the dialog cannot help: the config
 * file is broken in a way only a hand fixes, which the startup error explains (ADR 0023).
 */
export async function vaultSetupData(configPath = defaultConfigPath()): Promise<MissingVault | null> {
  try {
    return await findMissingVault(configPath);
  } catch (error) {
    console.error('[kasten] could not read the config file to find the vault', error);
    return null;
  }
}

/**
 * Starts the index when nothing else will: the config names a vault folder that is there, nothing
 * failed and no start is under way. That is a folder that came back after the app started without it,
 * a drive plugged in again for instance; starting is what a restart would do (ADR 0001).
 */
export function startIndexIfIdle(): void {
  if (isIndexReady() || isIndexStarting() || getStartupError() !== null) return;
  startIndexing().catch((error: unknown) => console.error('[kasten] index startup failed:', error));
}
