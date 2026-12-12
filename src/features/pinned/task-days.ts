import { formatDate } from '@/shared/dates';
import type { PropertyValue } from '@/vault-index/frontmatter';
import type { Task } from '@/vault-index/projects';
import { compareText } from './text-order';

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

export type ArrivedTask<T extends DatedTask = DatedTask> = T & {
  /** The day the task arrived. */
  arrived: string;
  dated: boolean;
};

export interface StatusChange {
  path: string;
  title: string;
  status: string;
  dated: boolean;
}

export interface FollowUp<T extends DatedTask = DatedTask> {
  task: T;
  /** The day the task entered its status. */
  since: string;
  /** Days since then. */
  days: number;
  dated: boolean;
}

const MS_PER_DAY = 86_400_000;
const ENTRY = /^(\d{4})-(\d{2})-(\d{2})\s+(\S.*)$/;

/** Tasks grouped by the day they arrived: their first history entry, else the day their note was modified. */
export function arrivalsByDay<T extends DatedTask>(tasks: T[]): { day: string; tasks: ArrivedTask<T>[] }[] {
  const arrived = tasks.map((task): ArrivedTask<T> => {
    const first = historyEntries(task)[0];
    return { ...task, arrived: first?.day ?? task.modified, dated: first !== undefined };
  });
  return groupByDay(arrived, (task) => task.arrived).map(({ day, items }) => ({ day, tasks: items.toSorted(byTitle) }));
}

/**
 * Every status change of every task, under its day. A task whose status is not its last entry
 * (changed in Obsidian), or that has no history, gets one more change on the day it was modified.
 */
export function historyByDay(tasks: DatedTask[]): { day: string; entries: StatusChange[] }[] {
  return groupByDay(tasks.flatMap(statusChanges), (change) => change.day).map(({ day, items }) => ({
    day,
    entries: items
      .toSorted((left, right) => byTitle(left, right) || compareText(left.path, right.path) || left.order - right.order)
      .map(({ path, title, status, dated }) => ({ path, title, status, dated })),
  }));
}

/**
 * The tasks left in a status at least as many days as the rules give it (by status), longest
 * waiting first. A task entered its status on its last history entry, when that entry names it;
 * otherwise the status was changed outside the app, on the day the note was modified.
 */
export function followUpsDue<T extends DatedTask>(
  tasks: T[],
  rules: Record<string, number>,
  today: string,
): FollowUp<T>[] {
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
    .toSorted((left, right) => right.days - left.days || byTitle(left.task, right.task));
}

/** A task's dated changes, and one dated by its note's last change when its status is not its last entry. */
function statusChanges(task: DatedTask) {
  const entries = historyEntries(task);
  const { path, title } = task;
  const changes = entries.map((entry, order) => ({
    day: entry.day,
    order,
    path,
    title,
    status: entry.status,
    dated: true,
  }));
  if (entries.at(-1)?.status === task.status) return changes;
  return [...changes, { day: task.modified, order: entries.length, path, title, status: task.status, dated: false }];
}

/** The dated entries of a task's history, `2026-12-12 Applied` as the app writes them; anything else is skipped. */
export function historyEntries(task: Pick<Task, 'properties'>): HistoryEntry[] {
  return asList(task.properties.history).flatMap((item) => {
    const entry = typeof item === 'string' ? parseEntry(item.trim()) : null;
    return entry ? [entry] : [];
  });
}

/** Whole days from one day to a later one; days are calendar days, so a change of hour does not count. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);
}

export function localDay(date: Date): string {
  return formatDate(date, 'YYYY-MM-DD');
}

/** Items grouped under their day, newest day first, each group in the items' order. */
function groupByDay<T>(items: T[], dayOf: (item: T) => string): { day: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const day = dayOf(item);
    const group = groups.get(day) ?? [];
    group.push(item);
    groups.set(day, group);
  }
  return [...groups]
    .toSorted(([left], [right]) => (left < right ? 1 : -1))
    .map(([day, group]) => ({ day, items: group }));
}

function asList(value: PropertyValue | undefined): PropertyValue[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** `2026-12-12 Applied` → its day and status, or null for text that is not one or a day that does not exist. */
function parseEntry(text: string): HistoryEntry | null {
  const match = ENTRY.exec(text);
  if (!match) return null;
  const [, year, month, day, status] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null;
  return { day: `${year}-${month}-${day}`, status: status.trim() };
}

function byTitle(left: { title: string }, right: { title: string }): number {
  return compareText(left.title, right.title);
}
