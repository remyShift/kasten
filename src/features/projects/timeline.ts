import { ISO_DAY_FORMAT, ISO_NOTATION, parseDate, startsWithDate, type DateNotation } from '@/shared/dates';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';

export interface TimelineTask {
  path: string;
  title: string;
  status: string;
  properties: Properties;
  parent: string | null;
}

interface TimelineDates {
  start: string;
  end: string;
  notation: DateNotation;
}

export interface TimelineRow extends TimelineTask {
  from: string;
  to: string;
  offset: number;
  length: number;
}

export interface TimelineView {
  start: string;
  end: string;
  days: number;
  rows: TimelineRow[];
  unscheduled: TimelineTask[];
  farOff: TimelineTask[];
  today: number;
  months: { month: string; offset: number; length: number }[];
  axis: { day: number; weekend: boolean }[];
}

const DAY = 86_400_000;
function dayOf(value: PropertyValue | undefined, notation: DateNotation): number | null {
  // A format of digits alone, `YYYYMMDD`, reads as a number.
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = startsWithDate(String(value), ISO_NOTATION) ?? startsWithDate(String(value), notation);
  return date && Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY;
}
const ISO_DAY_LENGTH = ISO_DAY_FORMAT.length;
const ISO_MONTH_LENGTH = 'YYYY-MM'.length;
const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, ISO_DAY_LENGTH);

const MARGIN_DAYS = 7;
const BEHIND_DAYS = 90;
const AHEAD_DAYS = 180;
/**
 * It draws one element per day, so a date a typo puts decades away would make it thousands of days wide; a task past
 * this is listed apart.
 */
const REACH_DAYS = 365;
const SUNDAY = 0;
const SATURDAY = 6;

export function timelineView(tasks: TimelineTask[], dates: TimelineDates, today: Date): TimelineView {
  const { placed, unscheduled } = placeTasks(tasks, dates);
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / DAY;
  const { shown, farOff } = withinReach(placed, todayDay);
  const first = Math.min(todayDay - BEHIND_DAYS, ...shown.map((bar) => bar.start - MARGIN_DAYS));
  const last = Math.max(todayDay + AHEAD_DAYS, ...shown.map((bar) => bar.end + MARGIN_DAYS));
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

function placeTasks(tasks: TimelineTask[], dates: TimelineDates) {
  const placed: { task: TimelineTask; from: number; to: number }[] = [];
  const undated: TimelineTask[] = [];
  for (const task of tasks) {
    const start = dayOf(task.properties[dates.start], dates.notation);
    const end = dayOf(task.properties[dates.end], dates.notation);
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

export function timelineToday(env: Record<string, string | undefined> = process.env): Date {
  return (env.KASTEN_TODAY && parseDate(env.KASTEN_TODAY, ISO_DAY_FORMAT)) || new Date();
}
