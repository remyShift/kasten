import { LOCKED_CONFIG_KEYS, readConfigForEdit, type RawConfig } from '@/settings/config-writer';
import { configuredVaultDir, defaultConfigPath } from '@/settings/settings';
import { NOTE_WRITING_API_VERSION, type PluginSetting } from '@/plugins/manifest';
import { listPlugins, pluginsDir, type Activation, type PluginStatus } from '@/plugins/registry';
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
}

export interface PluginListing {
  id: string;
  name: string | null;
  version: string | null;
  /** What activating it records; null when its folder cannot be hashed. */
  hash: string | null;
  status: PluginStatus;
  declared: PluginSetting[];
  /** It may rewrite the text of its folder's notes and create new ones (ADR 0035): said before it is activated. */
  writesNotes: boolean;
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
  };
}

async function pluginListings(config: RawConfig): Promise<PluginListing[]> {
  const plugins = await listPlugins(pluginsDir(), activations(config));
  return plugins.map(({ id, manifest, hash, status }) => ({
    id,
    name: manifest?.name ?? null,
    version: manifest?.version ?? null,
    hash,
    status,
    declared: manifest?.settings ?? [],
    writesNotes: manifest !== null && manifest.apiVersion >= NOTE_WRITING_API_VERSION,
  }));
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
