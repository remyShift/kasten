import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { debounce, rebuildIndex } from './index-service';
import { loadSettings } from '@/settings/settings';

const CONFIG = fileURLToPath(new URL('../../test/fixtures/config.json', import.meta.url));

describe('rebuildIndex', () => {
  it('indexes the fixture vault with automatic drawers', async () => {
    const db = new Database(':memory:');
    const { count, drawers } = await rebuildIndex(db, await loadSettings(CONFIG));
    expect(count).toBe(6);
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
