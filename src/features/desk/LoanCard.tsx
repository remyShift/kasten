import { getMessages } from '@/shared/i18n/server';
import { loanStamps, type LoanStamp } from './loan-card';

const TILTS = ['-4deg', '3deg', '-2deg', '5deg', '-3deg', '2deg', '-5deg', '4deg', '-1deg', '3deg', '-3deg', '1deg'];

/** The notes created each month, one stamp a month. Stretched beside a taller card, the stamps' row takes the extra height. */
export async function LoanCard({ months, today }: { months: { month: string; files: number }[]; today: Date }) {
  const t = await getMessages();
  const stamps = loanStamps(months, t.locale, 12, today);
  return (
    <section className="kraft flex flex-col px-5.5 pt-4.5 pb-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-13">
        <span className="font-grotesk text-15 font-bold tracking-widest">{t.desk.loanCard}</span>
        <span>{t.desk.loanCaption}</span>
      </div>
      <div className="mt-2.5 flex-1 overflow-x-auto">
        <table className="h-full w-full min-w-160 border-separate border-spacing-0 text-14 [&_td]:h-13.5 [&_td]:px-2.5 [&_td]:py-2 [&_th]:border-b [&_th]:border-kraft-line [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-left [&_th]:font-normal">
          <thead>
            <tr>
              {stamps.map((s, i) => (
                <th key={i} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {stamps.map((stamp, index) => (
                <td key={index}>
                  <Stamp
                    stamp={stamp}
                    tilt={TILTS[index % TILTS.length]}
                    locale={t.locale}
                    title={t.desk.loanStampTitle}
                  />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** One month's stamp, tilted unless the month was quiet; pointed at, it says what it counts. */
function Stamp({
  stamp,
  tilt,
  locale,
  title,
}: {
  stamp: LoanStamp;
  tilt: string;
  locale: string;
  title: (count: number, month: string) => string;
}) {
  return (
    <span
      data-quiet={stamp.quiet || undefined}
      title={title(stamp.files, stamp.month)}
      className="stamp px-1.75 py-px data-quiet:border-dashed data-quiet:border-kraft-line data-quiet:font-normal data-quiet:text-muted"
      style={{ transform: `rotate(${stamp.quiet ? '0deg' : tilt})` }}
    >
      {stamp.files.toLocaleString(locale)}
    </span>
  );
}
