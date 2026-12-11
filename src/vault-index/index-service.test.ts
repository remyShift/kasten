import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { debounce, getStartupError, isHiddenInVault, rebuildIndex, serialize, startIndexing } from './index-service';
import { loadSettings } from '@/settings/settings';

const CONFIG = fileURLToPath(new URL('../../test/fixtures/config.json', import.meta.url));

describe('rebuildIndex', () => {
  it('indexes the fixture vault with automatic drawers', async () => {
    const db = new Database(':memory:');
    const { count, drawers, attachments } = await rebuildIndex(db, await loadSettings(CONFIG));
    expect(count).toBe(6);
    expect(attachments).toEqual(['Images/diagram.png', 'Images/notes.txt']);
    expect(drawers.map((d) => d.label)).toEqual(['Knowledge', 'Inbox', 'Journal', 'Writing']);
    expect(db.prepare("SELECT drawer FROM notes WHERE title = 'CQRS'").pluck().get()).toBe('Knowledge');
  });
});

describe('debounce', () => {
  afterEach(() => vi.useRealTimers());

  it('collapses a burst of changes into one call', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const trigger = debounce(fn, 500);
    trigger();
    trigger();
    vi.advanceTimersByTime(499);
    trigger();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('serialize', () => {
  it('never runs two tasks at once and reruns once for changes that arrived meanwhile', async () => {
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
    await new Promise((r) => setTimeout(r, 10));
    expect(task).toHaveBeenCalledTimes(2);
  });
});

describe('isHiddenInVault', () => {
  it('only looks at segments inside the vault', () => {
    expect(isHiddenInVault('/home/me/.notes/vault', '/home/me/.notes/vault/Knowledge/CQRS.md')).toBe(false);
    expect(isHiddenInVault('/home/me/.notes/vault', '/home/me/.notes/vault/.obsidian/app.json')).toBe(true);
    expect(isHiddenInVault('/v', '/v/Knowledge/.draft.md')).toBe(true);
    expect(isHiddenInVault('/v', '/v')).toBe(false);
  });
});

describe('startIndexing failures', () => {
  it('keeps the reason so the app can show it', async () => {
    process.env.TIROIR_CONFIG = '/nonexistent/tiroir/config.json';
    await expect(startIndexing()).rejects.toThrow();
    expect(getStartupError()).toContain('/nonexistent/tiroir/config.json');
    delete process.env.TIROIR_CONFIG;
  });
});

