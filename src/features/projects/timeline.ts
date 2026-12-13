import { parseDate } from '@/shared/dates';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';

export interface TimelineTask {
  path: string;
  title: string;
  status: string;
  properties: Properties;
  parent: string | null;
}

export interface TimelineRow extends TimelineTask {
  /** `YYYY-MM-DD`, as the task's dates say. */
  from: string;
  to: string;
  /** In days from the start of the timeline, cut to the year around today. */
  offset: number;
  length: number;
}

export interface TimelineView {
  /** `YYYY-MM-DD`. */
  start: string;
  end: string;
  days: number;
  rows: TimelineRow[];
  /** Tasks without a date the timeline can read. */
  unscheduled: TimelineTask[];
  /** Tasks dated only more than a year from today, a typo in a year often: listed apart, not drawn. */
  farOff: TimelineTask[];
  today: number | null;
  /** `month` is `YYYY-MM`; `length` counts only its days shown. */
  months: { month: string; offset: number; length: number }[];
  axis: { day: number; weekend: boolean }[];
}

const DAY = 86_400_000;
/** Days since 1970-01-01, or null when the value does not start with a real `YYYY-MM-DD`. */
function dayOf(value: PropertyValue | undefined): number | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? time / DAY
    : null;
}
const ISO_DAY_LENGTH = 'YYYY-MM-DD'.length;
const ISO_MONTH_LENGTH = 'YYYY-MM'.length;
const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, ISO_DAY_LENGTH);

/** Days of margin before the first day and after the last one, tasks and today included. */
const MARGIN_DAYS = 7;
/**
 * Days the timeline reaches on either side of today. It draws one element per day, so a date a
 * typo puts decades away would make it thousands of days wide; a task past this is listed apart.
 */
const REACH_DAYS = 365;
/** Days a timeline without any dated task runs before and after today: enough to scroll along, as on a full one. */
const EMPTY_BEHIND_DAYS = 30;
const EMPTY_AHEAD_DAYS = 90;
const SUNDAY = 0;
const SATURDAY = 6;

/**
 * The tasks of a board placed by their dates, read-only: a task with one date is a one-day bar. The
 * timeline runs from a week before the first task, or today, to a week after the last one, or today,
 * and reaches a year at most on either side of today. Without any dated task it still runs around
 * today, from a month before to three months after.
 */
export function timelineView(tasks: TimelineTask[], dates: { start: string; end: string }, today: Date): TimelineView {
  const { placed, unscheduled } = placeTasks(tasks, dates);
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / DAY;
  const { shown, farOff } = withinReach(placed, todayDay);
  const empty = placed.length === 0;
  const first = empty
    ? todayDay - EMPTY_BEHIND_DAYS
    : Math.min(todayDay, ...shown.map((bar) => bar.start)) - MARGIN_DAYS;
  const last = empty ? todayDay + EMPTY_AHEAD_DAYS : Math.max(todayDay, ...shown.map((bar) => bar.end)) + MARGIN_DAYS;
  return {
    start: isoDay(first),
    end: isoDay(last),
    days: last - first + 1,
    rows: shown.map(({ task, from, to, start, end }) => ({
      ...task,
      from: isoDay(from),
      to: isoDay(to),
      offset: start - first,
      length: end - start + 1,
    })),
    unscheduled,
    farOff,
    today: todayDay - first,
    months: monthsBetween(first, last),
    axis: axisBetween(first, last),
  };
}

/**
 * The tasks a year or less from today, in order, each bar cut to that year (`start`, `end`), and
 * the tasks entirely beyond it.
 */
function withinReach(placed: { task: TimelineTask; from: number; to: number }[], todayDay: number) {
  const [reachFrom, reachTo] = [todayDay - REACH_DAYS, todayDay + REACH_DAYS];
  const ordered = placed.toSorted(
    (left, right) => left.from - right.from || left.to - right.to || left.task.title.localeCompare(right.task.title),
  );
  const inReach = (bar: (typeof placed)[number]) => bar.to >= reachFrom && bar.from <= reachTo;
  return {
    shown: ordered
      .filter(inReach)
      .map((bar) => ({ ...bar, start: Math.max(bar.from, reachFrom), end: Math.min(bar.to, reachTo) })),
    farOff: ordered.filter((bar) => !inReach(bar)).map((bar) => bar.task),
  };
}

/** A task may have only one of its two dates, or have them in the wrong order. */
function placeTasks(tasks: TimelineTask[], dates: { start: string; end: string }) {
  const placed: { task: TimelineTask; from: number; to: number }[] = [];
  const undated: TimelineTask[] = [];
  for (const task of tasks) {
    const start = dayOf(task.properties[dates.start]);
    const end = dayOf(task.properties[dates.end]);
    if (start === null && end === null) undated.push(task);
    else
      placed.push({ task, from: Math.min(start ?? end!, end ?? start!), to: Math.max(start ?? end!, end ?? start!) });
  }
  return { placed, unscheduled: undated.toSorted((left, right) => left.title.localeCompare(right.title)) };
}

function monthsBetween(first: number, last: number): TimelineView['months'] {
  const months: TimelineView['months'] = [];
  for (let day = first; day <= last; day++) {
    const month = isoDay(day).slice(0, ISO_MONTH_LENGTH);
    const current = months.at(-1);
    if (current?.month === month) current.length++;
    else months.push({ month, offset: day - first, length: 1 });
  }
  return months;
}

function axisBetween(first: number, last: number): TimelineView['axis'] {
  return Array.from({ length: last - first + 1 }, (_, index) => {
    const date = new Date((first + index) * DAY);
    return { day: date.getUTCDate(), weekend: [SATURDAY, SUNDAY].includes(date.getUTCDay()) };
  });
}

/**
 * The day a timeline is drawn around: today, or the day `KASTEN_TODAY` names (`YYYY-MM-DD`), which
 * the end-to-end suite sets so the timeline of its fixture vault does not change as the days pass.
 */
export function timelineToday(env: Record<string, string | undefined> = process.env): Date {
  return (env.KASTEN_TODAY && parseDate(env.KASTEN_TODAY, 'YYYY-MM-DD')) || new Date();
}
