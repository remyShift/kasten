import { formatDate } from '@/shared/dates';
import type { Messages } from '@/shared/i18n/fr';

/** A day of a task's history, without its weekday; the year only when it is not the current one. */
export function historyDayLabel(day: string, today: string, messages: Messages): string {
  const [year, month, date] = day.split('-').map(Number);
  const format = year === Number(today.split('-')[0]) ? messages.dates.day : messages.dates.fullDay;
  return formatDate(new Date(year, month - 1, date), format, messages.locale);
}

/** A day of a pinned project's views, with its weekday; the year only when it is not the current one. */
export function dayLabel(day: string, today: string, messages: Messages): string {
  const [year, month, date] = day.split('-').map(Number);
  const format = year === Number(today.split('-')[0]) ? messages.dates.weekday : messages.dates.fullWeekday;
  return formatDate(new Date(year, month - 1, date), format, messages.locale);
}
