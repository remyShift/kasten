import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import 'dayjs/locale/fr';

dayjs.extend(customParseFormat);
dayjs.extend(localizedFormat);

/** Formats a date with Obsidian's (moment-compatible) format tokens. */
export function formatDate(date: Date, format: string, locale = 'en'): string {
  return dayjs(date).locale(locale).format(format);
}

/** Strictly parses the beginning of a file name with the given format, or returns null. */
export function parseLeadingDate(name: string, format: string, locale = 'en'): Date | null {
  const sample = formatDate(new Date(2000, 0, 1), format, locale);
  const parsed = dayjs(name.slice(0, sample.length), format, locale, true);
  return parsed.isValid() ? parsed.toDate() : null;
}
