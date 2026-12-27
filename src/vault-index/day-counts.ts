import { formatDate } from '@/shared/dates';
import { pluck, type Database } from './sqlite';

export function creationsByFileDate(db: Database): Map<string, number> {
  return countPerLocalDay(pluck(db.prepare('SELECT birthtime_ms FROM notes')).all() as number[]);
}

export function activityByFileDate(db: Database): Map<string, number> {
  return countPerLocalDay(pluck(db.prepare('SELECT mtime_ms FROM notes')).all() as number[]);
}

function countPerLocalDay(timesMs: number[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const timeMs of timesMs) {
    const day = formatDate(new Date(timeMs), 'YYYY-MM-DD');
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return days;
}

const MONTH_LENGTH = 'YYYY-MM'.length;

export function monthlyTotals(days: Map<string, number>): { month: string; files: number }[] {
  const months = new Map<string, number>();
  for (const [day, count] of days) {
    const month = day.slice(0, MONTH_LENGTH);
    months.set(month, (months.get(month) ?? 0) + count);
  }
  return [...months]
    .toSorted(([first], [second]) => first.localeCompare(second))
    .map(([month, files]) => ({ month, files }));
}
