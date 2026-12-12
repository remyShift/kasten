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

/** Formats a date with Obsidian's (moment-compatible) format tokens. */
export function formatDate(date: Date, format: string, locale = 'en'): string {
  return dayjs(date).locale(locale).format(format);
}

/** Strictly parses a whole string with the given format, or returns null. */
export function parseDate(text: string, format: string, locale = 'en'): Date | null {
  const parsed = dayjs(text, format, locale, true);
  return parsed.isValid() ? parsed.toDate() : null;
}

/**
 * The day a timeline is drawn around: today, or the day `KASTEN_TODAY` names (`YYYY-MM-DD`), which
 * the end-to-end suite sets so the timeline of its fixture vault does not change as the days pass.
 */
export function timelineToday(env: Record<string, string | undefined> = process.env): Date {
  return (env.KASTEN_TODAY && parseDate(env.KASTEN_TODAY, 'YYYY-MM-DD')) || new Date();
}

const lengthsCache = new Map<string, number[]>();

/** The lengths a date can take in this format (month and weekday names vary), longest first. */
function formattedLengths(format: string, locale: string): number[] {
  const key = `${locale}|${format}`;
  let lengths = lengthsCache.get(key);
  if (!lengths) {
    const found = new Set<number>();
    for (let day = 0; day < 366; day++) found.add(formatDate(new Date(2024, 0, 1 + day), format, locale).length);
    lengths = [...found].sort((a, b) => b - a);
    lengthsCache.set(key, lengths);
  }
  return lengths;
}

/** The date a file name starts with, in the given format, or null. */
export function parseLeadingDate(name: string, format: string, locale = 'en'): Date | null {
  for (const length of formattedLengths(format, locale)) {
    if (length > name.length) continue;
    const date = parseDate(name.slice(0, length), format, locale);
    if (date) return date;
  }
  return null;
}
