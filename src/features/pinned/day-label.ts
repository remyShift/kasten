import { formatDate } from '@/shared/dates';
import type { Messages } from '@/shared/i18n/fr';

/** A day of a pinned project's views, with its weekday; the year only when it is not the current one. */
export function dayLabel(day: string, today: string, t: Messages): string {
  const [year, month, date] = day.split('-').map(Number);
  const format = day.slice(0, 4) === today.slice(0, 4) ? t.dates.weekday : t.dates.fullWeekday;
  return formatDate(new Date(year, month - 1, date), format, t.locale);
}
