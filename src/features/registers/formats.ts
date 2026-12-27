import { formatDate } from '@/shared/dates';
import type { SharedMessages } from '@/shared/i18n/shared-messages';

const THOUSAND = 1000;
const COMPACT_FROM = 10_000;

function fromIso(iso: string): Date {
  const [year = 0, month = 1, day = 1] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export type RegisterFormats = ReturnType<typeof registerFormats>;

export function registerFormats({ locale, dates, registers }: SharedMessages, today: Date) {
  const number = (count: number, options?: Intl.NumberFormatOptions) => count.toLocaleString(locale, options);
  const dateLabel = (iso: string, format: string) => formatDate(fromIso(iso), format, locale);
  return {
    number,
    monthLabel: (month: string) => dateLabel(month, dates.month),
    shortMonth: (day: string) => dateLabel(day, 'MMM'),
    dayLabel: (day: string) => dateLabel(day, dates.fullDay),
    silenceBounds: (from: string, to: string): [string, string] => {
      const inThisYear = [from, to].every((day) => fromIso(day).getFullYear() === today.getFullYear());
      const format = inThisYear ? dates.day : dates.fullDay;
      return [dateLabel(from, format), dateLabel(to, format)];
    },
    compact: (count: number) =>
      count >= COMPACT_FROM ? registers.thousands(number(Math.round(count / THOUSAND))) : number(count),
  };
}
