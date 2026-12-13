import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { isIndexReady, isIndexStarting, startIndexing } from '@/vault-index/index-service';
import { startIndexIfIdle, vaultSetupData } from './vault-setup-data';

describe('a vault folder that comes back after the app started without it (ADR 0023)', () => {
  it('is opened on the next page, as a restart would, once and without the dialog', async () => {
    const vaultDir = join(mkdtempSync(join(tmpdir(), 'kasten-drive-')), 'vault');
    const configPath = join(mkdtempSync(join(tmpdir(), 'kasten-config-')), 'config.json');
    writeFileSync(configPath, JSON.stringify({ vaultDir }));
    vi.stubEnv('KASTEN_CONFIG', configPath);
    vi.stubEnv('KASTEN_CACHE_DIR', mkdtempSync(join(tmpdir(), 'kasten-cache-')));
    expect(await startIndexing()).toMatchObject({ reason: 'not-found' });
    expect(await vaultSetupData()).toMatchObject({ reason: 'not-found' });

    mkdirSync(vaultDir);
    writeFileSync(join(vaultDir, 'Back.md'), 'The drive is plugged in again.');
    expect(await vaultSetupData()).toBeNull();
    startIndexIfIdle();
    startIndexIfIdle();
    expect(isIndexStarting()).toBe(true);
    await vi.waitFor(() => expect(isIndexReady()).toBe(true));
    expect(isIndexStarting()).toBe(false);
  });
});
