import { readdir } from 'node:fs/promises';
import { folderOwnership } from './installer';
import { KNOWN_API_VERSIONS } from './api-versions';
import { PLUGIN_ID } from './manifest';
import type { RegistryEntry } from './registry-index';

export type MarketplaceState = 'available' | 'installed' | 'update' | 'by-hand' | 'withdrawn' | 'needs-newer-kasten';

export interface MarketplacePlugin {
  entry: RegistryEntry;
  state: MarketplaceState;
  installedVersion: string | null;
}

export async function listMarketplace(pluginsDir: string, entries: RegistryEntry[]): Promise<MarketplacePlugin[]> {
  const listed = await Promise.all(entries.map((entry) => listedPlugin(pluginsDir, entry)));
  const withdrawn = await withdrawnPlugins(pluginsDir, new Set(entries.map(({ id }) => id)));
  return [...listed, ...withdrawn].toSorted((left, right) => left.entry.id.localeCompare(right.entry.id));
}

async function listedPlugin(pluginsDir: string, entry: RegistryEntry): Promise<MarketplacePlugin> {
  const ownership = await folderOwnership(pluginsDir, entry.id);
  if (ownership.state === 'by-hand') return { entry, state: 'by-hand', installedVersion: null };
  const installedVersion = ownership.state === 'installed' ? ownership.entry.version : null;
  if (ownership.state === 'installed' && ownership.entry.hash === entry.hash)
    return { entry, state: 'installed', installedVersion };
  if (!KNOWN_API_VERSIONS.includes(entry.apiVersion)) return { entry, state: 'needs-newer-kasten', installedVersion };
  return { entry, state: installedVersion === null ? 'available' : 'update', installedVersion };
}

async function withdrawnPlugins(pluginsDir: string, listed: Set<string>): Promise<MarketplacePlugin[]> {
  const folders = await readdir(pluginsDir, { withFileTypes: true }).catch(() => []);
  const unlisted = folders
    .filter((folder) => folder.isDirectory() && PLUGIN_ID.test(folder.name) && !listed.has(folder.name))
    .map((folder) => folder.name);
  const owned = await Promise.all(unlisted.map((id) => folderOwnership(pluginsDir, id)));
  return owned.flatMap((ownership) =>
    ownership.state === 'installed'
      ? [{ entry: ownership.entry, state: 'withdrawn' as const, installedVersion: ownership.entry.version }]
      : [],
  );
}
