import { describe, expect, it } from 'vitest';
import { historyDateFormat, historyEntry } from './task-history';

const at = new Date(2026, 11, 5);

describe('an entry of a task history (ADR 0053)', () => {
  it("is dated in the vault's format", () => {
    expect(historyEntry('Found', { at, dateFormat: 'DD-MM-YYYY', history: [] })).toBe('05-12-2026 Found');
    expect(historyEntry('Found', { at, dateFormat: 'M/D/YYYY', history: [] })).toBe('12/5/2026 Found');
  });

  it('is dated YYYY-MM-DD for a caller that does not know the format', () => {
    expect(historyEntry('Found', { at, dateFormat: undefined, history: [] })).toBe('2026-12-05 Found');
  });

  it('keeps YYYY-MM-DD in a history whose last entry is written so', () => {
    const entry = (history: string[]) => historyEntry('Applied', { at, dateFormat: 'DD-MM-YYYY', history });
    expect(entry(['2026-12-01 Found'])).toBe('2026-12-05 Applied');
    expect(entry(['2026-12-01 Found', '02-12-2026 Seen'])).toBe('05-12-2026 Applied');
    expect(entry(['written by hand'])).toBe('05-12-2026 Applied');
  });
});

describe('the format a history is dated in', () => {
  it("is the vault's when it writes a day in figures without a space", () => {
    for (const format of ['YYYY-MM-DD', 'DD-MM-YYYY', 'D/M/YYYY', 'DD.MM.YY', 'YYYYMMDD'])
      expect(historyDateFormat(format)).toBe(format);
  });

  it('is YYYY-MM-DD when a month in letters or a space would hide where the status starts', () => {
    for (const format of ['D MMMM YYYY', 'DD-MMM-YYYY', 'DD MM YYYY', undefined])
      expect(historyDateFormat(format)).toBe('YYYY-MM-DD');
  });
});
