import { openDatabase, pluck } from './sqlite';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSettings } from '@/settings/settings';
import { searchText } from './graph-queries';
import {
  debounce,
  getIndex,
  getStartupError,
  IndexNotReadyError,
  isIndexReady,
  rebuildIndex,
  reloadSettings,
  serialize,
  startIndexing,
} from './index-service';
import { settingsFor, tempVault, writeFiles } from '@/testing/temp-vault';

const CONFIG = fileURLToPath(new URL('../../test/fixtures/config.json', import.meta.url));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('indexing the fixture vault', () => {
  it('reads its notes and attachments and gives it automatic drawers', async () => {
    const db = openDatabase(':memory:');
    const { count, drawers, attachments } = await rebuildIndex(db, await loadSettings(CONFIG));
    expect(count).toBe(15);
    expect(attachments).toEqual(['Images/diagram.png', 'Images/notes.txt']);
    expect(drawers.map((d) => d.label)).toEqual(['Projects', 'Knowledge', 'Inbox', 'Journal', 'Writing']);
    expect(searchText(db, 'CQRS', 5).find((r) => r.title === 'CQRS')?.drawer).toBe('Knowledge');
  });
});

describe('starting the index', () => {
  it('starts without a vault when the config names none, and says why (ADR 0023)', async () => {
    vi.stubEnv('KASTEN_CONFIG', '/nonexistent/kasten/config.json');
    expect(await startIndexing()).toMatchObject({ reason: 'no-config', configPath: '/nonexistent/kasten/config.json' });
    expect(getStartupError()).toBeNull();
    expect(isIndexReady()).toBe(false);
    expect(() => getIndex()).toThrow(IndexNotReadyError);
  });

  it('keeps the reason it could not start, so the app can show it', async () => {
    const configPath = join(mkdtempSync(join(tmpdir(), 'kasten-config-')), 'config.json');
    writeFileSync(configPath, '{ "vaultDir": ');
    vi.stubEnv('KASTEN_CONFIG', configPath);
    await expect(startIndexing()).rejects.toThrow();
    expect(getStartupError()).toContain(configPath);
  });

  it('follows the vault: a burst of changes gives one rebuild, changes to hidden files none', async () => {
    // The vault itself sits under a dot-folder: only what is hidden inside the vault is ignored.
    const vaultDir = tempVault(
      { 'Anchor.md': 'Always there.', 'Knowledge/CQRS.md': 'Split reads from writes.' },
      join(mkdtempSync(join(tmpdir(), 'kasten-live-')), '.notes', 'vault'),
    );
    const { configPath } = await settingsFor(vaultDir);
    vi.stubEnv('KASTEN_CONFIG', configPath);
    vi.stubEnv('KASTEN_CACHE_DIR', mkdtempSync(join(tmpdir(), 'kasten-cache-')));

    expect(await startIndexing()).toBeNull();
    expect(getStartupError()).toBeNull();
    expect(isIndexReady()).toBe(true);
    const { db } = getIndex();
    expect(searchText(db, 'split', 5).map((r) => r.title)).toEqual(['CQRS']);

    // Every rebuild rewrites every note once: count the rewrites of one of them.
    db.exec(`CREATE TEMP TABLE rebuilds (at INTEGER);
      CREATE TEMP TRIGGER count_rebuilds AFTER INSERT ON main.notes WHEN NEW.path = 'Anchor.md' BEGIN INSERT INTO rebuilds VALUES (1); END;`);
    const rebuilds = () => pluck(db.prepare('SELECT COUNT(*) FROM rebuilds')).get() as number;
    const found = (word: string) => searchText(db, word, 20).length;
    // Waits until no rebuild has started for longer than the watcher's debounce (500 ms).
    const settle = async () => {
      for (let last = rebuilds(), quietSince = Date.now(); Date.now() - quietSince < 1_200;) {
        await pause(100);
        if (rebuilds() !== last) [last, quietSince] = [rebuilds(), Date.now()];
      }
    };

    // The watcher gets ready in the background: wait until a first change is seen, then for things to settle.
    let touches = 0;
    await vi.waitFor(
      () => {
        writeFiles(vaultDir, { 'Warmup.md': `warmup ${touches++}` });
        expect(found('warmup')).toBe(1);
      },
      { timeout: 6_000, interval: 1_000 },
    );
    await settle();
    db.exec('DELETE FROM rebuilds');

    for (let i = 0; i < 5; i++) writeFiles(vaultDir, { [`Burst/${i}.md`]: `burst number ${i}` });
    await vi.waitFor(() => expect(found('burst')).toBe(5), { timeout: 5_000, interval: 50 });
    await settle();
    expect(rebuilds()).toBe(1);

    writeFileSync(join(vaultDir, '.obsidian-probe.md'), 'hidden');
    writeFiles(vaultDir, { '.obsidian/app.json': '{}', 'Knowledge/.draft.md': 'hidden draft' });
    await pause(1_200);
    expect(rebuilds()).toBe(1);
  }, 20_000);
});

