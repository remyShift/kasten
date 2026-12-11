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
import type { ActivityCalendar } from './activity-calendar';
import { getRegistersData } from './registers-data';
import styles from './registers.module.css';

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
const PALETTE_BY_POSITION = ['var(--accent)', '#2f5fa8', '#3c8c5a', '#7650b8'];

function Card({ title, caption, className, small, children }: { title: string; caption?: string; className?: string; small?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`${styles.card} ${className ?? ''}`}>
      <h2 id={id} className={small ? styles.label : `grotesk ${styles.cardTitle}`}>
        {title}
      </h2>
      {caption && <p className={styles.caption}>{caption}</p>}
      {children}
    </section>
  );
}

function Kpi({ label, value, note, color, alert }: { label: string; value: string; note: string; color: string; alert?: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={styles.kpi} style={{ borderTopColor: color }}>
      <div id={id} className={styles.kpiLabel}>
        {label}
      </div>
      <div className={`grotesk ${styles.kpiValue} ${alert ? styles.alert : ''}`}>{value}</div>
      <div className={`hand ${styles.kpiNote}`}>{note}</div>
    </div>
  );
}

function Calendar({ calendar, t }: { calendar: ActivityCalendar; t: Messages }) {
  const { dayLabel } = formats(t);
  const months = calendar.weeks.map((week, i) => {
    const first = week.find((d) => d !== null);
    const opensMonth = week.some((d) => d?.date.endsWith('-01'));
    if (!first || (i > 0 && !opensMonth)) return '';
    const day = week.find((d) => d?.date.endsWith('-01')) ?? first;
    return formatDate(fromIso(day.date), 'MMM', t.locale);
  });
  return (
    <div className={styles.calendarScroll}>
      <div role="img" aria-label={t.registers.calendarLabel(calendar.activeDays, calendar.coveredDays)} className={styles.calendar}>
        {calendar.weeks.map((week, i) => (
          <div key={i} className={styles.week}>
            {week.map((day, j) =>
              day ? (
                <span key={j} className={styles.day} data-level={day.level} title={t.registers.calendarDay(dayLabel(day.date), day.count)} />
              ) : (
                <span key={j} className={styles.blank} />
              ),
            )}
          </div>
        ))}
      </div>
      <div className={styles.calendarMonths} aria-hidden="true">
        {months.map((m, i) => (
          <span key={i}>{m}</span>
        ))}
      </div>
    </div>
  );
}

function NoteList({ list, t }: { list: { total: number; notes: NoteRef[] }; t: Messages }) {
  if (list.total === 0) return <p className={styles.empty}>{t.registers.none}</p>;
  return (
    <>
      <ul className={styles.notes}>
        {list.notes.map((n) => (
          <li key={n.path}>
            <Link href={noteHref(n.path)}>{n.title}</Link>
          </li>
        ))}
      </ul>
      {list.total > list.notes.length && <p className={styles.caption}>{t.registers.more(list.total - list.notes.length)}</p>}
    </>
  );
}

