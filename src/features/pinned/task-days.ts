import type { Task } from '@/vault-index/projects';

/**
 * A pinned project's tasks seen day by day, from their `history` (ADR 0010, 0012). A status
 * changed outside the app has no entry: it is dated by the day its note was last modified, and
 * marked as not dated (`dated: false`). Days are local `YYYY-MM-DD` strings, newest first.
 * No server import here: the list view groups the tasks it filters in the browser.
 */

export type DatedTask = Pick<Task, 'path' | 'title' | 'status' | 'properties'> & {
  /** The local day the note was last modified. */
  modified: string;
};

export interface HistoryEntry {
  day: string;
  status: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function localDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whole days from one day to a later one; days are calendar days, so a change of hour does not count. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const ENTRY = /^(\d{4})-(\d{2})-(\d{2})\s+(\S.*)$/;

/** The dated entries of a task's history, `2026-12-12 Applied` as the app writes them; anything else is skipped. */
export function historyEntries(task: Pick<Task, 'properties'>): HistoryEntry[] {
  const history = task.properties.history;
  const items = history === undefined ? [] : Array.isArray(history) ? history : [history];
  return items.flatMap((item) => {
    const match = typeof item === 'string' ? ENTRY.exec(item.trim()) : null;
    if (!match) return [];
    const [, year, month, day, status] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return [];
    return [{ day: `${year}-${month}-${day}`, status: status.trim() }];
  });
}

/** Items grouped under their day, newest day first, each group in the items' order. */
function groupByDay<T>(items: T[], dayOf: (item: T) => string): { day: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const day = dayOf(item);
    const group = groups.get(day);
    if (group) group.push(item);
    else groups.set(day, [item]);
  }
  return [...groups].sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0)).map(([day, group]) => ({ day, items: group }));
}

const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });

export type ArrivedTask<T extends DatedTask = DatedTask> = T & {
  /** The day the task arrived. */
  arrived: string;
  dated: boolean;
};

/** Tasks grouped by the day they arrived: their first history entry, else the day their note was modified. */
export function arrivalsByDay<T extends DatedTask>(tasks: T[]): { day: string; tasks: ArrivedTask<T>[] }[] {
  const arrived = tasks.map((t): ArrivedTask<T> => {
    const first = historyEntries(t)[0];
    return { ...t, arrived: first?.day ?? t.modified, dated: first !== undefined };
  });
  return groupByDay(arrived, (t) => t.arrived).map(({ day, items }) => ({ day, tasks: items.sort(byTitle) }));
}

export interface StatusChange {
  path: string;
  title: string;
  status: string;
  dated: boolean;
}

/**
 * Every status change of every task, under its day. A task whose status is not its last entry
 * (changed in Obsidian), or that has no history, gets one more change on the day it was modified.
 */
export function historyByDay(tasks: DatedTask[]): { day: string; entries: StatusChange[] }[] {
  const changes = tasks.flatMap((t) => {
    const entries = historyEntries(t);
    const dated = entries.map((e, order) => ({ day: e.day, order, path: t.path, title: t.title, status: e.status, dated: true }));
    if (entries.at(-1)?.status === t.status) return dated;
    return [...dated, { day: t.modified, order: entries.length, path: t.path, title: t.title, status: t.status, dated: false }];
  });
  return groupByDay(changes, (c) => c.day).map(({ day, items }) => ({
    day,
    entries: items.sort((a, b) => byTitle(a, b) || a.path.localeCompare(b.path) || a.order - b.order).map(({ path, title, status, dated }) => ({ path, title, status, dated })),
  }));
}

export interface FollowUp<T extends DatedTask = DatedTask> {
  task: T;
  /** The day the task entered its status. */
  since: string;
  /** Days since then. */
  days: number;
  dated: boolean;
}

/**
 * The tasks left in a status at least as many days as the rules give it (by status), longest
 * waiting first. A task entered its status on its last history entry, when that entry names it;
 * otherwise the status was changed outside the app, on the day the note was modified.
 */
export function followUpsDue<T extends DatedTask>(tasks: T[], rules: Record<string, number>, today: string): FollowUp<T>[] {
  return tasks
    .flatMap((task) => {
      const limit = rules[task.status];
      if (limit === undefined) return [];
      const last = historyEntries(task).at(-1);
      const dated = last?.status === task.status;
      const since = dated ? last.day : task.modified;
      const days = daysBetween(since, today);
      return days >= limit ? [{ task, since, days, dated }] : [];
    })
    .sort((a, b) => b.days - a.days || byTitle(a.task, b.task));
}
