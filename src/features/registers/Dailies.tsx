import { Card } from './Card';
import { BAR, barWidth, LEDGER, mostOf } from './ledger';
import type { RegisterParts } from './register-parts';

const MONTHS_SHOWN = 6;

/** The daily notes kept each month, the last one first; nothing in a vault that has none set up. */
export function Dailies(parts: RegisterParts) {
  const { copy } = parts;
  const { dailies } = parts.registers;
  if (!dailies) return null;
  return (
    <Card title={copy.dailies} small className="flex-[1_1_340px]">
      {dailies.length === 0 ? (
        <p className="mt-2.5 text-muted">{copy.noDailies}</p>
      ) : (
        <Months months={dailies} {...parts} />
      )}
    </Card>
  );
}

function Months({ months, copy, formats }: RegisterParts & { months: { month: string; notes: number }[] }) {
  const most = mostOf(months.map(({ notes }) => notes));
  const lastOnes = months.toReversed().slice(0, MONTHS_SHOWN);
  return (
    // Tighter than the inventory's, so its card sits level with its neighbours.
    <table className={`${LEDGER} [&_:is(th,td)]:h-8`}>
      <thead>
        <tr>
          <th scope="col">{copy.month}</th>
          <th scope="col">{copy.dailiesCount}</th>
          <td aria-hidden="true" />
        </tr>
      </thead>
      <tbody>
        {lastOnes.map(({ month, notes }) => (
          <tr key={month}>
            <th scope="row">{formats.monthLabel(month)}</th>
            <td>{formats.number(notes)}</td>
            <td className="w-2/5">
              <span className={BAR} style={{ width: barWidth(notes, most) }} aria-hidden="true" />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
