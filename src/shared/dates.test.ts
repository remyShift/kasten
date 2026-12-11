import { describe, expect, it } from 'vitest';
import { formatDate, parseLeadingDate } from './dates';

describe('formatDate', () => {
  it('uses Obsidian format tokens and the requested locale', () => {
    expect(formatDate(new Date(2026, 11, 11), 'YYYY/MMMM/DD-MM-YYYY', 'en')).toBe('2026/December/11-12-2026');
    expect(formatDate(new Date(2026, 11, 11), 'MMMM', 'fr')).toBe('décembre');
  });

  it('supports localized formats', () => {
    expect(formatDate(new Date(2026, 11, 11), 'L', 'fr')).toBe('11/12/2026');
    expect(formatDate(new Date(2026, 11, 11), 'L', 'en')).toBe('12/11/2026');
  });
});

describe('parseLeadingDate', () => {
  it('reads a date at the start of a file name', () => {
    expect(parseLeadingDate('09-12-2026 - first event', 'DD-MM-YYYY')).toEqual(new Date(2026, 11, 9));
  });

  it('returns null when the name does not start with a valid date', () => {
    expect(parseLeadingDate('Blind spots', 'DD-MM-YYYY')).toBeNull();
    expect(parseLeadingDate('31-02-2026', 'DD-MM-YYYY')).toBeNull();
  });
});
