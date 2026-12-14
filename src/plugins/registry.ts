import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { dataDir, type PluginSettings } from '@/settings/settings';
import { PLUGIN_ID, readManifest, type ManifestRefusal, type PluginManifest } from './manifest';

/**
 * The plugins installed by hand in Kasten's data folder (ADR 0031), checked against the config: a
 * plugin runs only while its files are those whose hash the user activated.
 */

/**
 * `missing`: the config activates a plugin whose folder is gone; `unhashable`: its folder holds a
 * symbolic link or a file that cannot be read, so its files cannot be pinned.
 */
export type PluginRefusal = ManifestRefusal | 'changed' | 'missing' | 'unhashable';

export type PluginStatus = { state: 'active' } | { state: 'inactive' } | { state: 'refused'; reason: PluginRefusal };

export interface PluginEntry {
  id: string;
  manifest: PluginManifest | null;
  /** Null when the folder cannot be hashed, which also refuses its manifest. */
  hash: string | null;
  status: PluginStatus;
}

export interface ActivePlugin {
  manifest: PluginManifest;
  settings: PluginSettings;
  folder: string;
}

const MANIFEST_FILE = 'manifest.json';

/** Where the user installs plugins by hand, one folder each. */
export const pluginsDir = () => join(dataDir(), 'plugins');

/** The id and hash the config holds for each activated plugin. */
export type Activation = Pick<PluginSettings, 'id' | 'hash'>;

/** The plugin folders, and the plugins the config activates without one, so each can be deactivated. */
export async function listPlugins(pluginsDir: string, configured: Activation[]): Promise<PluginEntry[]> {
  const folders = await pluginFolders(pluginsDir);
  const missing = configured.map(({ id }) => id).filter((id) => PLUGIN_ID.test(id) && !folders.includes(id));
  const found = await Promise.all(folders.map((id) => pluginEntry(pluginsDir, id, configured)));
  const gone = missing.map((id): PluginEntry => ({
    id,
    manifest: null,
    hash: null,
    status: { state: 'refused', reason: 'missing' },
  }));
  return [...found, ...gone].toSorted((left, right) => left.id.localeCompare(right.id));
}

export async function loadActivePlugin(
  pluginsDir: string,
  configured: PluginSettings[],
  id: string,
): Promise<ActivePlugin | null> {
  const settings = configured.find((plugin) => plugin.id === id);
  if (!settings || !PLUGIN_ID.test(id)) return null;
  const entry = await pluginEntry(pluginsDir, id, configured);
  if (entry.status.state !== 'active' || !entry.manifest) return null;
  return { manifest: entry.manifest, settings, folder: join(pluginsDir, id) };
}

/**
 * Every file's path and content, in path order. A symbolic link gives no hash: it could lead the
 * served bundle to files outside the plugin, which the hash would not cover.
 */
export async function bundleHash(folder: string): Promise<string | null> {
  // A file that cannot be read, or that went away while the plugin was being copied in, refuses this
  // plugin alone: the settings page, where it is deactivated, must still load.
  return hashFiles(folder).catch(() => null);
}

async function hashFiles(folder: string): Promise<string | null> {
  // A plugin folder that is a link would be served from wherever it points, which the user never chose.
  if ((await lstat(folder)).isSymbolicLink()) return null;
  const files = await filesUnder(folder, '');
  if (files === null) return null;
  const hash = createHash('sha256');
  for (const path of files.toSorted()) {
    const content = await readFile(join(folder, path));
    hash.update(`${path}\0${content.length}\0`).update(content);
  }
  return hash.digest('hex');
}

async function pluginEntry(pluginsDir: string, id: string, configured: Activation[]): Promise<PluginEntry> {
  const folder = join(pluginsDir, id);
  const [hash, text] = await Promise.all([
    bundleHash(folder),
    readFile(join(folder, MANIFEST_FILE), 'utf8').catch(() => ''),
  ]);
  const read = hash === null ? ({ ok: false, reason: 'unhashable' } as const) : readManifest(text, id);
  if (!read.ok) return { id, manifest: null, hash, status: { state: 'refused', reason: read.reason } };
  const activated = configured.find((plugin) => plugin.id === id);
  return { id, manifest: read.manifest, hash, status: statusOf(activated, hash) };
}

function statusOf(activated: Activation | undefined, hash: string | null): PluginStatus {
  if (!activated) return { state: 'inactive' };
  return activated.hash === hash ? { state: 'active' } : { state: 'refused', reason: 'changed' };
}

async function pluginFolders(pluginsDir: string): Promise<string[]> {
  const entries = await readdir(pluginsDir, { withFileTypes: true }).catch(() => []);
  return (
    entries
      // A link is listed too, to be refused as unhashable rather than left out unseen.
      .filter((entry) => (entry.isDirectory() || entry.isSymbolicLink()) && PLUGIN_ID.test(entry.name))
      .map((entry) => entry.name)
      .toSorted()
  );
}

async function filesUnder(root: string, prefix: string): Promise<string[] | null> {
  const files: string[] = [];
  // Hidden files are never served (a path segment may not start with a dot): Finder or git may change
  // them without changing the plugin.
  const entries = (await readdir(join(root, prefix), { withFileTypes: true })).filter(
    (entry) => !entry.name.startsWith('.'),
  );
  for (const entry of entries) {
    const found = await filesOfEntry(root, prefix ? `${prefix}/${entry.name}` : entry.name);
    if (found === null) return null;
    files.push(...found);
  }
  return files;
}

async function filesOfEntry(root: string, path: string): Promise<string[] | null> {
  const stats = await lstat(join(root, path));
  if (stats.isSymbolicLink()) return null;
  if (stats.isDirectory()) return filesUnder(root, path);
  return stats.isFile() ? [path] : [];
}
