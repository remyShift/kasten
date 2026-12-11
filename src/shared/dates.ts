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

/** The date a file name starts with, in the given format, or null. Tries the longest prefix first. */
export function parseLeadingDate(name: string, format: string, locale = 'en'): Date | null {
  for (let length = Math.min(name.length, 64); length > 0; length--) {
    const date = parseDate(name.slice(0, length), format, locale);
    if (date) return date;
  }
  return null;
}
