import Link from 'next/link';
import { connection } from 'next/server';
import { useId, type ReactNode } from 'react';
import { formatDate } from '@/shared/dates';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { folderHref, noteHref } from '@/shared/routes';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { readVaultActivity } from '@/vault-index/activity';
import type { NoteRef } from '@/vault-index/graph-queries';
import { getIndex } from '@/vault-index/index-service';
import { monthLabelDays, type ActivityCalendar } from './activity-calendar';
import { getRegistersData } from './registers-data';

const fromIso = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)) || 1);
/** Numbers and dates the way the interface language writes them. */
const formats = (t: Messages) => {
  const number = (n: number, options?: Intl.NumberFormatOptions) => n.toLocaleString(t.locale, options);
  return {
    number,
    monthLabel: (month: string) => formatDate(fromIso(month), t.dates.month, t.locale),
    dayLabel: (day: string) => formatDate(fromIso(day), t.dates.fullDay, t.locale),
    /** A silence's bounds: the year is given when they are not both in the current year. */
    silenceBounds: (from: string, to: string) => {
      const year = String(new Date().getFullYear());
      const withYear = from.slice(0, 4) !== to.slice(0, 4) || to.slice(0, 4) !== year;
      const label = (day: string) => formatDate(fromIso(day), withYear ? t.dates.fullDay : t.dates.day, t.locale);
      return [label(from), label(to)] as const;
    },
    /** 281 210 → "281 k": the figure has to fit a card. */
    compact: (n: number) => (n >= 10_000 ? t.registers.thousands(number(Math.round(n / 1000))) : number(n)),
  };
};
/** Cards beyond the drawers' palette take the stamp colour. */
const PALETTE_BY_POSITION = [
  'var(--color-drawer-1)',
  'var(--color-drawer-2)',
  'var(--color-drawer-3)',
  'var(--color-drawer-4)',
];
/** A day of the date stamp, inked by its level (0 to 4); its size is set where it is used. */
const DAY =
  'block data-[level=0]:border data-[level=0]:border-kraft-line data-[level=1]:bg-accent/30 data-[level=2]:bg-accent/55 data-[level=3]:bg-accent/80 data-[level=4]:bg-stamp';
/** A day of the date stamp at its smallest and at its largest, and the gap between two (`gap-1`). */
const DAY_MIN_PX = 16;
const DAY_MAX_PX = 40;
const DAY_GAP_PX = 4;
/** The ledgers: figures on the right, the row's name on the left in grotesk. */
const LEDGER = [
  'w-full border-collapse text-15 tabular-nums',
  '[&_:is(th,td)]:px-2.5 [&_:is(th,td)]:text-right [&_:is(th,td)]:font-normal [&_:is(th,td)]:whitespace-nowrap [&_:is(th,td):first-child]:pl-0',
  '[&_thead_th]:text-12 [&_thead_th]:text-muted [&_thead_th:first-child]:text-left',
  '[&_th[scope=row]]:text-left [&_th[scope=row]]:font-grotesk [&_th[scope=row]]:font-bold [&_th[scope=row]]:whitespace-normal',
].join(' ');
/** A ledger's row height: roomy for the drawers, tighter for the dailies so their card sits level with its neighbours. */
const LEDGER_ROW = '[&_:is(th,td)]:h-10';
const LEDGER_ROW_TIGHT = '[&_:is(th,td)]:h-8';
/**
 * The bento's bands wrap their cards and stretch them to the tallest of their line, so no line
 * leaves the desk showing under a short card; each card says how wide it likes to be.
 */
const BAND = 'flex flex-wrap gap-7';
/** A list of notes long enough to scroll inside its card, so it never outgrows its neighbours. */
const LIST_SCROLL = 'mt-2.5 max-h-104 overflow-y-auto';
/** A list card with entries, and one with none: a one-line strip after the others, not an empty box. */
const LIST_CARD = 'flex flex-[1_1_300px] flex-col';
const EMPTY_LIST_CARD = 'order-last flex basis-full flex-wrap items-baseline gap-x-3 *:mt-0';
const listCard = (entries: number) => (entries === 0 ? EMPTY_LIST_CARD : LIST_CARD);
/** A bar of a ledger, drawn to scale by its inline width. */
const BAR = 'block h-2.5 bg-stamp';

