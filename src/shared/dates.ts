import dayjs from 'dayjs';
import advancedFormat from 'dayjs/plugin/advancedFormat';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import weekOfYear from 'dayjs/plugin/weekOfYear';
import weekYear from 'dayjs/plugin/weekYear';
import 'dayjs/locale/fr';

dayjs.extend(customParseFormat);
dayjs.extend(localizedFormat);
dayjs.extend(advancedFormat);
dayjs.extend(weekOfYear);
dayjs.extend(weekYear);

export const ISO_DAY_FORMAT = 'YYYY-MM-DD';

export interface DateNotation {
  format: string;
  locale: string;
}

/** Always read, whatever the vault's format: Obsidian's own date property writes it (ADR 0048). */
export const ISO_NOTATION: DateNotation = { format: ISO_DAY_FORMAT, locale: 'en' };

export function formatDate(date: Date, format: string, locale = 'en'): string {
  return dayjs(date).locale(locale).format(format);
}

export function parseDate(text: string, format: string, locale = 'en'): Date | null {
  const parsed = dayjs(text, format, locale, true);
  return parsed.isValid() ? parsed.toDate() : null;
}

export const isoDate = (date: Date) => formatDate(date, ISO_DAY_FORMAT);

interface Written {
  shapes: Set<string>;
  lengths: number[];
}

const writtenCache = new Map<string, Written>();

const shapeOf = (text: string) => text.replace(/\d/g, '0');

function writtenIn({ format, locale }: DateNotation): Written {
  const key = `${locale}|${format}`;
  let written = writtenCache.get(key);
  if (!written) {
    const shapes = new Set<string>();
    for (let day = 0; day < 366; day++) shapes.add(shapeOf(formatDate(new Date(2024, 0, 1 + day), format, locale)));
    const lengths = [...new Set([...shapes].map((shape) => shape.length))].toSorted((left, right) => right - left);
    written = { shapes, lengths };
    writtenCache.set(key, written);
  }
  return written;
}

export function parseLeadingDate(name: string, format: string, locale = 'en'): Date | null {
  return leadingDate(name, { format, locale })?.date ?? null;
}

function leadingDate(text: string, notation: DateNotation): { date: Date; length: number } | null {
  for (const length of writtenIn(notation).lengths) {
    if (length > text.length) continue;
    const date = parseDate(text.slice(0, length), notation.format, notation.locale);
    if (date) return { date, length };
  }
  return null;
}

/** As `parseLeadingDate`, but no digit may follow: `15-12-20` is not how `15-12-2026` starts. */
export function startsWithDate(text: string, notation: DateNotation): Date | null {
  const found = leadingDate(text, notation);
  return found && !/^\d/.test(text.slice(found.length)) ? found.date : null;
}

export function isDateIn(text: string, notation: DateNotation): boolean {
  return writtenIn(notation).shapes.has(shapeOf(text)) && parseDate(text, notation.format, notation.locale) !== null;
}

const SAMPLE_MOMENTS = [new Date('2026-01-02T00:00'), new Date('2027-11-23T15:47:38')];

/**
 * Read back the same, by `YYYY-MM-DD` too when it can: that one is always read first, so `YYYY-DD-MM` would have its
 * days taken for months.
 */
export function isDayFormat(format: string): boolean {
  return SAMPLE_MOMENTS.every((moment) => {
    const midnight = new Date(moment.getFullYear(), moment.getMonth(), moment.getDate());
    const written = formatDate(moment, format);
    const isMidnight = (date: Date | null) => date?.getTime() === midnight.getTime();
    return (
      written === formatDate(midnight, format) &&
      isMidnight(parseDate(written, format)) &&
      isMidnight(parseDate(written, ISO_DAY_FORMAT) ?? midnight)
    );
  });
}
