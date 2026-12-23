import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findMissingVault } from '@/settings/vault-folder';
import { getIndex, isIndexReady } from '@/vault-index/index-service';
import { searchText } from '@/vault-index/graph-queries';
import { openVault } from './open-vault';

function obsidianVault(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kasten-vault-'));
  mkdirSync(join(dir, '.obsidian'));
  writeFileSync(join(dir, 'Welcome.md'), '---\ndue: 15-12-2026\n---\nThe first card in the drawer.');
  return dir;
}

let configPath: string;

beforeEach(() => {
  // Where an install keeps its config: a folder that does not exist yet.
  configPath = join(mkdtempSync(join(tmpdir(), 'kasten-home-')), '.config', 'kasten', 'config.json');
  vi.stubEnv('KASTEN_CACHE_DIR', mkdtempSync(join(tmpdir(), 'kasten-cache-')));
});

// One test only: once a vault is open, it stays open for the whole process, as in the app.
describe('opening the vault from the vault dialog (ADR 0023)', () => {
  it('refuses a folder that cannot be a vault, writes nothing, then opens a good one without a restart', async () => {
    const notAVault = mkdtempSync(join(tmpdir(), 'kasten-folder-'));
    expect(await openVault(notAVault, null, configPath)).toEqual({ opened: false, problem: 'not-a-vault' });
    expect(await openVault('Documents/vault', null, configPath)).toEqual({ opened: false, problem: 'not-absolute' });
    expect(await findMissingVault(configPath)).toMatchObject({ reason: 'no-config' });

    const vaultDir = obsidianVault();
    expect(await openVault(`  ${vaultDir}/ `, null, configPath)).toEqual({ opened: true });
    // The format of its dates, read in its notes, goes in with it (ADR 0048).
    expect(JSON.parse(readFileSync(configPath, 'utf8'))).toEqual({ vaultDir, dateFormat: 'DD-MM-YYYY' });
    expect(getIndex().settings.dateFormat).toBe('DD-MM-YYYY');
    expect(isIndexReady()).toBe(true);
    expect(searchText(getIndex().db, 'drawer', 5).map((result) => result.title)).toEqual(['Welcome']);

    // A vault is open: another one is chosen on the settings page, and needs a restart (ADR 0018).
    expect(await openVault(obsidianVault(), null, configPath)).toEqual({ opened: false, problem: 'already-open' });
  });
});
