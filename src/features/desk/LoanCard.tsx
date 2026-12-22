import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { loanStamps, type LoanStamp } from './loan-card';

interface Props {
  months: { month: string; files: number }[];
  today: Date;
  messages: SharedMessages;
}

const TILTS = ['-4deg', '3deg', '-2deg', '5deg', '-3deg', '2deg', '-5deg', '4deg', '-1deg', '3deg', '-3deg', '1deg'];

/** No padding right of a stamp: twelve counts of three figures would push this month out of the card beside the orphans. */
const TABLE =
  'h-full w-full border-separate border-spacing-0 text-14 [&_td]:h-13.5 [&_td]:py-2 [&_td]:pl-2.5 [&_th]:border-b [&_th]:border-kraft-line [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-left [&_th]:font-normal';
/**
 * Narrower, the same table folds into two lines of six months, then three of four: a grid where each
 * line of months is followed by the line of its stamps. The table spells out its roles: some browsers
 * stop announcing a table that is not displayed as one.
 */
const FOLDED_TABLE = 'max-lg:grid max-lg:grid-cols-6 max-sm:grid-cols-4';
/** The grid places the cells itself, as if they stood right inside the table. */
const FOLDED_AWAY = 'max-lg:contents';
const MONTHS_PER_LINE = { narrow: 6, narrowest: 4 };
/**
 * The grid row of each line. Not `max-lg:nth-[n+7]:...`: stacked on another variant, a breakpoint is
 * compiled after the narrower ones, an order the Obsidian plugin's tests refuse.
 */
const MONTH_ROWS = {
  narrow: ['max-lg:row-start-1', 'max-lg:row-start-3'],
  narrowest: ['max-sm:row-start-1', 'max-sm:row-start-3', 'max-sm:row-start-5'],
};
const STAMP_ROWS = {
  narrow: ['max-lg:row-start-2', 'max-lg:row-start-4'],
  narrowest: ['max-sm:row-start-2', 'max-sm:row-start-4', 'max-sm:row-start-6'],
};

/** Stretched beside a taller card, the stamps' row takes the extra height. */
export function LoanCard({ months, today, messages }: Props) {
  return (
    <section className="kraft flex flex-col px-5.5 pt-4.5 pb-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-13">
        <span className="font-grotesk text-15 font-bold tracking-widest">{messages.desk.loanCard}</span>
        <span>{messages.desk.loanCaption}</span>
      </div>
      <div className="mt-2.5 flex-1 overflow-x-auto">
        <StampsTable stamps={loanStamps(months, messages.locale, 12, today)} messages={messages} />
      </div>
    </section>
  );
}

function StampsTable({ stamps, messages }: { stamps: LoanStamp[]; messages: SharedMessages }) {
  return (
    <table role="table" className={`${TABLE} ${FOLDED_TABLE}`}>
      <thead className={FOLDED_AWAY}>
        <tr role="row" className={FOLDED_AWAY}>
          {stamps.map((s, i) => (
            <th key={i} role="columnheader" scope="col" className={foldedRow(MONTH_ROWS, i)}>
              {s.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className={FOLDED_AWAY}>
        <tr role="row" className={FOLDED_AWAY}>
          {stamps.map((stamp, index) => (
            <td key={index} role="cell" className={`max-lg:flex max-lg:items-center ${foldedRow(STAMP_ROWS, index)}`}>
              <Stamp
                stamp={stamp}
                tilt={TILTS[index % TILTS.length] ?? '0deg'}
                locale={messages.locale}
                title={messages.desk.loanStampTitle}
              />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

function foldedRow(rows: typeof MONTH_ROWS, index: number): string {
  const narrow = rows.narrow[Math.floor(index / MONTHS_PER_LINE.narrow)];
  const narrowest = rows.narrowest[Math.floor(index / MONTHS_PER_LINE.narrowest)];
  return `${narrow} ${narrowest}`;
}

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
