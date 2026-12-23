import { LOCKED_CONFIG_KEYS, readConfigForEdit, type RawConfig } from '@/settings/config-writer';
import { configuredVaultDir, defaultConfigPath } from '@/settings/settings';
import { folderOwnership } from '@/plugins/installer';
import type { PluginSetting } from '@/plugins/manifest';
import { listPlugins, pluginsDir, type Activation, type PluginStatus } from '@/plugins/registry';
import type { DeducedDateFormat } from '@/vault-index/date-format';
import { getIndex, getStartupError, isIndexReady } from '@/vault-index/index-service';

export interface SettingsFormData {
  /** As written in the file: unknown keys included, no default filled in. */
  config: RawConfig;
  version: string;
  /** Shown, never changed by the page: they run a command or send the vault elsewhere. */
  lockedKeys: string[];
  restartNeeded: boolean;
  /** Where the file is, to change the locked keys by hand. */
  configPath: string;
  /** The plugins installed by hand, checked against the file as written (ADR 0031). */
  plugins: PluginListing[];
  pluginsDir: string;
  /** In force while the config names no date format (ADR 0048); null while no vault is open. */
  deducedDateFormat: DeducedDateFormat | null;
}

export interface PluginListing {
  id: string;
  name: string | null;
  version: string | null;
  /** As the registry lists it; null for a folder put or changed by hand, which nobody vouches for. */
  author: string | null;
  /** What activating it records; null when its folder cannot be hashed. */
  hash: string | null;
  status: PluginStatus;
  declared: PluginSetting[];
}

export async function settingsFormData(configPath = defaultConfigPath()): Promise<SettingsFormData> {
  const { config, version } = await readConfigForEdit(configPath);
  return {
    config,
    version,
    lockedKeys: [...LOCKED_CONFIG_KEYS],
    restartNeeded: restartNeeded(config, configPath),
    configPath,
    plugins: await pluginListings(config),
    pluginsDir: pluginsDir(),
    deducedDateFormat: isIndexReady() ? getIndex().dateFormat : null,
  };
}

async function pluginListings(config: RawConfig): Promise<PluginListing[]> {
  const plugins = await listPlugins(pluginsDir(), activations(config));
  return Promise.all(
    plugins.map(async ({ id, manifest, hash, status }) => ({
      id,
      name: manifest?.name ?? null,
      version: manifest?.version ?? null,
      author: await registryAuthor(id),
      hash,
      status,
      declared: manifest?.settings ?? [],
    })),
  );
}

async function registryAuthor(id: string): Promise<string | null> {
  const ownership = await folderOwnership(pluginsDir(), id);
  return ownership.state === 'installed' ? ownership.entry.author : null;
}

/** Read from the file as written: the page shows a plugin's state even when the rest of the config would not load. */
function activations(config: RawConfig): Activation[] {
  const plugins = config.plugins;
  if (typeof plugins !== 'object' || plugins === null) return [];
  return Object.entries(plugins).flatMap(([id, plugin]: [string, unknown]) =>
    typeof plugin === 'object' && plugin !== null && 'hash' in plugin && typeof plugin.hash === 'string'
      ? [{ id, hash: plugin.hash }]
      : [],
  );
}

/**
 * Whether only a restart applies the config: it names a vault other than the one the app runs on, or
 * no vault is open, the app having found none (ADR 0023) or failed to start, and the page is where
 * that config gets fixed.
 */
export function restartNeeded(config: RawConfig, configPath = defaultConfigPath()): boolean {
  if (getStartupError() !== null || !isIndexReady()) return true;
  if (typeof config.vaultDir !== 'string') return false;
  return configuredVaultDir(configPath, config.vaultDir) !== getIndex().settings.vaultDir;
}
