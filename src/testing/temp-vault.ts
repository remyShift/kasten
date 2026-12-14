import { openDatabase, type Database } from '@/vault-index/sqlite';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { rebuildIndex, type RebuildResult } from '@/vault-index/index-service';

export type VaultFiles = Record<string, string | Buffer>;

/** An Obsidian setting that makes `Templates/` the templates folder, so the index leaves it out. */
export const TEMPLATES_FOLDER: VaultFiles = { '.obsidian/templates.json': JSON.stringify({ folder: 'Templates' }) };

export function writeFiles(dir: string, files: VaultFiles): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

export function tempVault(files: VaultFiles, root = mkdtempSync(join(tmpdir(), 'kasten-vault-'))): string {
  mkdirSync(root, { recursive: true });
  writeFiles(root, files);
  return root;
}

export async function settingsFor(
  vaultDir: string,
  config: Record<string, unknown> = {},
): Promise<{ settings: VaultSettings; configPath: string }> {
  const configPath = join(mkdtempSync(join(tmpdir(), 'kasten-config-')), 'config.json');
  writeFileSync(configPath, JSON.stringify({ vaultDir, ...config }));
  return { settings: await loadSettings(configPath), configPath };
}

export interface IndexedVault extends RebuildResult {
  db: Database;
  settings: VaultSettings;
  vaultDir: string;
  rebuild: () => Promise<RebuildResult>;
}

/** `modified` sets when files were last changed. */
export function indexVault(
  files: VaultFiles,
  config: Record<string, unknown> = {},
  modified: Record<string, Date> = {},
): Promise<IndexedVault> {
  const vaultDir = tempVault(files);
  for (const [path, date] of Object.entries(modified)) utimesSync(join(vaultDir, path), date, date);
  return indexFolder(vaultDir, config);
}

export async function indexFolder(vaultDir: string, config: Record<string, unknown> = {}): Promise<IndexedVault> {
  const { settings } = await settingsFor(vaultDir, config);
  const db = openDatabase(':memory:');
  const rebuild = () => rebuildIndex(db, settings);
  return { db, settings, vaultDir, rebuild, ...(await rebuild()) };
}
