import { LOCKED_CONFIG_KEYS, readConfigForEdit, type RawConfig } from '@/settings/config-writer';
import { configuredVaultDir, defaultConfigPath } from '@/settings/settings';
import { getIndex, getStartupError } from '@/vault-index/index-service';

/** What the settings page shows and edits (ADR 0018). */
export interface SettingsFormData {
  /** The config as written in the file, unknown keys included and no default filled in. */
  config: RawConfig;
  version: string;
  /** Keys the page shows and never changes: they run a command or send the vault elsewhere. */
  lockedKeys: string[];
  restartNeeded: boolean;
  /** Where the file is, to change the locked keys by hand. */
  configPath: string;
}

/** The config file as written, its Version, and what the page needs around it. */
export async function settingsFormData(configPath = defaultConfigPath()): Promise<SettingsFormData> {
  const { config, version } = await readConfigForEdit(configPath);
  return {
    config,
    version,
    lockedKeys: [...LOCKED_CONFIG_KEYS],
    restartNeeded: restartNeeded(config, configPath),
    configPath,
  };
}

/**
 * Whether only a restart applies the config: it names a vault other than the one the app runs on, or
 * the app could not start at all, and the page is where that config gets fixed.
 */
export function restartNeeded(config: RawConfig, configPath = defaultConfigPath()): boolean {
  if (getStartupError() !== null) return true;
  if (typeof config.vaultDir !== 'string') return false;
  return configuredVaultDir(configPath, config.vaultDir) !== getIndex().settings.vaultDir;
}
