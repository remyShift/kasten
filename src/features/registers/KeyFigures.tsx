import { useId } from 'react';
import { perNote, type RegisterParts } from './register-parts';

const STAMP = 'var(--color-stamp)';

export function KeyFigures({ registers, copy, days, formats: { number, compact } }: RegisterParts) {
  const { totals, calendar, captured, orphans, unreferenced } = registers;
  const { kpi, kpiNote } = copy;
  return (
    <section aria-label={copy.figures} className="grid grid-cols-6 gap-4 max-2xl:grid-cols-3 max-sm:grid-cols-2">
      <Figure
        label={kpi.notes}
        value={number(totals.notes)}
        note={captured === null ? kpiNote.filed : kpiNote.captured(captured)}
        color="var(--color-drawer-1)"
      />
      <Figure
        label={kpi.words}
        value={compact(totals.words)}
        note={kpiNote.novels(totals.words)}
        color="var(--color-drawer-2)"
      />
      <Figure
        label={kpi.links}
        value={number(totals.links)}
        note={kpiNote.perNote(perNote(totals.links, totals.notes))}
        color="var(--color-drawer-3)"
      />
      <Figure
        label={days.active}
        value={number(calendar.activeDays)}
        note={kpiNote.outOf(calendar.coveredDays)}
        color="var(--color-drawer-4)"
      />
      <AlertFigure label={kpi.orphans} value={number(orphans.total)} note={kpiNote.orphans} />
      <AlertFigure label={kpi.unreferenced} value={number(unreferenced.total)} note={kpiNote.unreferenced} />
    </section>
  );
}

interface FigureProps {
  label: string;
  value: string;
  note: string;
  color: string;
  alert?: boolean;
}

const AlertFigure = (props: Omit<FigureProps, 'color' | 'alert'>) => <Figure {...props} color={STAMP} alert />;

function Figure({ label, value, note, color, alert }: FigureProps) {
  const id = useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      className="card min-w-0 border-t-5 px-4 pt-3.5 pb-4"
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
