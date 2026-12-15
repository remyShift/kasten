import { installPlugin, removePlugin, type InstallOutcome } from '@/plugins/installer';
import { listMarketplace, type MarketplacePlugin } from '@/plugins/marketplace';
import { fetchRegistryIndex, registryUrlOf } from '@/plugins/registry-index';
import { pluginsDir } from '@/plugins/registry';
import { readConfigForEdit, type RawConfig } from '@/settings/config-writer';
import { defaultConfigPath } from '@/settings/settings';

/** The Marketplace part of the settings page (ADR 0032), asked for only when the user opens the registry. */
export type MarketplaceData =
  | { state: 'listed'; registry: string; plugins: MarketplacePlugin[] }
  | { state: 'unreachable' | 'unreadable'; registry: string };

export type MarketplaceChange =
  InstallOutcome | { ok: false; reason: 'not-in-registry' | 'unreachable' | 'unreadable' };

export async function marketplaceData(configPath = defaultConfigPath()): Promise<MarketplaceData> {
  const registry = registryUrlOf(await configAsWritten(configPath));
  const index = await fetchRegistryIndex(registry);
  if (!index.ok) return { state: index.reason, registry };
  return { state: 'listed', registry, plugins: await listMarketplace(pluginsDir(), index.entries) };
}

/**
 * Installs or updates the plugin as the registry lists it now: the page sends only an id, so it can
 * never make Kasten download an address of its choosing.
 */
export async function installFromRegistry(id: string, configPath = defaultConfigPath()): Promise<MarketplaceChange> {
  const index = await fetchRegistryIndex(registryUrlOf(await configAsWritten(configPath)));
  if (!index.ok) return { ok: false, reason: index.reason };
  const entry = index.entries.find((listed) => listed.id === id);
  if (!entry) return { ok: false, reason: 'not-in-registry' };
  return installPlugin(pluginsDir(), entry);
}

export async function removeInstalled(id: string, configPath = defaultConfigPath()): Promise<MarketplaceChange> {
  return removePlugin(pluginsDir(), id, activatedIds(await configAsWritten(configPath)));
}

/** The file as written, as the settings page reads it; no file yet is a config without keys. */
async function configAsWritten(configPath: string): Promise<RawConfig> {
  try {
    return (await readConfigForEdit(configPath)).config;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

/** Every plugin the config names, whether or not its entry would load. */
function activatedIds(config: RawConfig): string[] {
  const plugins = config.plugins;
  return typeof plugins === 'object' && plugins !== null ? Object.keys(plugins) : [];
}
