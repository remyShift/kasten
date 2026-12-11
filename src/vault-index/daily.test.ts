import { describe, expect, it } from 'vitest';
import { dailyNotePath, findDailyNotes, type DailySettings } from './daily';

const settings: DailySettings = { folder: 'Journal', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'en' };

describe('dailyNotePath', () => {
  it('builds the path of a given day', () => {
    expect(dailyNotePath(new Date(2026, 11, 11), settings)).toBe('Journal/2026/December/11-12-2026.md');
  });

  it('works without a folder', () => {
    expect(dailyNotePath(new Date(2026, 11, 11), { folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' })).toBe('2026-12-11.md');
  });
});

describe('findDailyNotes', () => {
  it('keeps notes whose name is exactly a date, newest first, wherever they sit under the folder', () => {
    const found = findDailyNotes(
      ['Journal/2026/June/11-06-2026.md', 'Journal/14-09-2026.md', 'Journal/2026/2026.md', 'Journal/11-06-2026 notes.md', 'Other/12-06-2026.md'],
      settings,
    );
    expect(found.map((d) => d.path)).toEqual(['Journal/14-09-2026.md', 'Journal/2026/June/11-06-2026.md']);
  });

  it('handles variable-length formats', () => {
    const found = findDailyNotes(['Days/11 December 2026.md', 'Days/Notes.md'], { folder: 'Days', pathFormat: 'D MMMM YYYY', locale: 'en' });
    expect(found).toEqual([{ path: 'Days/11 December 2026.md', date: new Date(2026, 11, 11) }]);
  });
});
