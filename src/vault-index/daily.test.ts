import { describe, expect, it } from 'vitest';
import { dailyNotePath, findDailyNotes, hasDailyNamedNote, type DailySettings } from './daily';

const settings: DailySettings = { folder: 'Journal', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'en' };

describe('the path of a daily note', () => {
  it('follows the folder and the date format', () => {
    expect(dailyNotePath(new Date(2026, 11, 11), settings)).toBe('Journal/2026/December/11-12-2026.md');
  });

  it('sits at the vault root without a folder', () => {
    expect(dailyNotePath(new Date(2026, 11, 11), { folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' })).toBe(
      '2026-12-11.md',
    );
  });
});

describe('finding the daily notes', () => {
  it('keeps notes whose name is exactly a date, newest first, wherever they sit under the folder', () => {
    const found = findDailyNotes(
      [
        'Journal/2026/June/11-06-2026.md',
        'Journal/14-09-2026.md',
        'Journal/2026/2026.md',
        'Journal/11-06-2026 notes.md',
        'Other/12-06-2026.md',
      ],
      settings,
    );
    expect(found.map((daily) => daily.path)).toEqual(['Journal/14-09-2026.md', 'Journal/2026/June/11-06-2026.md']);
  });

  it('at the vault root, only takes notes as deep as the format puts them', () => {
    const root: DailySettings = { folder: '', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'en' };
    const found = findDailyNotes(
      [
        '2026/June/11-06-2026.md',
        '2026/june/12-06-2026.md',
        'Meetings/14-09-2026.md',
        '15-09-2026.md',
        '2026/July/notes.md',
      ],
      root,
    );
    expect(found.map((daily) => daily.path)).toEqual(['2026/june/12-06-2026.md', '2026/June/11-06-2026.md']);
  });

  it('at the vault root, folder names do not have to be in the configured language', () => {
    const root: DailySettings = { folder: '', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'fr' };
    const found = findDailyNotes(['2026/December/11-12-2026.md', '2026/décembre/12-12-2026.md'], root);
    expect(found.map((daily) => daily.path)).toEqual(['2026/décembre/12-12-2026.md', '2026/December/11-12-2026.md']);
  });

  it('at the vault root, folders that do not depend on the language must match the date', () => {
    const root: DailySettings = { folder: '', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'en' };
    const found = findDailyNotes(
      ['2026/December/12-12-2026.md', 'Projects/Kasten/12-12-2026.md', '2025/December/11-12-2026.md'],
      root,
    );
    expect(found.map((daily) => daily.path)).toEqual(['2026/December/12-12-2026.md']);
  });

  it('at the vault root, a literal folder in the format must be there', () => {
    const root: DailySettings = { folder: '', pathFormat: '[Journal]/YYYY-MM-DD', locale: 'en' };
    const found = findDailyNotes(['journal/2026-03-14.md', 'Meetings/2026-03-15.md'], root);
    expect(found.map((daily) => daily.path)).toEqual(['journal/2026-03-14.md']);
  });

  it('a dated note elsewhere in the vault is not a daily note when dailies sit at the root', () => {
    const found = findDailyNotes(['Meetings/2026-03-14.md', '2026-03-15.md'], {
      folder: '',
      pathFormat: 'YYYY-MM-DD',
      locale: 'en',
    });
    expect(found.map((daily) => daily.path)).toEqual(['2026-03-15.md']);
  });

  it('variable-length formats are read too', () => {
    const found = findDailyNotes(['Days/11 December 2026.md', 'Days/Notes.md'], {
      folder: 'Days',
      pathFormat: 'D MMMM YYYY',
      locale: 'en',
    });
    expect(found).toEqual([{ path: 'Days/11 December 2026.md', date: new Date(2026, 11, 11) }]);
  });
});

describe('daily notes named with a weekday', () => {
  it('are found in any locale', () => {
    const today = new Date(2026, 11, 20);
    const fr = findDailyNotes(
      ['Days/vendredi 11 décembre 2026.md'],
      { folder: 'Days', pathFormat: 'dddd D MMMM YYYY', locale: 'fr' },
      today,
    );
    const en = findDailyNotes(
      ['Days/Friday, December 11 2026.md'],
      { folder: 'Days', pathFormat: 'dddd, MMMM D YYYY', locale: 'en' },
      today,
    );
    expect(fr.map((daily) => daily.date)).toEqual([new Date(2026, 11, 11)]);
    expect(en.map((daily) => daily.date)).toEqual([new Date(2026, 11, 11)]);
  });
});

describe('a note named like a daily note', () => {
  const root: DailySettings = { folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' };

  it('is spotted anywhere in the vault, even where daily notes are not looked for', () => {
    expect(hasDailyNamedNote(['Archive/2025/2025-09-14.md', 'Knowledge/CQRS.md'], root)).toBe(true);
  });

  it('is only looked for in a vault-root setup, where a daily folder does not already say where dailies are', () => {
    expect(
      hasDailyNamedNote(['Meetings/2026-03-14.md'], { folder: 'Journal', pathFormat: 'YYYY-MM-DD', locale: 'en' }),
    ).toBe(false);
  });

  it('is not spotted in a vault without one', () => {
    expect(hasDailyNamedNote(['Knowledge/CQRS.md', 'Archive/2025-09-14 notes.md'], root)).toBe(false);
  });
});
