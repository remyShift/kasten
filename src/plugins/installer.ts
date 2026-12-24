import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fetchBytes } from './downloads';
import { KNOWN_API_VERSIONS } from './api-versions';
import { readManifest } from './manifest';
import { MAX_PLUGIN_BYTES, readPluginArchive, type PluginFiles } from './plugin-archive';
import { readRegistryEntry, type RegistryEntry } from './registry-index';
import { bundleHash, hashOfFiles } from './registry';

/**
 * The writer of plugin folders (ADR 0033): it installs, updates and removes a plugin from the registry,
 * only on the user's click, and only a folder it installed itself whose files are still those it wrote.
 */

export type InstallRefusal =
  | 'unreachable'
  | 'unreadable-archive'
  | 'hash-mismatch'
  | 'manifest-mismatch'
  | 'needs-newer-kasten'
  | 'not-installed-here'
  | 'active'
  | 'write-failed';

export type InstallOutcome = { ok: true } | { ok: false; reason: InstallRefusal };

/**
 * `installed`: written by the installer from this entry, its files unchanged since; `by-hand`: a folder
 * the user put there or changed, which the installer never touches.
 */
export type FolderOwnership = { state: 'absent' } | { state: 'by-hand' } | { state: 'installed'; entry: RegistryEntry };

/** Hidden, so neither hashed nor served (ADR 0031): the registry entry the folder was installed from. */
const PROVENANCE_FILE = '.registry.json';
const ARCHIVE_TIMEOUT_MS = 60_000;
const OK: InstallOutcome = { ok: true };
const refused = (reason: InstallRefusal): InstallOutcome => ({ ok: false, reason });
const NOT_INSTALLED_HERE = refused('not-installed-here');

let queue: Promise<unknown> = Promise.resolve();

/** Operations run one at a time: two clicks never write the same folder together. */
function oneAtATime<T>(operation: () => Promise<T>): Promise<T> {
  const next = queue.then(operation, operation);
  queue = next.catch(() => undefined);
  return next;
}

/** Installs the entry, or updates to it a plugin installed from the registry. */
export function installPlugin(pluginsDir: string, entry: RegistryEntry): Promise<InstallOutcome> {
  return oneAtATime(async () => {
    const ownership = await folderOwnership(pluginsDir, entry.id);
    if (ownership.state === 'by-hand') return NOT_INSTALLED_HERE;
    if (ownership.state === 'installed' && ownership.entry.hash === entry.hash) return OK;
    const verified = await verifiedFiles(entry);
    if ('reason' in verified) return refused(verified.reason);
    return written(async () => ((await placeFolder(pluginsDir, entry, verified.files)) ? OK : NOT_INSTALLED_HERE));
  });
}

/** Refused while the config activates the plugin: its tab would point to nothing. */
export function removePlugin(pluginsDir: string, id: string, activated: readonly string[]): Promise<InstallOutcome> {
  return oneAtATime(async () => {
    if (activated.includes(id)) return refused('active');
    if ((await folderOwnership(pluginsDir, id)).state !== 'installed') return NOT_INSTALLED_HERE;
    return written(async () => {
      const aside = await moveAside(pluginsDir, id);
      if (aside) await rm(aside, { recursive: true, force: true });
      return OK;
    });
  });
}

/** A disk that refuses the write (full, read-only, a folder without rights) is said so, not thrown at the page. */
async function written(write: () => Promise<InstallOutcome>): Promise<InstallOutcome> {
  try {
    return await write();
  } catch (error) {
    console.error('[kasten] writing a plugin folder failed', error);
    return refused('write-failed');
  }
}

export async function folderOwnership(pluginsDir: string, id: string): Promise<FolderOwnership> {
  const folder = join(pluginsDir, id);
  if (!(await exists(folder))) return { state: 'absent' };
  const entry = readRegistryEntry(await readJson(join(folder, PROVENANCE_FILE)));
  if (!entry || entry.id !== id || (await bundleHash(folder)) !== entry.hash) return { state: 'by-hand' };
  return { state: 'installed', entry };
}

/** The archive's files, read in memory: nothing is written before they hash as the registry pinned them. */
async function verifiedFiles(
  entry: RegistryEntry,
): Promise<{ files: PluginFiles } | { reason: Exclude<InstallRefusal, 'not-installed-here' | 'active'> }> {
  // A plugin written for an API this Kasten does not speak is no fault of the registry's: Kasten is too old.
  if (!KNOWN_API_VERSIONS.includes(entry.apiVersion)) return { reason: 'needs-newer-kasten' };
  const archive = await fetchBytes(entry.archive, MAX_PLUGIN_BYTES, ARCHIVE_TIMEOUT_MS);
  if (!archive) return { reason: 'unreachable' };
  const files = readPluginArchive(archive);
  if (!files) return { reason: 'unreadable-archive' };
  if (hashOfFiles(files) !== entry.hash) return { reason: 'hash-mismatch' };
  return manifestMatches(files, entry) ? { files } : { reason: 'manifest-mismatch' };
}

/** The manifest reads, and is the plugin, the version and the API the entry lists. */
function manifestMatches(files: PluginFiles, entry: RegistryEntry): boolean {
  const manifest = files.get('manifest.json');
  const read = readManifest(manifest ? new TextDecoder().decode(manifest) : '', entry.id);
  return read.ok && read.manifest.version === entry.version && read.manifest.apiVersion === entry.apiVersion;
}

/**
 * False when the place turned out to be the user's. Written whole beside the plugins, then renamed into place: a plugin folder is never seen half
 * written. An installed version moves aside first, and back if the new one cannot take its place.
 */
async function placeFolder(pluginsDir: string, entry: RegistryEntry, files: PluginFiles): Promise<boolean> {
  await mkdir(pluginsDir, { recursive: true });
  const staging = await mkdtemp(join(pluginsDir, '.install-'));
  try {
    await writeBundle(staging, files);
    await writeFile(join(staging, PROVENANCE_FILE), JSON.stringify(entry));
    // Checked again just before the rename: a folder put there or changed by hand while the archive was
    // downloaded and written is still the user's.
    if ((await folderOwnership(pluginsDir, entry.id)).state === 'by-hand') return false;
    await swapIn(pluginsDir, entry.id, staging);
    return true;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

async function swapIn(pluginsDir: string, id: string, staging: string): Promise<void> {
  const aside = await moveAside(pluginsDir, id);
  try {
    await rename(staging, join(pluginsDir, id));
  } catch (error) {
    if (aside) await rename(aside, join(pluginsDir, id));
    throw error;
  }
  if (aside) await rm(aside, { recursive: true, force: true });
}

/** A hidden name, so the folder is no longer listed nor served while it is deleted. */
async function moveAside(pluginsDir: string, id: string): Promise<string | null> {
  const aside = join(pluginsDir, `.replaced-${id}-${randomUUID()}`);
  try {
    await rename(join(pluginsDir, id), aside);
    return aside;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** The archive reader already refused any path leaving the folder or reaching a hidden file. */
async function writeBundle(folder: string, files: PluginFiles): Promise<void> {
  for (const [path, content] of files) {
    await mkdir(dirname(join(folder, path)), { recursive: true });
    await writeFile(join(folder, path), content);
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return undefined;
  }
}
