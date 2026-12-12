import type { Properties, PropertyValue } from '@/vault-index/frontmatter';

/** A task as the timeline needs it. */
export interface TimelineTask {
  path: string;
  title: string;
  status: string;
  properties: Properties;
  parent: string | null;
}

export interface TimelineRow extends TimelineTask {
  /** First and last day of the bar, `YYYY-MM-DD`. */
  from: string;
  to: string;
  /** Days from the start of the timeline to the bar, and the bar's length in days. */
  offset: number;
  length: number;
}

export interface TimelineView {
  /** First and last day shown, `YYYY-MM-DD`; empty when no task has a date. */
  start: string;
  end: string;
  days: number;
  rows: TimelineRow[];
  /** Tasks without a date the timeline can read. */
  unscheduled: TimelineTask[];
  /** Today's offset, or null when today is outside the timeline. */
  today: number | null;
  /** Each month the timeline crosses (`YYYY-MM`), where it starts and how many of its days show. */
  months: { month: string; offset: number; length: number }[];
}

const DAY = 86_400_000;
/** A date property as a day number (days since 1970-01-01), or null when it does not start with a real `YYYY-MM-DD`. */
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

/** The tasks of a board placed by their dates, read-only: a task with one date is a one-day bar. */
export function timelineView(tasks: TimelineTask[], dates: { start: string; end: string }, today: Date): TimelineView {
  const placed: { task: TimelineTask; from: number; to: number }[] = [];
  const unscheduled: TimelineTask[] = [];
  for (const task of tasks) {
    const start = dayOf(task.properties[dates.start]);
    const end = dayOf(task.properties[dates.end]);
    if (start === null && end === null) unscheduled.push(task);
    else
      placed.push({ task, from: Math.min(start ?? end!, end ?? start!), to: Math.max(start ?? end!, end ?? start!) });
  }
  const undated = unscheduled.toSorted((left, right) => left.title.localeCompare(right.title));
  if (placed.length === 0)
    return { start: '', end: '', days: 0, rows: [], unscheduled: undated, today: null, months: [] };

  const ordered = placed.toSorted(
    (left, right) => left.from - right.from || left.to - right.to || left.task.title.localeCompare(right.task.title),
  );
  const first = Math.min(...ordered.map((bar) => bar.from));
  const last = Math.max(...ordered.map((bar) => bar.to));
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / DAY;

  const months: TimelineView['months'] = [];
  for (let day = first; day <= last; day++) {
    const month = isoDay(day).slice(0, ISO_MONTH_LENGTH);
    const current = months.at(-1);
    if (current?.month === month) current.length++;
    else months.push({ month, offset: day - first, length: 1 });
  }

  return {
    start: isoDay(first),
    end: isoDay(last),
    days: last - first + 1,
    rows: ordered.map(({ task, from, to }) => ({
      ...task,
      from: isoDay(from),
      to: isoDay(to),
      offset: from - first,
      length: to - from + 1,
    })),
    unscheduled: undated,
    today: todayDay >= first && todayDay <= last ? todayDay - first : null,
    months,
  };
}
