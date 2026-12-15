import { readdir } from 'node:fs/promises';
import { folderOwnership } from './installer';
import { PLUGIN_ID } from './manifest';
import type { RegistryEntry } from './registry-index';

/**
 * `update`: installed from the registry, which now pins other files; `by-hand`: a folder of that name
 * the installer did not write or the user changed, which it leaves alone; `withdrawn`: installed from
 * the registry, which no longer lists it.
 */
export type MarketplaceState = 'available' | 'installed' | 'update' | 'by-hand' | 'withdrawn';

export interface MarketplacePlugin {
  /** The registry's entry, or for a withdrawn plugin the entry it was installed from. */
  entry: RegistryEntry;
  state: MarketplaceState;
  installedVersion: string | null;
}

/** The registry's plugins and those installed from it that it withdrew, by id (ADR 0032). */
export async function listMarketplace(pluginsDir: string, entries: RegistryEntry[]): Promise<MarketplacePlugin[]> {
  const listed = await Promise.all(entries.map((entry) => listedPlugin(pluginsDir, entry)));
  const withdrawn = await withdrawnPlugins(pluginsDir, new Set(entries.map(({ id }) => id)));
  return [...listed, ...withdrawn].toSorted((left, right) => left.entry.id.localeCompare(right.entry.id));
}

async function listedPlugin(pluginsDir: string, entry: RegistryEntry): Promise<MarketplacePlugin> {
  const ownership = await folderOwnership(pluginsDir, entry.id);
  if (ownership.state === 'absent') return { entry, state: 'available', installedVersion: null };
  if (ownership.state === 'by-hand') return { entry, state: 'by-hand', installedVersion: null };
  const installedVersion = ownership.entry.version;
  return { entry, state: ownership.entry.hash === entry.hash ? 'installed' : 'update', installedVersion };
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
