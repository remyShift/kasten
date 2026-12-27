import { LOCKED_CONFIG_KEYS, readConfigForEdit, type RawConfig } from '@/settings/config-writer';
import { configuredVaultDir, defaultConfigPath } from '@/settings/settings';
import { folderOwnership } from '@/plugins/installer';
import type { PluginSetting } from '@/plugins/manifest';
import { listPlugins, pluginsDir, type Activation, type PluginStatus } from '@/plugins/registry';
import type { DeducedDateFormat } from '@/vault-index/date-format';
import { getIndex, getStartupError, isIndexReady } from '@/vault-index/index-service';

export interface SettingsFormData {
  config: RawConfig;
  version: string;
  lockedKeys: string[];
  restartNeeded: boolean;
  configPath: string;
  plugins: PluginListing[];
  pluginsDir: string;
  deducedDateFormat: DeducedDateFormat | null;
}

export interface PluginListing {
  id: string;
  name: string | null;
  version: string | null;
  author: string | null;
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

function activations(config: RawConfig): Activation[] {
  const plugins = config.plugins;
  if (typeof plugins !== 'object' || plugins === null) return [];
  return Object.entries(plugins).flatMap(([id, plugin]: [string, unknown]) =>
    typeof plugin === 'object' && plugin !== null && 'hash' in plugin && typeof plugin.hash === 'string'
      ? [{ id, hash: plugin.hash }]
      : [],
  );
}

export function restartNeeded(config: RawConfig, configPath = defaultConfigPath()): boolean {
  if (getStartupError() !== null || !isIndexReady()) return true;
  if (typeof config.vaultDir !== 'string') return false;
  return configuredVaultDir(configPath, config.vaultDir) !== getIndex().settings.vaultDir;
}
