import Database from 'better-sqlite3';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { rebuildIndex, type RebuildResult } from '@/vault-index/index-service';

/** Vault-relative path to file content. */
export type VaultFiles = Record<string, string | Buffer>;

/** An Obsidian setting that makes `Templates/` the templates folder, so the index leaves it out. */
export const TEMPLATES_FOLDER: VaultFiles = { '.obsidian/templates.json': JSON.stringify({ folder: 'Templates' }) };

/** Writes files into a folder, creating the folders they sit in. */
export function writeFiles(dir: string, files: VaultFiles): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

/** A vault in a fresh temporary folder (or under `root`, when the test needs it somewhere special). */
export function tempVault(files: VaultFiles, root = mkdtempSync(join(tmpdir(), 'kasten-vault-'))): string {
  mkdirSync(root, { recursive: true });
  writeFiles(root, files);
  return root;
}

/** Writes a user config pointing at the vault and loads the settings from it, as the app does. */
export async function settingsFor(
  vaultDir: string,
  config: Record<string, unknown> = {},
): Promise<{ settings: VaultSettings; configPath: string }> {
  const configPath = join(mkdtempSync(join(tmpdir(), 'kasten-config-')), 'config.json');
  writeFileSync(configPath, JSON.stringify({ vaultDir, ...config }));
  return { settings: await loadSettings(configPath), configPath };
}

export interface IndexedVault extends RebuildResult {
  db: Database.Database;
  settings: VaultSettings;
  vaultDir: string;
  /** Indexes the vault again, as the watcher does after a change. */
  rebuild: () => Promise<RebuildResult>;
}

/** Writes a vault, loads its settings and indexes it in memory. `modified` sets when files were last changed. */
export function indexVault(
  files: VaultFiles,
  config: Record<string, unknown> = {},
  modified: Record<string, Date> = {},
): Promise<IndexedVault> {
  const vaultDir = tempVault(files);
  for (const [path, date] of Object.entries(modified)) utimesSync(join(vaultDir, path), date, date);
  return indexFolder(vaultDir, config);
}

/** Loads the settings of an existing vault folder and indexes it in memory. */
export async function indexFolder(vaultDir: string, config: Record<string, unknown> = {}): Promise<IndexedVault> {
  const { settings } = await settingsFor(vaultDir, config);
  const db = new Database(':memory:');
  const rebuild = () => rebuildIndex(db, settings);
  return { db, settings, vaultDir, rebuild, ...(await rebuild()) };
}
