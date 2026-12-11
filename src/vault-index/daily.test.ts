import { describe, expect, it } from 'vitest';
import { dailyNotePath, findDailyNotes, type DailySettings } from './daily';

const settings: DailySettings = { folder: 'Journal', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'en' };

describe('the path of a daily note', () => {
  it('follows the folder and the date format', () => {
    expect(dailyNotePath(new Date(2026, 11, 11), settings)).toBe('Journal/2026/December/11-12-2026.md');
  });

  it('sits at the vault root without a folder', () => {
    expect(dailyNotePath(new Date(2026, 11, 11), { folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' })).toBe('2026-12-11.md');
  });
});

describe('finding the daily notes', () => {
  it('keeps notes whose name is exactly a date, newest first, wherever they sit under the folder', () => {
    const found = findDailyNotes(
      ['Journal/2026/June/11-06-2026.md', 'Journal/14-09-2026.md', 'Journal/2026/2026.md', 'Journal/11-06-2026 notes.md', 'Other/12-06-2026.md'],
      settings,
    );
    expect(found.map((d) => d.path)).toEqual(['Journal/14-09-2026.md', 'Journal/2026/June/11-06-2026.md']);
  });

  it('variable-length formats are read too', () => {
    const found = findDailyNotes(['Days/11 December 2026.md', 'Days/Notes.md'], { folder: 'Days', pathFormat: 'D MMMM YYYY', locale: 'en' });
    expect(found).toEqual([{ path: 'Days/11 December 2026.md', date: new Date(2026, 11, 11) }]);
  });
});

describe('daily notes named with a weekday', () => {
  it('are found in any locale', () => {
    const today = new Date(2026, 11, 20);
    const fr = findDailyNotes(['Days/vendredi 11 décembre 2026.md'], { folder: 'Days', pathFormat: 'dddd D MMMM YYYY', locale: 'fr' }, today);
    const en = findDailyNotes(['Days/Friday, December 11 2026.md'], { folder: 'Days', pathFormat: 'dddd, MMMM D YYYY', locale: 'en' }, today);
    expect(fr.map((d) => d.date)).toEqual([new Date(2026, 11, 11)]);
    expect(en.map((d) => d.date)).toEqual([new Date(2026, 11, 11)]);
  });
});

