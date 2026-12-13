export interface CalendarDay {
  date: string;
  count: number;
  /** 0 for a silent day, then 1 to 4 by quartile of the busy days. */
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ActivityCalendar {
  /** Monday-first columns; null for days outside the covered range. */
  weeks: (CalendarDay | null)[][];
  activeDays: number;
  coveredDays: number;
  firstDay: string | null;
  /** Longest run of silent days (at least a week), the one still running included. */
  longestSilence: { days: number; from: string; to: string } | null;
  busiestDay: { date: string; count: number } | null;
}

const MIN_SILENCE = 7;

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const mondayOf = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const fromIso = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));

/** A day-by-day calendar of activity, ending today, over at most `maxWeeks` weeks. */
export function activityCalendar(activity: Map<string, number>, today: Date, maxWeeks = 53): ActivityCalendar {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  // Days after today (a clock or a commit date in the future) are not drawn, so they count for nothing.
  const active = [...activity]
    .filter(([d, n]) => n > 0 && d <= iso(end))
    .map(([d]) => d)
    .sort();
  if (active.length === 0)
    return { weeks: [], activeDays: 0, coveredDays: 0, firstDay: null, longestSilence: null, busiestDay: null };

  const earliest = addDays(mondayOf(end), -7 * (maxWeeks - 1));
  const first = fromIso(active[0]) < earliest ? earliest : fromIso(active[0]);

  const busy = active
    .map((d) => activity.get(d) ?? 0)
    .filter((n, i) => fromIso(active[i]) >= first)
    .sort((a, b) => a - b);
  const at = (q: number) => busy[Math.floor((busy.length - 1) * q)] ?? 0;
  const [q1, q2, q3] = [at(0.25), at(0.5), at(0.75)];
  const max = busy[busy.length - 1] ?? 0;
  // The busiest days always get the darkest stamp, even when every busy day counts the same.
  const level = (n: number): CalendarDay['level'] =>
    n <= 0 ? 0 : n >= max || n > q3 ? 4 : n <= q1 ? 1 : n <= q2 ? 2 : 3;

  const weeks: (CalendarDay | null)[][] = [];
  let activeDays = 0;
  let coveredDays = 0;
  let busiestDay: ActivityCalendar['busiestDay'] = null;
  let silence: { days: number; from: string } | null = null;
  let longestSilence: ActivityCalendar['longestSilence'] = null;
  const closeSilence = (to: Date) => {
    if (silence && silence.days >= MIN_SILENCE && silence.days > (longestSilence?.days ?? 0)) {
      longestSilence = { days: silence.days, from: silence.from, to: iso(to) };
    }
    silence = null;
  };

  for (let monday = mondayOf(first); monday <= end; monday = addDays(monday, 7)) {
    const week: (CalendarDay | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(monday, i);
      if (day < first || day > end) {
        week.push(null);
        continue;
      }
      const date = iso(day);
      const count = activity.get(date) ?? 0;
      coveredDays++;
      if (count > 0) {
        activeDays++;
        if (!busiestDay || count > busiestDay.count) busiestDay = { date, count };
        closeSilence(addDays(day, -1));
      } else {
        silence = silence ? { days: silence.days + 1, from: silence.from } : { days: 1, from: date };
      }
      week.push({ date, count, level: level(count) });
    }
    weeks.push(week);
  }
  closeSilence(end);
  return { weeks, activeDays, coveredDays, firstDay: iso(first), longestSilence, busiestDay };
}

/**
 * The day whose month names each week of the calendar, or null: a week that holds the 1st of a month
 * names that month, the first week names the month it starts in. A name is wider than a week, so the
 * first week stays unnamed when the next one opens a month.
 */
export function monthLabelDays(weeks: ActivityCalendar['weeks']): (string | null)[] {
  const opening = weeks.map((week) => week.find((day) => day?.date.endsWith('-01'))?.date ?? null);
  return weeks.map((week, index) => {
    if (opening[index]) return opening[index];
    if (index > 0 || opening[1]) return null;
    return week.find((day) => day !== null)?.date ?? null;
  });
}
