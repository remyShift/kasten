import { openDatabase } from '@/vault-index/sqlite';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Drawer } from '@/vault-index/drawers';
import { indexVault } from '@/testing/temp-vault';
import { getDeskData } from './desk-data';
import { rebuildIndex } from '@/vault-index/index-service';
import { loadSettings, type VaultSettings } from '@/settings/settings';

const CONFIG = fileURLToPath(new URL('../../../test/fixtures/config.json', import.meta.url));
const db = openDatabase(':memory:');
let settings: VaultSettings;
let drawers: Drawer[];

beforeAll(async () => {
  settings = await loadSettings(CONFIG);
  ({ drawers } = await rebuildIndex(db, settings));
});

describe('getDeskData', () => {
  const today = new Date(2026, 11, 11, 8, 42);
  const creations = new Map([
    ['2026-12-10', 30],
    ['2026-11-02', 6],
  ]);

  it('counts notes, links, orphans and captured notes', () => {
    expect(getDeskData(db, settings, { today, creations, drawers }).totals).toEqual({
      notes: 15,
      links: 3,
      orphans: 12,
      capture: 1,
    });
  });

  it('reports drawers with their size and the most linked notes', () => {
    const desk = getDeskData(db, settings, { today, creations, drawers });
    expect(desk.drawers[0]).toMatchObject({ label: 'Projects', key: 'P', notes: 9 });
    expect(desk.drawers[1]).toMatchObject({ label: 'Knowledge', key: 'K', notes: 3 });
    expect(desk.hubs[0]).toMatchObject({ title: 'CQRS', count: 2 });
  });

  it("knows today's daily note, the last one, and the one from six months ago", () => {
    const desk = getDeskData(db, settings, { today, creations, drawers });
    expect(desk.daily).toEqual({
      path: 'Journal/2026/December/11-12-2026.md',
      exists: false,
      last: { path: 'Journal/2026/June/11-06-2026.md', date: new Date(2026, 5, 11) },
      started: true,
    });
    expect(desk.onThisDay?.title).toBe('11-06-2026');
  });

  it('lists shelves and flags notes whose date has passed', () => {
    const desk = getDeskData(db, settings, { today, creations, drawers });
    expect(desk.shelves).toEqual([
      {
        label: 'Scheduled',
        items: [
          { path: 'Writing/Scheduled/09-12-2026 - first event.md', title: '09-12-2026 - first event', overdue: true },
        ],
      },
    ]);
  });

  it('sums the notes created per month and lists recent notes', () => {
    const desk = getDeskData(db, settings, { today, creations, drawers });
    expect(desk.months).toEqual([
      { month: '2026-11', files: 6 },
      { month: '2026-12', files: 30 },
    ]);
    expect(desk.recent).toHaveLength(4);
  });

  it('lists the four notes modified last, the most recent first', async () => {
    const day = (d: number) => new Date(2026, 11, d);
    const notes = ['Oldest', 'Newest', 'Middle', 'Older', 'Newer'];
    const vault = await indexVault(
      Object.fromEntries(notes.map((n) => [`${n}.md`, n])),
      {},
      {
        'Oldest.md': day(1),
        'Older.md': day(2),
        'Middle.md': day(3),
        'Newer.md': day(4),
        'Newest.md': day(5),
      },
    );
    const desk = getDeskData(vault.db, vault.settings, { today, creations, drawers: vault.drawers });
    expect(desk.recent.map((n) => n.title)).toEqual(['Newest', 'Newer', 'Middle', 'Older']);
  });

  it('knows daily notes were started when one sits outside where they are looked for', async () => {
    const vault = await indexVault({ 'Archive/2025/2025-09-14.md': 'old daily', 'Knowledge/CQRS.md': 'cqrs' });
    const daily = { folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' };
    const desk = getDeskData(vault.db, { ...vault.settings, daily }, { today, creations, drawers: vault.drawers });
    expect(desk.daily).toMatchObject({ exists: false, last: null, started: true });
  });

  it('knows daily notes were never started in a vault without any', async () => {
    const vault = await indexVault({ 'Knowledge/CQRS.md': 'cqrs' });
    const daily = { folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' };
    const desk = getDeskData(vault.db, { ...vault.settings, daily }, { today, creations, drawers: vault.drawers });
    expect(desk.daily).toMatchObject({ exists: false, last: null, started: false });
  });

  it("knows today's daily note under folder names in another language than the config's", async () => {
    const vault = await indexVault({ '2026/December/11-12-2026.md': 'today' });
    const daily = { folder: '', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'fr' };
    const desk = getDeskData(vault.db, { ...vault.settings, daily }, { today, creations, drawers: vault.drawers });
    expect(desk.daily).toMatchObject({ path: '2026/December/11-12-2026.md', exists: true });
  });

  it('does not take a daily note written ahead for the last one', async () => {
    const vault = await indexVault({ '2026-12-01.md': 'past', '2026-12-20.md': 'ahead' });
    const daily = { folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' };
    const desk = getDeskData(vault.db, { ...vault.settings, daily }, { today, creations, drawers: vault.drawers });
    expect(desk.daily?.last?.path).toBe('2026-12-01.md');
  });

  it('has no daily section when the vault has no daily notes', () => {
    const desk = getDeskData(db, { ...settings, daily: null }, { today, creations, drawers });
    expect(desk.daily).toBeNull();
    expect(desk.onThisDay).toBeNull();
  });
});
