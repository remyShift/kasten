import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Drawer } from '@/vault-index/drawers';
import { applyGraphSchema } from '@/vault-index/graph-store';
import { rebuildIndex } from '@/vault-index/index-service';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { getRegistersData } from './registers-data';

const CONFIG = fileURLToPath(new URL('../../../test/fixtures/config.json', import.meta.url));
const db = new Database(':memory:');
let settings: VaultSettings;
let drawers: Drawer[];
let attachments: string[];
let excludedNotes: string[];
const today = new Date(2026, 11, 11);
const activity = new Map([['2026-12-10', 30], ['2026-12-01', 2], ['2026-11-02', 6]]);

beforeAll(async () => {
  settings = await loadSettings(CONFIG);
  ({ drawers, attachments, excludedNotes, excludedNotes } = await rebuildIndex(db, settings));
});

const titles = (list: { notes: { title: string }[] }) => list.notes.map((n) => n.title);

describe('getRegistersData', () => {
  it('counts notes and words per drawer, in drawer order', () => {
    const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today });
    expect(data.drawers.map((d) => [d.label, d.notes])).toEqual([['Knowledge', 3], ['Inbox', 1], ['Journal', 1], ['Writing', 1]]);
    expect(data.drawers[0]).toMatchObject({ key: 'K', color: 'var(--accent)', words: 22 });
    expect(data.totals).toEqual({ notes: 6, words: 30, links: 3 });
  });

  it('sums the activity per month', () => {
    expect(getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today }).months).toEqual([
      { month: '2026-11', files: 6 },
      { month: '2026-12', files: 32 },
    ]);
  });

  it('lists the most cited notes, the orphans and the unreferenced notes', () => {
    const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today });
    expect(data.hubs.map((h) => [h.title, h.count])).toEqual([['CQRS', 2], ['Repository', 1]]);
    expect(titles(data.orphans)).toEqual(['09-12-2026 - first event', '11-06-2026', 'idea']);
    expect(data.orphans.total).toBe(3);
    expect(titles(data.unreferenced)).toEqual(['09-12-2026 - first event', '11-06-2026', 'Blind spots', 'idea']);
  });

  it('cuts long lists and keeps their total', () => {
    const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today, listLimit: 2 });
    expect(data.unreferenced).toMatchObject({ total: 4, notes: [{ title: '09-12-2026 - first event' }, { title: '11-06-2026' }] });
  });

  it('counts the notes that link to each missing note, whatever the case of the link', () => {
    expect(getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today }).unresolved).toEqual([
      { target: 'Event sourcing', count: 2 },
      { target: 'unit of work', count: 1 },
    ]);
  });

  it('counts the daily notes kept each month, when the vault has daily notes', () => {
    expect(getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today }).dailies).toEqual([{ month: '2026-06', notes: 1 }]);
    expect(getRegistersData(db, { ...settings, daily: null }, { drawers, attachments, excludedNotes, activity, today }).dailies).toBeNull();
  });

  it('leaves out of the missing notes the links to attachments and to excluded notes: they are no notes to write', () => {
    const links = new Database(':memory:');
    applyGraphSchema(links);
    const insert = links.prepare('INSERT INTO links (src, target, target_path, embed) VALUES (?, ?, NULL, 0)');
    insert.run('Inbox/idea.md', 'diagram.png');
    insert.run('Inbox/idea.md', 'Images/notes.txt');
    insert.run('Inbox/idea.md', 'Templates/Daily');
    insert.run('Inbox/idea.md', 'Templates/Capture.md');
    insert.run('Inbox/idea.md', 'Daily');
    insert.run('Inbox/idea.md', '/Templates/Capture');
    insert.run('Inbox/idea.md', 'Next.js');
    insert.run('Inbox/idea.md', 'missing.png');
    insert.run('Inbox/idea.md', 'Board.canvas');
    expect(getRegistersData(links, settings, { drawers, attachments, excludedNotes, activity, today }).unresolved).toEqual([
      { target: 'Next.js', count: 1 },
    ]);
  });
});
