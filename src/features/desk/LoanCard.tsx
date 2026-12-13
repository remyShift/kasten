import { getMessages } from '@/shared/i18n/server';
import { loanStamps } from './loan-card';

const TILTS = ['-4deg', '3deg', '-2deg', '5deg', '-3deg', '2deg', '-5deg', '4deg', '-1deg', '3deg', '-3deg', '1deg'];

/** Stretched beside a taller card, the stamps' row takes the extra height. */
export async function LoanCard({ months, today }: { months: { month: string; files: number }[]; today: Date }) {
  const t = await getMessages();
  const stamps = loanStamps(months, t.locale, 12, today);
  return (
    <section className="kraft flex flex-col px-5.5 pt-4.5 pb-3.5 shadow-kraft">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-13">
        <span className="font-grotesk text-15 font-bold tracking-widest">{t.desk.loanCard}</span>
        <span>{t.desk.loanCaption}</span>
      </div>
      <div className="flex-1 overflow-x-auto">
        <table className="mt-2.5 h-full w-full min-w-160 border-separate border-spacing-0 text-14 [&_td]:h-13.5 [&_td]:px-2.5 [&_td]:py-2 [&_th]:border-b [&_th]:border-kraft-line [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-left [&_th]:font-normal">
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
              {stamps.map((s, i) => (
                <td key={i}>
                  <span
                    data-quiet={s.quiet || undefined}
                    className="stamp px-1.75 py-px data-quiet:border-dashed data-quiet:border-kraft-line data-quiet:font-normal data-quiet:text-muted"
                    style={{ transform: `rotate(${s.quiet ? '0deg' : TILTS[i % TILTS.length]})` }}
                  >
                    {s.files.toLocaleString(t.locale)}
                  </span>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
