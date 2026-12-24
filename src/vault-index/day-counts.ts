import { formatDate } from '@/shared/dates';
import { pluck, type Database } from './sqlite';

/**
 * The notes counted per local day (`YYYY-MM-DD`) from the index alone. Apart from `git-history.ts`, which starts
 * git: the Obsidian plugin counts with this module alone unless its user names a git (ADR 0039, 0050).
 */

/** One per note, on the day its file was created. */
export function creationsByFileDate(db: Database): Map<string, number> {
  return countPerLocalDay(pluck(db.prepare('SELECT birthtime_ms FROM notes')).all() as number[]);
}

/** One per note, on the day its file last changed. */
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

/** Oldest month first. */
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
