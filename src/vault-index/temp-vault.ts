import Database from 'better-sqlite3';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { rebuildIndex, type RebuildResult } from './index-service';

/** Vault-relative path to file content. */
export type VaultFiles = Record<string, string>;

/** Writes files into a folder, creating the folders they sit in. */
export function writeFiles(dir: string, files: VaultFiles): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

/** A vault in a fresh temporary folder (or under `root`, when the test needs it somewhere special). */
export function tempVault(files: VaultFiles, root = mkdtempSync(join(tmpdir(), 'tiroir-vault-'))): string {
  mkdirSync(root, { recursive: true });
  writeFiles(root, files);
  return root;
}

/** Writes a user config pointing at the vault and loads the settings from it, as the app does. */
export async function settingsFor(vaultDir: string, config: Record<string, unknown> = {}): Promise<{ settings: VaultSettings; configPath: string }> {
  const configPath = join(mkdtempSync(join(tmpdir(), 'tiroir-config-')), 'config.json');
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

/** Writes a vault, loads its settings and indexes it in memory. */
export function indexVault(files: VaultFiles, config: Record<string, unknown> = {}): Promise<IndexedVault> {
  return indexFolder(tempVault(files), config);
}

/** Loads the settings of an existing vault folder and indexes it in memory. */
export async function indexFolder(vaultDir: string, config: Record<string, unknown> = {}): Promise<IndexedVault> {
  const { settings } = await settingsFor(vaultDir, config);
  const db = new Database(':memory:');
  const rebuild = () => rebuildIndex(db, settings);
  return { db, settings, vaultDir, rebuild, ...(await rebuild()) };
}
