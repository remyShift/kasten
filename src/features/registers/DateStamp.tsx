import { monthLabelDays, type CalendarDay } from './activity-calendar';
import { Card } from './Card';
import type { RegisterParts } from './register-parts';

/** One scale of the accent: the busiest days take its text shade, which keeps its hue in both themes. */
const DAY =
  'block data-[level=0]:border data-[level=0]:border-kraft-line data-[level=1]:bg-accent/30 data-[level=2]:bg-accent/55 data-[level=3]:bg-accent/80 data-[level=4]:bg-accent-text';
/** DAY_GAP_PX is the `gap-1` between two days. */
const DAY_MIN_PX = 16;
const DAY_MAX_PX = 40;
const DAY_GAP_PX = 4;

/** The calendar of what each day counts. */
export function DateStamp(parts: RegisterParts) {
  const { copy, days, formats } = parts;
  const { calendar } = parts.registers;
  return (
    <Card
      title={calendar.firstDay ? days.calendar(formats.dayLabel(calendar.firstDay)) : copy.calendarTitle}
      className="kraft [&_h2]:text-15 [&_h2]:tracking-widest"
    >
      {calendar.weeks.length === 0 ? (
        <p className="mt-2.5 text-muted">{days.none}</p>
      ) : (
        <>
          <p className="mt-1 text-13">{copy.calendarSummary(calendar.activeDays, calendar.coveredDays)}</p>
          <Calendar {...parts} />
          <Legend copy={copy} />
          <Silence {...parts} />
        </>
      )}
    </Card>
  );
}

function Calendar(parts: RegisterParts) {
  const { calendar } = parts.registers;
  const columns = weekColumns(calendar.weeks.length);
  return (
    <div className="mt-3.5 overflow-x-auto pb-1">
      <div style={{ maxWidth: columns.maxWidth }}>
        <div
          role="img"
          aria-label={parts.days.calendarLabel(calendar.activeDays, calendar.coveredDays)}
          className="grid gap-1"
          style={{ gridTemplateColumns: columns.template }}
        >
          {calendar.weeks.map((week, at) => (
            <Week key={at} week={week} {...parts} />
          ))}
        </div>
        <div
          className="mt-1.5 grid gap-1 text-12 *:whitespace-nowrap *:last:justify-self-end"
          style={{ gridTemplateColumns: columns.template }}
          aria-hidden="true"
        >
          {monthLabelDays(calendar.weeks).map((day, at) => (
            <span key={at}>{day ? parts.formats.shortMonth(day) : ''}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Week({ week, copy, days, formats }: RegisterParts & { week: (CalendarDay | null)[] }) {
  return (
    <div className="grid grid-rows-7 gap-1">
      {week.map((day, at) =>
        day ? (
          <span
            key={at}
            className={`${DAY} aspect-square`}
            data-level={day.level}
            title={copy.calendarDay(formats.dayLabel(day.date), days.count(day.count))}
          />
        ) : (
          <span key={at} className="block aspect-square" />
        ),
      )}
    </div>
  );
}

const LEVELS = ['0', '1', '2', '3', '4'];

function Legend({ copy }: Pick<RegisterParts, 'copy'>) {
  return (
    <div className="mt-2.5 flex items-center gap-1.5 text-12" aria-hidden="true">
      {copy.legendLess}
      {LEVELS.map((level) => (
        <span key={level} className={`${DAY} size-3.5`} data-level={level} />
      ))}
      {copy.legendMore}
    </div>
  );
}

function Silence({ registers, days, formats }: RegisterParts) {
  const { longestSilence } = registers.calendar;
  if (!longestSilence) return null;
  return (
    <p className="mt-2 origin-left -rotate-1 font-hand text-24 leading-tight text-stamp">
      {days.silence(longestSilence.days, ...formats.silenceBounds(longestSilence.from, longestSilence.to))}
    </p>
  );
}

/**
 * The stamp's week columns share the card's width: a day grows from its smallest size to fill it,
 * up to its largest, past which a short calendar leaves the rest of the card empty. Narrower than
 * the smallest days, the calendar scrolls.
 */
function weekColumns(weeks: number) {
  return {
    template: `repeat(${weeks}, minmax(${DAY_MIN_PX}px, 1fr))`,
    maxWidth: `${weeks * DAY_MAX_PX + (weeks - 1) * DAY_GAP_PX}px`,
  };
}
