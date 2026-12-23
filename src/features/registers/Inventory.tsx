import { Card } from './Card';
import { BAR, barWidth, LEDGER, mostOf } from './ledger';
import { perNote, type RegisterParts } from './register-parts';

/** How many times the average length a drawer's notes are, from where it is worth a word. */
const WORDY = 1.5;

type Drawer = RegisterParts['registers']['drawers'][number];

export function Inventory(parts: RegisterParts) {
  const { registers, copy } = parts;
  const mostWords = mostOf(registers.drawers.map((drawer) => drawer.words));
  return (
    <Card
      title={copy.inventory}
      className="ruled flex flex-[7_1_520px] flex-col bg-size-[100%_40px] bg-position-[0_52px]"
    >
      <div className="mt-2 overflow-x-auto">
        <table className={`${LEDGER} [&_:is(th,td)]:h-10`}>
          <thead>
            <tr>
              <th scope="col">{copy.drawer}</th>
              <th scope="col">{copy.notes}</th>
              <th scope="col">{copy.words}</th>
              <th scope="col">{copy.wordsPerNote}</th>
            </tr>
          </thead>
          <tbody>
            {registers.drawers.map((drawer) => (
              <DrawerRow key={drawer.folder} drawer={drawer} mostWords={mostWords} {...parts} />
            ))}
            <OutsideDrawers {...parts} />
          </tbody>
        </table>
      </div>
      <Wordiest {...parts} />
    </Card>
  );
}

function DrawerRow({ drawer, mostWords, ...parts }: RegisterParts & { drawer: Drawer; mostWords: number }) {
  const { links, formats } = parts;
  return (
    <tr>
      <th scope="row">
        <span
          className="mr-2 inline-block size-3 align-baseline"
          style={{ background: drawer.color }}
          aria-hidden="true"
        />
        <links.Link href={links.folderHref(drawer.folder)}>{`${drawer.key} · ${drawer.label}`}</links.Link>
      </th>
      <td>{formats.number(drawer.notes)}</td>
      <td>
        <span className="flex min-w-37.5 items-center justify-end gap-2">
          <span
            className={`${BAR} max-w-27.5 flex-none`}
            style={{ width: barWidth(drawer.words, mostWords), background: drawer.color }}
            aria-hidden="true"
          />
          <span>{formats.compact(drawer.words)}</span>
        </span>
      </td>
      <WordsPerNote of={drawer} {...parts} />
    </tr>
  );
}

function OutsideDrawers(parts: RegisterParts) {
  const { outsideDrawers } = parts.registers;
  if (!outsideDrawers) return null;
  return (
    <tr>
      <th scope="row">{parts.copy.outsideDrawers}</th>
      <td>{parts.formats.number(outsideDrawers.notes)}</td>
      <td>{parts.formats.compact(outsideDrawers.words)}</td>
      <WordsPerNote of={outsideDrawers} {...parts} />
    </tr>
  );
}

function WordsPerNote({ of, copy, formats }: RegisterParts & { of: { notes: number; words: number } }) {
  return <td>{of.notes === 0 ? copy.noValue : formats.number(Math.round(of.words / of.notes))}</td>;
}

function Wordiest({ registers: { drawers, totals }, copy, formats }: RegisterParts) {
  const average = perNote(totals.words, totals.notes);
  const [wordiest] = drawers
    .filter((drawer) => drawer.notes > 0)
    .toSorted((one, other) => other.words / other.notes - one.words / one.notes);
  const ratio = wordiest && average > 0 ? wordiest.words / wordiest.notes / average : 0;
  if (!wordiest || ratio < WORDY) return null;
  return (
    <p className="mt-auto pt-2.5 font-hand text-22 leading-tight text-accent-text">
      {copy.longest(wordiest.label, formats.number(ratio, { maximumFractionDigits: 1 }))}
    </p>
  );
}
