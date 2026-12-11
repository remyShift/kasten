import { formatDate } from '@/shared/dates';

export interface LoanStamp {
  label: string;
  files: number;
  quiet: boolean;
}

/** One stamp per month for the loan card: the most recent `limit` months, quiet ones flagged. */
export function loanStamps(months: { month: string; files: number }[], locale: string, limit: number): LoanStamp[] {
  const recent = months.slice(-limit);
  const busiest = Math.max(0, ...recent.map((m) => m.files));
  return recent.map(({ month, files }) => {
    const [year, monthNumber] = month.split('-').map(Number);
    return {
      label: formatDate(new Date(year, monthNumber - 1, 1), 'MMM', locale),
      files,
      quiet: files < busiest / 10,
    };
  });
}