function Card({
  title,
  caption,
  className,
  small,
  children,
}: {
  title: string;
  caption?: string;
  className?: string;
  small?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`card min-w-0 px-5 pt-4 pb-4.5 ${className ?? ''}`}>
      <h2 id={id} className={small ? 'eyebrow tracking-wide' : 'font-grotesk text-20 font-bold'}>
        {title}
      </h2>
      {caption && <p className="mt-1 text-13 text-muted">{caption}</p>}
      {children}
    </section>
  );
}

function Kpi({
  label,
  value,
  note,
  color,
  alert,
}: {
  label: string;
  value: string;
  note: string;
  color: string;
  alert?: boolean;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="card raised min-w-0 border-t-5 px-4 pt-3.5 pb-4"
      style={{ borderTopColor: color }}
    >
      <div id={id} className="text-12 text-muted uppercase">
        {label}
      </div>
      <div
        className={`mt-1.5 font-grotesk text-40 leading-tight font-bold wrap-anywhere tabular-nums ${alert ? 'text-stamp' : ''}`}
      >
        {value}
      </div>
      <div className="mt-1 font-hand text-20 leading-tight text-accent-text">{note}</div>
    </div>
  );
}

function Calendar({ calendar, t }: { calendar: ActivityCalendar; t: Messages }) {
  const { dayLabel } = formats(t);
  const months = monthLabelDays(calendar.weeks).map((day) => (day ? formatDate(fromIso(day), 'MMM', t.locale) : ''));
  const columns = weekColumns(calendar.weeks.length);
  return (
    <div className="mt-3.5 overflow-x-auto pb-1">
      <div style={{ maxWidth: columns.maxWidth }}>
        <div
          role="img"
          aria-label={t.registers.calendarLabel(calendar.activeDays, calendar.coveredDays)}
          className="grid gap-1"
          style={{ gridTemplateColumns: columns.template }}
        >
          {calendar.weeks.map((week, i) => (
            <div key={i} className="grid grid-rows-7 gap-1">
              {week.map((day, j) =>
                day ? (
                  <span
                    key={j}
                    className={`${DAY} aspect-square`}
                    data-level={day.level}
                    title={t.registers.calendarDay(dayLabel(day.date), day.count)}
                  />
                ) : (
                  <span key={j} className="block aspect-square" />
                ),
              )}
            </div>
          ))}
        </div>
        <div
          className="mt-1.5 grid gap-1 text-12 *:whitespace-nowrap *:last:justify-self-end"
          style={{ gridTemplateColumns: columns.template }}
          aria-hidden="true"
        >
          {months.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
        </div>
      </div>
    </div>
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

function NoteList({ list, t }: { list: { total: number; notes: NoteRef[] }; t: Messages }) {
  if (list.total === 0) return <p className="mt-2.5 text-muted">{t.registers.none}</p>;
  return (
    <>
      <div className={LIST_SCROLL}>
        <ul className="dotted-rows *:py-1.25 *:text-14 *:wrap-anywhere">
          {list.notes.map((n) => (
            <li key={n.path}>
              <Link href={noteHref(n.path)}>{n.title}</Link>
            </li>
          ))}
        </ul>
      </div>
      {list.total > list.notes.length && (
        <p className="mt-auto pt-1 text-13 text-muted">{t.registers.more(list.total - list.notes.length)}</p>
      )}
    </>
  );
}

export async function RegistersPage() {
  const t = await getMessages();
  const { number, monthLabel, dayLabel, silenceBounds, compact } = formats(t);
  await connection();
  const { db, settings, drawers, attachments, excludedNotes } = getIndex();
  const data = getRegistersData(db, settings, {
    drawers,
    attachments,
    excludedNotes,
    activity: await readVaultActivity(db, settings),
    today: new Date(),
  });
  const ids = drawers.map((d) => d.id);
  const keyOf = new Map(drawers.map((d) => [d.id, d.key]));
  const { totals, calendar, records } = data;
  const mostWords = Math.max(1, ...data.drawers.map((d) => d.words));
  const mostCited = Math.max(1, ...data.hubs.map((h) => h.count));
  const average = totals.notes === 0 ? 0 : totals.words / totals.notes;
  const wordiest = [...data.drawers]
    .filter((d) => d.notes > 0)
    .sort((a, b) => b.words / b.notes - a.words / a.notes)[0];
  const wordiestRatio = wordiest && average > 0 ? wordiest.words / wordiest.notes / average : 0;
  const dailies = data.dailies ? [...data.dailies].reverse() : null;
  const mostDailies = Math.max(1, ...(dailies ?? []).map((d) => d.notes));

  return (
    <main className="mx-auto flex max-w-page flex-col gap-7 px-gutter pt-6 pb-16 max-md:px-4 max-md:pt-5 max-md:pb-12">
      <header className="flex flex-col gap-1.5">
        <h1 className="font-grotesk text-44 leading-none font-bold tracking-tighter">{t.registers.title}</h1>
        <p className="font-serif text-16 text-muted italic">{t.registers.subtitle}</p>
      </header>

      <section
        aria-label={t.registers.figures}
        className="grid grid-cols-6 gap-4 max-2xl:grid-cols-3 max-sm:grid-cols-2"
      >
        <Kpi
          label={t.registers.kpi.notes}
          value={number(totals.notes)}
          note={data.captured === null ? t.registers.kpiNote.filed : t.registers.kpiNote.captured(data.captured)}
          color={PALETTE_BY_POSITION[0]}
        />
        <Kpi
          label={t.registers.kpi.words}
          value={compact(totals.words)}
          note={t.registers.kpiNote.novels(totals.words)}
          color={PALETTE_BY_POSITION[1]}
        />
        <Kpi
          label={t.registers.kpi.links}
          value={number(totals.links)}
          note={t.registers.kpiNote.perNote(totals.notes === 0 ? 0 : totals.links / totals.notes)}
          color={PALETTE_BY_POSITION[2]}
        />
        <Kpi
          label={t.registers.kpi.activeDays}
          value={number(calendar.activeDays)}
          note={t.registers.kpiNote.outOf(calendar.coveredDays)}
          color={PALETTE_BY_POSITION[3]}
        />
        <Kpi
          label={t.registers.kpi.orphans}
          value={number(data.orphans.total)}
          note={t.registers.kpiNote.orphans}
          color="var(--color-stamp)"
          alert
        />
        <Kpi
          label={t.registers.kpi.unreferenced}
          value={number(data.unreferenced.total)}
          note={t.registers.kpiNote.unreferenced}
          color="var(--color-stamp)"
          alert
        />
      </section>

      <Card
        title={calendar.firstDay ? t.registers.calendar(dayLabel(calendar.firstDay)) : t.registers.calendarTitle}
        className="kraft shadow-kraft [&_h2]:text-15 [&_h2]:tracking-widest"
      >
        {calendar.weeks.length === 0 ? (
          <p className="mt-2.5 text-muted">{t.registers.noActivity}</p>
        ) : (
          <>
            <p className="mt-1 text-13">{t.registers.calendarSummary(calendar.activeDays, calendar.coveredDays)}</p>
            <Calendar calendar={calendar} t={t} />
            <div className="mt-2.5 flex items-center gap-1.5 text-12" aria-hidden="true">
              {t.registers.legendLess}
              {[0, 1, 2, 3, 4].map((level) => (
                <span key={level} className={`${DAY} size-3.5`} data-level={level} />
              ))}
              {t.registers.legendMore}
            </div>
            {calendar.longestSilence && (
              <p className="mt-2 origin-left -rotate-1 font-hand text-24 leading-tight text-stamp">
                {t.registers.silence(
                  calendar.longestSilence.days,
                  ...silenceBounds(calendar.longestSilence.from, calendar.longestSilence.to),
                )}
              </p>
            )}
          </>
        )}
      </Card>

      <div className={BAND}>
        <Card
          title={t.registers.inventory}
          className="ruled flex flex-[7_1_520px] flex-col bg-size-[100%_40px] bg-position-[0_52px]"
        >
          <div className="mt-2 overflow-x-auto">
            <table className={`${LEDGER} ${LEDGER_ROW}`}>
              <thead>
                <tr>
                  <th scope="col">{t.registers.drawer}</th>
                  <th scope="col">{t.registers.notes}</th>
                  <th scope="col">{t.registers.words}</th>
                  <th scope="col">{t.registers.wordsPerNote}</th>
                </tr>
              </thead>
              <tbody>
                {data.drawers.map((d) => (
                  <tr key={d.folder}>
                    <th scope="row">
                      <span
                        className="mr-2 inline-block size-3 align-baseline"
                        style={{ background: d.color }}
                        aria-hidden="true"
                      />
                      <Link href={folderHref(d.folder)}>{`${d.key} · ${d.label}`}</Link>
                    </th>
                    <td>{number(d.notes)}</td>
                    <td>
                      <span className="flex min-w-37.5 items-center justify-end gap-2">
                        <span
                          className={`${BAR} max-w-27.5 flex-none`}
                          style={{ width: `${Math.round((d.words / mostWords) * 100)}%`, background: d.color }}
                          aria-hidden="true"
                        />
                        <span>{compact(d.words)}</span>
                      </span>
                    </td>
                    <td>{d.notes === 0 ? t.registers.noValue : number(Math.round(d.words / d.notes))}</td>
                  </tr>
                ))}
                {data.outsideDrawers && (
                  <tr>
                    <th scope="row">{t.registers.outsideDrawers}</th>
                    <td>{number(data.outsideDrawers.notes)}</td>
                    <td>{compact(data.outsideDrawers.words)}</td>
                    <td>
                      {data.outsideDrawers.notes === 0
                        ? t.registers.noValue
                        : number(Math.round(data.outsideDrawers.words / data.outsideDrawers.notes))}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {wordiest && wordiestRatio >= 1.5 && (
            <p className="mt-auto pt-2.5 font-hand text-22 leading-tight text-accent-text">
              {t.registers.longest(wordiest.label, number(wordiestRatio, { maximumFractionDigits: 1 }))}
            </p>
          )}
        </Card>

        <Card title={t.registers.hubs} caption={t.registers.hubsCaption} className="flex flex-[5_1_360px] flex-col">
          {data.hubs.length === 0 ? (
            <p className="mt-2.5 text-muted">{t.registers.noHubs}</p>
          ) : (
            <ol className="mt-3 flex flex-1 flex-col justify-between">
              {data.hubs.map((h) => {
                const color = drawerColor(ids, h.drawer);
                return (
                  <li
                    key={h.path}
                    className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_30px] items-center gap-2.5 py-1.25 text-14"
                  >
                    <span className="min-w-0 wrap-anywhere">
                      <b style={{ color }}>{h.drawer ? keyOf.get(h.drawer) : ''}</b>{' '}
                      <Link href={noteHref(h.path)}>{h.title}</Link>
                    </span>
                    <span className="block h-4" aria-hidden="true">
                      <span
                        className="block h-full bg-ticks"
                        style={{ width: `${Math.round((h.count / mostCited) * 100)}%`, color }}
                      />
                    </span>
                    <span className="text-right text-13 text-muted tabular-nums">{h.count}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>

      <div className={BAND}>
        <Card title={t.registers.linksState} small className="flex flex-[1_1_260px] flex-col">
          <dl className="dotted-rows mt-2.5 flex flex-1 flex-col text-15 *:flex *:flex-1 *:items-center *:justify-between *:gap-3 *:py-1.75 [&_dd]:text-right [&_dd]:font-bold [&_dt]:min-w-0">
            <div>
              <dt>{t.registers.linksPerNote}</dt>
              <dd>{number(totals.notes === 0 ? 0 : totals.links / totals.notes, { maximumFractionDigits: 1 })}</dd>
            </div>
            <div>
              <dt>{t.registers.orphansShare}</dt>
              <dd className="text-stamp">{t.registers.share(data.orphans.total, totals.notes)}</dd>
            </div>
            <div>
              <dt>{t.registers.unreferencedShare}</dt>
              <dd className="text-stamp">{t.registers.share(data.unreferenced.total, totals.notes)}</dd>
            </div>
            <div>
              <dt>{t.registers.toWrite}</dt>
              <dd>{number(data.unresolved.length)}</dd>
            </div>
          </dl>
        </Card>

        <Card title={t.registers.records} small className="flex flex-[1_1_260px] flex-col">
          <dl className="dotted-rows mt-2.5 flex flex-1 flex-col text-15 *:flex *:flex-1 *:flex-col *:justify-center *:py-1.75 [&_dd]:mt-0.5 [&_dd]:font-bold [&_dt]:text-13 [&_dt]:text-muted">
            {records.busiestMonth && (
              <div>
                <dt>{t.registers.busiestMonth}</dt>
                <dd>
                  {monthLabel(records.busiestMonth.month)} · {t.registers.passages(records.busiestMonth.files)}
                </dd>
              </div>
            )}
            {records.quietestMonth && (
              <div>
                <dt>{t.registers.quietestMonth}</dt>
                <dd>
                  {monthLabel(records.quietestMonth.month)} · {t.registers.passages(records.quietestMonth.files)}
                </dd>
              </div>
            )}
            {records.busiestDay && (
              <div>
                <dt>{t.registers.busiestDay}</dt>
                <dd>
                  {dayLabel(records.busiestDay.date)} · {t.registers.passages(records.busiestDay.count)}
                </dd>
              </div>
            )}
          </dl>
          {!records.busiestMonth && <p className="mt-2.5 text-muted">{t.registers.noRecords}</p>}
        </Card>

        {dailies && (
          <Card title={t.registers.dailies} small className="flex-[1_1_340px]">
            {dailies.length === 0 ? (
              <p className="mt-2.5 text-muted">{t.registers.noDailies}</p>
            ) : (
              <table className={`${LEDGER} ${LEDGER_ROW_TIGHT}`}>
                <thead>
                  <tr>
                    <th scope="col">{t.registers.month}</th>
                    <th scope="col">{t.registers.dailiesCount}</th>
                    <td aria-hidden="true" />
                  </tr>
                </thead>
                <tbody>
                  {dailies.slice(0, 6).map((d) => (
                    <tr key={d.month}>
                      <th scope="row">{monthLabel(d.month)}</th>
                      <td>{number(d.notes)}</td>
                      <td className="w-2/5">
                        <span
                          className={BAR}
                          style={{ width: `${Math.round((d.notes / mostDailies) * 100)}%` }}
                          aria-hidden="true"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        )}
      </div>

      <div className={BAND}>
        <Card
          small
          title={t.registers.orphans(data.orphans.total)}
          caption={t.registers.orphansCaption}
          className={listCard(data.orphans.total)}
        >
          <NoteList list={data.orphans} t={t} />
        </Card>
        <Card
          small
          title={t.registers.unreferenced(data.unreferenced.total)}
          caption={t.registers.unreferencedCaption}
          className={listCard(data.unreferenced.total)}
        >
          <NoteList list={data.unreferenced} t={t} />
        </Card>
        <Card
          small
          title={t.registers.unresolved}
          caption={t.registers.unresolvedCaption}
          className={listCard(data.unresolved.length)}
        >
          {data.unresolved.length === 0 ? (
            <p className="mt-2.5 text-muted">{t.registers.noUnresolved}</p>
          ) : (
            <div className={LIST_SCROLL}>
              <ul className="dotted-rows *:flex *:flex-wrap *:justify-between *:gap-x-3 *:gap-y-0.5 *:py-1.25 *:text-14 *:wrap-anywhere">
                {data.unresolved.map((u) => (
                  <li key={u.target}>
                    <span className="min-w-0 text-accent-text italic">{u.target}</span>
                    <span className="text-right text-13 text-muted tabular-nums">{t.registers.asked(u.count)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
