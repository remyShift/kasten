import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { readConfigForEdit } from '@/settings/config-writer';
import { getIndex, startIndexing } from '@/vault-index/index-service';
import { openVault } from './open-vault';

/** A vault Obsidian has opened, with one note. */
function obsidianVault(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kasten-vault-'));
  mkdirSync(join(dir, '.obsidian'));
  writeFileSync(join(dir, 'Note.md'), 'A card.');
  return dir;
}

// A file of its own: once a vault is open, it stays open for the whole process, as in the app.
describe('a folder sent from the dialog while a start is under way (ADR 0023)', () => {
  it('waits for that start, and is refused once it opened the vault the config named', async () => {
    const named = obsidianVault();
    const configPath = join(mkdtempSync(join(tmpdir(), 'kasten-config-')), 'config.json');
    writeFileSync(configPath, JSON.stringify({ vaultDir: named }));
    vi.stubEnv('KASTEN_CONFIG', configPath);
    vi.stubEnv('KASTEN_CACHE_DIR', mkdtempSync(join(tmpdir(), 'kasten-cache-')));

    // The dialog was shown while the vault was missing; then another tab started it, a drive plugged in again.
    const { version } = await readConfigForEdit(configPath);
    const starting = startIndexing();
    expect(await openVault(obsidianVault(), version, configPath)).toEqual({ opened: false, problem: 'already-open' });
    await starting;
    expect(JSON.parse(readFileSync(configPath, 'utf8'))).toEqual({ vaultDir: named });
    expect(getIndex().settings.vaultDir).toBe(named);
  });
});
