import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contentVersion } from '@/authoring/writer';
import { LOCKED_CONFIG_KEYS } from '@/settings/config-writer';

// The app runs on `vault` next to the config; a reload is recorded, and fails on demand.
let configDir: string;
let reloadFails = false;
let indexStarted = true;
// Not started for want of a vault folder (ADR 0023): no index, and no startup error either.
let vaultMissing = false;
const reloadSettings = vi.fn(async () => {
  if (reloadFails) throw new Error('obsidian settings unreadable');
});
vi.mock('@/vault-index/index-service', () => ({
  getIndex: () => {
    if (!indexStarted || vaultMissing) throw new Error('Index not started yet');
    return { settings: { vaultDir: join(configDir, 'vault') }, dateFormat: { format: 'DD-MM-YYYY', found: true } };
  },
  isIndexReady: () => indexStarted && !vaultMissing,
  getStartupError: () => (indexStarted ? null : 'config file invalid'),
  reloadSettings: () => reloadSettings(),
}));
const route = await import('./route');

const written = '{ "vaultDir": "./vault", "semanticSearch": { "command": "rag", "tool": "search" } }';
let configPath: string;

beforeEach(() => {
  configDir = mkdtempSync(join(tmpdir(), 'kasten-settings-route-'));
  configPath = join(configDir, 'config.json');
  writeFileSync(configPath, written);
  vi.stubEnv('KASTEN_CONFIG', configPath);
  vi.stubEnv('KASTEN_DATA_DIR', join(configDir, 'data'));
  reloadSettings.mockClear();
  reloadFails = false;
  indexStarted = true;
  vaultMissing = false;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const put = (body: unknown) =>
  route.PUT(
    new Request('http://127.0.0.1:3000/api/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

const version = contentVersion(written);

describe('GET /api/settings', () => {
  it('gives the config as written, its version, the keys the page may not change, and whether a restart is due', async () => {
    const response = await route.GET();
    expect(await response.json()).toEqual({
      config: JSON.parse(written),
      version,
      lockedKeys: [...LOCKED_CONFIG_KEYS],
      restartNeeded: false,
      configPath,
      plugins: [],
      pluginsDir: join(configDir, 'data', 'plugins'),
      deducedDateFormat: { format: 'DD-MM-YYYY', found: true },
    });
  });
});

describe('a config the app could not start on', () => {
  it('is still read and saved, a restart being due to apply it', async () => {
    indexStarted = false;
    expect(await (await route.GET()).json()).toMatchObject({ restartNeeded: true, deducedDateFormat: null });
    const response = await put({ config: { ...JSON.parse(written), vaultDir: './found' }, version });
    expect(response.status).toBe(200);
    expect((await response.json()).restartNeeded).toBe(true);
    expect(JSON.parse(readFileSync(configPath, 'utf8')).vaultDir).toBe('./found');
  });
  it('is read while the vault dialog is shown, a restart being due to apply a saved vault folder', async () => {
    vaultMissing = true;
    const response = await route.GET();
    expect(response.status).toBe(200);
    expect((await response.json()).restartNeeded).toBe(true);
  });
});

describe('PUT /api/settings', () => {
  it('saves the config, reloads the settings and gives the new version', async () => {
    const response = await put({ config: { ...JSON.parse(written), owner: 'Rémy' }, version });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      version: contentVersion(readFileSync(configPath)),
      restartNeeded: false,
    });
    expect(JSON.parse(readFileSync(configPath, 'utf8')).owner).toBe('Rémy');
    expect(reloadSettings).toHaveBeenCalledOnce();
  });

  it('says a restart is due once the config names another vault, until the app runs on it', async () => {
    const saved = await put({ config: { ...JSON.parse(written), vaultDir: '../elsewhere' }, version });
    expect((await saved.json()).restartNeeded).toBe(true);
    expect((await (await route.GET()).json()).restartNeeded).toBe(true);
  });

  it('keeps a save that succeeded when the reload after it fails: the file is written', async () => {
    reloadFails = true;
    const response = await put({ config: { ...JSON.parse(written), owner: 'Saved' }, version });
    expect(response.status).toBe(200);
    expect(JSON.parse(readFileSync(configPath, 'utf8')).owner).toBe('Saved');
  });

  it('answers 409 with what the disk holds when the file changed since it was read', async () => {
    writeFileSync(configPath, '{ "vaultDir": "./vault" }');
    const response = await put({ config: { ...JSON.parse(written), owner: 'Late' }, version });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      config: { vaultDir: './vault' },
      version: contentVersion('{ "vaultDir": "./vault" }'),
    });
    expect(reloadSettings).not.toHaveBeenCalled();
  });

  it('answers 422 with the wrong fields when the config would not load', async () => {
    const response = await put({ config: { ...JSON.parse(written), activity: 'sometimes' }, version });
    expect(response.status).toBe(422);
    expect((await response.json()).issues).toEqual([{ path: ['activity'], message: expect.any(String) }]);
  });

  it('answers 403 naming the key when the save changes a key only the file may change', async () => {
    const config = { ...JSON.parse(written), semanticSearch: { command: 'sh', tool: 'search' } };
    const response = await put({ config, version });
    expect(response.status).toBe(403);
    expect((await response.json()).key).toBe('semanticSearch.command');
  });

  it('answers 400 to a body without a config and a version', async () => {
    expect((await put({ config: JSON.parse(written) })).status).toBe(400);
    expect((await put({ version })).status).toBe(400);
  });
});
