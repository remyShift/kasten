import Database from 'better-sqlite3';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { rebuildIndex, type RebuildResult } from '@/vault-index/index-service';

export interface TempVault extends RebuildResult {
  db: Database.Database;
  settings: VaultSettings;
}

export interface TempVaultOptions {
  /** Extra keys of the app's config file. */
  config?: Record<string, unknown>;
  /** When some files were last modified (path → date). */
  modified?: Record<string, Date>;
}

/**
 * A vault in a temporary folder holding exactly `files` (path → content), with an Obsidian
 * templates folder `Templates`, loaded like the app does and indexed in memory.
 */
export async function tempVault(files: Record<string, string | Buffer>, { config = {}, modified = {} }: TempVaultOptions = {}): Promise<TempVault> {
  const root = mkdtempSync(join(tmpdir(), 'tiroir-features-'));
  const vaultDir = join(root, 'vault');
  const all = { '.obsidian/templates.json': JSON.stringify({ folder: 'Templates' }), ...files };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(vaultDir, path)), { recursive: true });
    writeFileSync(join(vaultDir, path), content);
  }
  for (const [path, date] of Object.entries(modified)) utimesSync(join(vaultDir, path), date, date);
  const configPath = join(root, 'config.json');
  writeFileSync(configPath, JSON.stringify({ vaultDir: './vault', ...config }));
  const settings = await loadSettings(configPath);
  const db = new Database(':memory:');
  const result = await rebuildIndex(db, settings);
  return { db, settings, ...result };
}
