import { describe, expect, it } from 'vitest';
import { formatDate, parseDate, parseLeadingDate, timelineToday } from './dates';

describe('formatDate', () => {
  it('uses Obsidian format tokens and the requested locale', () => {
    expect(formatDate(new Date(2026, 11, 11), 'YYYY/MMMM/DD-MM-YYYY', 'en')).toBe('2026/December/11-12-2026');
    expect(formatDate(new Date(2026, 11, 11), 'MMMM', 'fr')).toBe('décembre');
  });

  it('supports localized formats', () => {
    expect(formatDate(new Date(2026, 11, 11), 'L', 'fr')).toBe('11/12/2026');
    expect(formatDate(new Date(2026, 11, 11), 'L', 'en')).toBe('12/11/2026');
  });

  it('supports ordinal and week tokens used in Obsidian formats', () => {
    expect(formatDate(new Date(2026, 11, 11), 'Do MMMM', 'en')).toBe('11th December');
    expect(formatDate(new Date(2026, 11, 11), 'gggg-[W]ww', 'en')).toBe('2026-W50');
  });
});

describe('parseDate', () => {
  it('strictly parses a whole name, whatever the format length', () => {
    expect(parseDate('11 décembre 2026', 'D MMMM YYYY', 'fr')).toEqual(new Date(2026, 11, 11));
    expect(parseDate('11-12-2026', 'DD-MM-YYYY')).toEqual(new Date(2026, 11, 11));
  });

  it('returns null when the name is not exactly a date', () => {
    expect(parseDate('11-12-2026 notes', 'DD-MM-YYYY')).toBeNull();
    expect(parseDate('31-02-2026', 'DD-MM-YYYY')).toBeNull();
  });
});

describe('parseLeadingDate', () => {
  it('reads a date at the start of a file name', () => {
    expect(parseLeadingDate('09-12-2026 - first event', 'DD-MM-YYYY')).toEqual(new Date(2026, 11, 9));
    expect(parseLeadingDate('9 December 2026 - first event', 'D MMMM YYYY', 'en')).toEqual(new Date(2026, 11, 9));
  });

  it('returns null when the name does not start with a valid date', () => {
    expect(parseLeadingDate('Blind spots', 'DD-MM-YYYY')).toBeNull();
    expect(parseLeadingDate('31-02-2026', 'DD-MM-YYYY')).toBeNull();
  });
});

describe('timelineToday', () => {
  it('is today, or the day KASTEN_TODAY names, so the end-to-end timeline does not age with its fixture', () => {
    const now = new Date();
    expect(timelineToday({}).toDateString()).toBe(now.toDateString());
    expect(timelineToday({ KASTEN_TODAY: '2026-12-12' })).toEqual(new Date(2026, 11, 12));
    expect(timelineToday({ KASTEN_TODAY: 'soon' }).toDateString()).toBe(now.toDateString());
  });
});
