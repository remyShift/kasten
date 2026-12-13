import { defaultConfigPath } from '@/settings/settings';
import { findMissingVault, type MissingVault } from '@/settings/vault-folder';

/**
 * What the vault dialog needs while no vault is open, or null when the dialog cannot help: the config
 * file is broken in a way only a hand fixes, which the startup error explains (ADR 0022).
 */
export async function vaultSetupData(configPath = defaultConfigPath()): Promise<MissingVault | null> {
  try {
    return await findMissingVault(configPath);
  } catch (error) {
    console.error('[kasten] could not read the config file to find the vault', error);
    return null;
  }
}