describe('reloading the settings (ADR 0018)', () => {
  it('applies a saved config without a restart, the watcher included, but keeps the vault folder', async () => {
    const vaultDir = tempVault({ 'Kept.md': 'A kept note.', 'Archive/Old.md': 'An archived note.' });
    const { configPath } = await settingsFor(vaultDir, { owner: 'Before' });
    vi.stubEnv('KASTEN_CONFIG', configPath);
    vi.stubEnv('KASTEN_CACHE_DIR', mkdtempSync(join(tmpdir(), 'kasten-cache-')));
    await startIndexing();
    const found = (word: string) => searchText(getIndex().db, word, 5).length;
    expect(found('archived')).toBe(1);

    const elsewhere = tempVault({ 'Other.md': 'Another vault.' });
    writeFileSync(configPath, JSON.stringify({ vaultDir: elsewhere, owner: 'After', exclude: ['Archive/**'] }));
    await reloadSettings();
    expect(getIndex().settings).toMatchObject({ owner: 'After', exclude: ['Archive/**'], vaultDir });
    expect(found('archived')).toBe(0);
    expect(found('kept')).toBe(1);

    // The watcher rebuilds with the settings in effect, not the ones it started with.
    writeFiles(vaultDir, { 'Archive/New.md': 'Freshly archived.', 'Fresh.md': 'A fresh note.' });
    await vi.waitFor(() => expect(found('fresh')).toBe(1), { timeout: 6_000, interval: 100 });
    expect(found('freshly')).toBe(0);
  }, 15_000);
});

// Kept as a unit test: the live test above writes its burst at once, so it cannot tell a debounce from a
// fixed window. A long run of changes (a git pull, a sync) must give one rebuild once it stops.
describe('a long run of changes', () => {
  afterEach(() => vi.useRealTimers());

  it('waits for the changes to stop before rebuilding', () => {
    vi.useFakeTimers();
    const rebuild = vi.fn();
    const changed = debounce(rebuild, 500);
    changed();
    vi.advanceTimersByTime(499);
    changed();
    vi.advanceTimersByTime(499);
    expect(rebuild).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(rebuild).toHaveBeenCalledTimes(1);
  });
});

// Kept as a unit test: two rebuilds overlapping can only be provoked through the watcher by timing a change
// inside a rebuild of a few milliseconds, which would make the test flaky.
describe('rebuilds in a row', () => {
  it('never run two at once, and changes that arrive meanwhile give one more rebuild', async () => {
    let finish: () => void = () => {};
    const task = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const trigger = serialize(task);
    trigger();
    trigger();
    trigger();
    expect(task).toHaveBeenCalledTimes(1);
    finish();
    await vi.waitFor(() => expect(task).toHaveBeenCalledTimes(2));
    finish();
    await pause(10);
    expect(task).toHaveBeenCalledTimes(2);
  });
});