export async function RegistersPage() {
  const t = await getMessages();
  const { number, monthLabel, dayLabel, silenceBounds, compact } = formats(t);
  await connection();
  const { db, settings, drawers, attachments, excludedNotes } = getIndex();
  const data = getRegistersData(db, settings, { drawers, attachments, excludedNotes, activity: await readVaultActivity(db, settings), today: new Date() });
  const ids = drawers.map((d) => d.id);
  const keyOf = new Map(drawers.map((d) => [d.id, d.key]));
  const { totals, calendar, records } = data;
  const mostWords = Math.max(1, ...data.drawers.map((d) => d.words));
  const mostCited = Math.max(1, ...data.hubs.map((h) => h.count));
  const average = totals.notes === 0 ? 0 : totals.words / totals.notes;
  const wordiest = [...data.drawers].filter((d) => d.notes > 0).sort((a, b) => b.words / b.notes - a.words / a.notes)[0];
  const wordiestRatio = wordiest && average > 0 ? wordiest.words / wordiest.notes / average : 0;
  const dailies = data.dailies ? [...data.dailies].reverse() : null;
  const mostDailies = Math.max(1, ...(dailies ?? []).map((d) => d.notes));

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1 className={`grotesk ${styles.pageTitle}`}>{t.registers.title}</h1>
        <p className={`serif ${styles.subtitle}`}>{t.registers.subtitle}</p>
      </header>

      <section aria-label={t.registers.figures} className={styles.kpis}>
        <Kpi label={t.registers.kpi.notes} value={number(totals.notes)} note={data.captured === null ? t.registers.kpiNote.filed : t.registers.kpiNote.captured(data.captured)} color={PALETTE_BY_POSITION[0]} />
        <Kpi label={t.registers.kpi.words} value={compact(totals.words)} note={t.registers.kpiNote.novels(totals.words)} color={PALETTE_BY_POSITION[1]} />
        <Kpi label={t.registers.kpi.links} value={number(totals.links)} note={t.registers.kpiNote.perNote(totals.notes === 0 ? 0 : totals.links / totals.notes)} color={PALETTE_BY_POSITION[2]} />
        <Kpi label={t.registers.kpi.activeDays} value={number(calendar.activeDays)} note={t.registers.kpiNote.outOf(calendar.coveredDays)} color={PALETTE_BY_POSITION[3]} />
        <Kpi label={t.registers.kpi.orphans} value={number(data.orphans.total)} note={t.registers.kpiNote.orphans} color="var(--stamp)" alert />
        <Kpi label={t.registers.kpi.unreferenced} value={number(data.unreferenced.total)} note={t.registers.kpiNote.unreferenced} color="var(--stamp)" alert />
      </section>

      <Card title={calendar.firstDay ? t.registers.calendar(dayLabel(calendar.firstDay)) : t.registers.calendarTitle} className={styles.kraft}>
        {calendar.weeks.length === 0 ? (
          <p className={styles.empty}>{t.registers.noActivity}</p>
        ) : (
          <>
            <p className={styles.kraftSummary}>{t.registers.calendarSummary(calendar.activeDays, calendar.coveredDays)}</p>
            <Calendar calendar={calendar} t={t} />
            <div className={styles.legend} aria-hidden="true">
              {t.registers.legendLess}
              {[0, 1, 2, 3, 4].map((level) => (
                <span key={level} className={styles.day} data-level={level} />
              ))}
              {t.registers.legendMore}
            </div>
            {calendar.longestSilence && (
              <p className={`hand ${styles.silence}`}>
                {t.registers.silence(calendar.longestSilence.days, ...silenceBounds(calendar.longestSilence.from, calendar.longestSilence.to))}
              </p>
            )}
          </>
        )}
      </Card>

      <div className={styles.twoColumns}>
        <Card title={t.registers.inventory} className={styles.ruled}>
          <div className={styles.tableScroll}>
            <table className={styles.ledger}>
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
                      <span className={styles.swatch} style={{ background: d.color }} aria-hidden="true" />
                      <Link href={folderHref(d.folder)}>{`${d.key} · ${d.label}`}</Link>
                    </th>
                    <td>{number(d.notes)}</td>
                    <td>
                      <span className={styles.wordsCell}>
                        <span className={styles.bar} style={{ width: `${Math.round((d.words / mostWords) * 100)}%`, background: d.color }} aria-hidden="true" />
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
                    <td>{data.outsideDrawers.notes === 0 ? t.registers.noValue : number(Math.round(data.outsideDrawers.words / data.outsideDrawers.notes))}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {wordiest && wordiestRatio >= 1.5 && (
            <p className={`hand ${styles.note}`}>{t.registers.longest(wordiest.label, number(wordiestRatio, { maximumFractionDigits: 1 }))}</p>
          )}
        </Card>

        <Card title={t.registers.hubs} caption={t.registers.hubsCaption}>
          {data.hubs.length === 0 ? (
            <p className={styles.empty}>{t.registers.noHubs}</p>
          ) : (
            <ol className={styles.hubs}>
              {data.hubs.map((h) => {
                const color = drawerColor(ids, h.drawer);
                return (
                  <li key={h.path}>
                    <span className={styles.hubName}>
                      <b style={{ color }}>{h.drawer ? keyOf.get(h.drawer) : ''}</b> <Link href={noteHref(h.path)}>{h.title}</Link>
                    </span>
                    <span className={styles.ticks} aria-hidden="true">
                      <span style={{ width: `${Math.round((h.count / mostCited) * 100)}%`, color }} />
                    </span>
                    <span className={styles.figure}>{h.count}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>

      <div className={styles.threeColumns}>
        <Card title={t.registers.linksState} small>
          <dl className={styles.facts}>
            <div>
              <dt>{t.registers.linksPerNote}</dt>
              <dd>{number(totals.notes === 0 ? 0 : totals.links / totals.notes, { maximumFractionDigits: 1 })}</dd>
            </div>
            <div>
              <dt>{t.registers.orphansShare}</dt>
              <dd className={styles.alert}>{t.registers.share(data.orphans.total, totals.notes)}</dd>
            </div>
            <div>
              <dt>{t.registers.unreferencedShare}</dt>
              <dd className={styles.alert}>{t.registers.share(data.unreferenced.total, totals.notes)}</dd>
            </div>
            <div>
              <dt>{t.registers.toWrite}</dt>
              <dd>{number(data.unresolved.length)}</dd>
            </div>
          </dl>
        </Card>

        <Card title={t.registers.records} small>
          <dl className={styles.records}>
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
          {!records.busiestMonth && <p className={styles.empty}>{t.registers.noRecords}</p>}
        </Card>

        {dailies && (
          <Card title={t.registers.dailies} small>
            {dailies.length === 0 ? (
              <p className={styles.empty}>{t.registers.noDailies}</p>
            ) : (
              <table className={styles.ledger}>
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
                      <td className={styles.barCell}>
                        <span className={styles.bar} style={{ width: `${Math.round((d.notes / mostDailies) * 100)}%` }} aria-hidden="true" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        )}
      </div>

      <div className={styles.threeColumns}>
        <Card small title={t.registers.orphans(data.orphans.total)} caption={t.registers.orphansCaption}>
          <NoteList list={data.orphans} t={t} />
        </Card>
        <Card small title={t.registers.unreferenced(data.unreferenced.total)} caption={t.registers.unreferencedCaption}>
          <NoteList list={data.unreferenced} t={t} />
        </Card>
        <Card small title={t.registers.unresolved} caption={t.registers.unresolvedCaption}>
          {data.unresolved.length === 0 ? (
            <p className={styles.empty}>{t.registers.noUnresolved}</p>
          ) : (
            <ul className={styles.asked}>
              {data.unresolved.map((u) => (
                <li key={u.target}>
                  <span className={styles.missing}>{u.target}</span>
                  <span className={styles.figure}>{t.registers.asked(u.count)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
