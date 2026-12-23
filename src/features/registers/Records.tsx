import { Card } from './Card';
import type { RegisterParts } from './register-parts';

export function Records({ registers: { records }, copy, days, formats: { monthLabel, dayLabel } }: RegisterParts) {
  const { busiestMonth, quietestMonth, busiestDay } = records;
  return (
    <Card title={copy.records} small className="flex flex-[1_1_260px] flex-col">
      <dl className="dotted-rows mt-2.5 flex flex-1 flex-col text-15 *:flex *:flex-1 *:flex-col *:justify-center *:py-1.75 [&_dd]:mt-0.5 [&_dd]:font-bold [&_dt]:text-13 [&_dt]:text-muted">
        {busiestMonth && (
          <Best
            title={copy.busiestMonth}
            when={monthLabel(busiestMonth.month)}
            count={days.count(busiestMonth.files)}
          />
        )}
        {quietestMonth && (
          <Best
            title={copy.quietestMonth}
            when={monthLabel(quietestMonth.month)}
            count={days.count(quietestMonth.files)}
          />
        )}
        {busiestDay && (
          <Best title={copy.busiestDay} when={dayLabel(busiestDay.date)} count={days.count(busiestDay.count)} />
        )}
      </dl>
      {!busiestMonth && <p className="mt-2.5 text-muted">{copy.noRecords}</p>}
    </Card>
  );
}

function Best({ title, when, count }: { title: string; when: string; count: string }) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>
        {when} · {count}
      </dd>
    </div>
  );
}
