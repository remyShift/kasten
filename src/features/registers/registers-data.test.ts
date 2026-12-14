import { openDatabase } from '@/vault-index/sqlite';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Drawer } from '@/vault-index/drawers';
import { rebuildIndex } from '@/vault-index/index-service';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { indexVault, TEMPLATES_FOLDER } from '@/testing/temp-vault';
import { getRegistersData } from './registers-data';

const CONFIG = fileURLToPath(new URL('../../../test/fixtures/config.json', import.meta.url));
const db = openDatabase(':memory:');
let settings: VaultSettings;
let drawers: Drawer[];
let attachments: string[];
let excludedNotes: string[];
const today = new Date(2026, 11, 11);
const activity = new Map([
  ['2026-12-10', 30],
  ['2026-12-01', 2],
  ['2026-11-02', 6],
]);

beforeAll(async () => {
  settings = await loadSettings(CONFIG);
  ({ drawers, attachments, excludedNotes } = await rebuildIndex(db, settings));
});

const titles = (list: { notes: { title: string }[] }) => list.notes.map((n) => n.title);

describe('getRegistersData', () => {
  it('counts notes and words per drawer, in drawer order', () => {
    const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today });
    expect(data.drawers.map((d) => [d.label, d.notes])).toEqual([
      ['Projects', 9],
      ['Knowledge', 3],
      ['Inbox', 1],
      ['Journal', 1],
      ['Writing', 1],
    ]);
    expect(data.drawers[1]).toMatchObject({ key: 'K', color: 'var(--color-drawer-2)', words: 22 });
    expect(data.totals).toEqual({ notes: 15, words: 95, links: 3 });
  });

  it('lists the most cited notes, the orphans and the unreferenced notes', () => {
    const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today });
    expect(data.hubs.map((h) => [h.title, h.count])).toEqual([
      ['CQRS', 2],
      ['Repository', 1],
    ]);
    expect(titles(data.orphans)).toEqual([
      '09-12-2026 - first event',
      '11-06-2026',
      'Acme - Frontend developer',
      'Design the homepage',
      'Draft the copy',
      'Globex - Fullstack engineer',
      'Hosting notes',
      'idea',
      'Initech - Node developer',
      'Job search',
      'Launch',
      'Website',
    ]);
    expect(data.orphans.total).toBe(12);
    expect(titles(data.unreferenced)).toEqual([
      '09-12-2026 - first event',
      '11-06-2026',
      'Acme - Frontend developer',
      'Blind spots',
      'Design the homepage',
      'Draft the copy',
      'Globex - Fullstack engineer',
      'Hosting notes',
      'idea',
      'Initech - Node developer',
      'Job search',
      'Launch',
      'Website',
    ]);
  });

  it('cuts long lists and keeps their total', () => {
    const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today, listLimit: 2 });
    expect(data.unreferenced).toMatchObject({
      total: 13,
      notes: [{ title: '09-12-2026 - first event' }, { title: '11-06-2026' }],
    });
  });

  it('counts the notes that link to each missing note, whatever the case of the link', () => {
    expect(getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today }).unresolved).toEqual(
      [
        { target: 'Event sourcing', count: 2 },
        { target: 'unit of work', count: 1 },
      ],
    );
  });

  it('counts the daily notes kept each month, when the vault has daily notes', () => {
    expect(getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today }).dailies).toEqual([
      { month: '2026-06', notes: 1 },
    ]);
    expect(
      getRegistersData(db, { ...settings, daily: null }, { drawers, attachments, excludedNotes, activity, today })
        .dailies,
    ).toBeNull();
  });

  it('leaves out of the missing notes the links to attachments and to excluded notes: they are no notes to write', async () => {
    const vault = await indexVault({
      ...TEMPLATES_FOLDER,
      'Images/diagram.png': '',
      'Images/notes.txt': 'plain text',
      'Templates/Daily.md': '# {{date}}',
      'Templates/Capture.md': '#capture',
      'Inbox/idea.md': [
        'An attachment by name [[diagram.png]] and by path [[Images/notes.txt]].',
        'Templates by path [[Templates/Daily]], [[Templates/Capture.md]], [[/Templates/Capture]] and by name [[Daily]].',
        'Missing files that are no notes: [[missing.png]] [[Board.canvas]].',
        'A missing note with a dot in its name: [[Next.js]].',
      ].join('\n'),
    });
    const data = getRegistersData(vault.db, vault.settings, { ...vault, activity, today });
    expect(data.unresolved).toEqual([{ target: 'Next.js', count: 1 }]);
  });

  it('gives the day-by-day calendar of the activity', () => {
    const { calendar } = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today });
    expect(calendar).toMatchObject({
      firstDay: '2026-11-02',
      activeDays: 3,
      busiestDay: { date: '2026-12-10', count: 30 },
    });
  });

  const records = (days: [string, number][]) =>
    getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity: new Map(days), today }).records;

  it('names the busiest month, the quietest finished month and the busiest day of the whole history', () => {
    expect(
      records([
        ['2024-05-02', 500],
        ['2026-11-02', 6],
        ['2026-12-10', 30],
      ]),
    ).toEqual({
      busiestMonth: { month: '2024-05', files: 500 },
      quietestMonth: { month: '2024-06', files: 0 },
      busiestDay: { date: '2024-05-02', count: 500 },
    });
  });

  it('leaves the current month out of the quietest: it is not over yet', () => {
    expect(
      records([
        ['2026-10-01', 50],
        ['2026-11-01', 40],
        ['2026-12-02', 2],
      ]).quietestMonth,
    ).toEqual({ month: '2026-11', files: 40 });
  });

  it('names no quietest month when it would be the busiest one', () => {
    expect(records([['2026-12-02', 1]])).toEqual({
      busiestMonth: { month: '2026-12', files: 1 },
      quietestMonth: null,
      busiestDay: { date: '2026-12-02', count: 1 },
    });
  });

  it('has no records without activity, nor for activity dated after today', () => {
    const none = { busiestMonth: null, quietestMonth: null, busiestDay: null };
    expect(records([])).toEqual(none);
    expect(records([['2027-01-15', 3]])).toEqual(none);
  });

  it('counts the notes waiting in the capture folder', () => {
    expect(getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity, today }).captured).toBe(1);
    expect(
      getRegistersData(db, { ...settings, captureFolder: '' }, { drawers, attachments, excludedNotes, activity, today })
        .captured,
    ).toBeNull();
  });
});
