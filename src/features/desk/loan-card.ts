import { formatDate } from '@/shared/dates';

export interface LoanStamp {
  label: string;
  /** The month in full, with its year: what the stamp says when it is pointed at. */
  month: string;
  files: number;
  quiet: boolean;
}

/** One stamp per calendar month, for the `count` months ending with today's month; quiet months flagged. */
export function loanStamps(
  months: { month: string; files: number }[],
  locale: string,
  count: number,
  today: Date,
): LoanStamp[] {
  const byMonth = new Map(months.map((m) => [m.month, m.files]));
  const window = Array.from(
    { length: count },
    (_, i) => new Date(today.getFullYear(), today.getMonth() - (count - 1 - i), 1),
  );
  const counted = window.map((date) => ({
    date,
    files: byMonth.get(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`) ?? 0,
  }));
  const busiest = Math.max(0, ...counted.map(({ files }) => files));
  return counted.map(({ date, files }) => ({
    label: formatDate(date, 'MMM', locale),
    month: formatDate(date, 'MMMM YYYY', locale),
    files,
    quiet: busiest === 0 || files < busiest / 10,
  }));
}
