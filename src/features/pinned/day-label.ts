import { formatDate } from '@/shared/dates';
import type { Messages } from '@/shared/i18n/fr';

/** Without its weekday; the year only when it is not the current one. */
export function historyDayLabel(day: string, today: string, messages: Messages): string {
  const format = sameYear(day, today) ? messages.dates.day : messages.dates.fullDay;
  return formatDate(localDate(day), format, messages.locale);
}

/** With its weekday; the year only when it is not the current one. */
export function dayLabel(day: string, today: string, messages: Messages): string {
  const format = sameYear(day, today) ? messages.dates.weekday : messages.dates.fullWeekday;
  return formatDate(localDate(day), format, messages.locale);
}

const YEAR_DIGITS = 4;
const sameYear = (day: string, today: string) => day.slice(0, YEAR_DIGITS) === today.slice(0, YEAR_DIGITS);

/** A date-time without an offset is read in local time, as the day was written. */
const localDate = (day: string) => new Date(`${day}T00:00`);
