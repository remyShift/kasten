import { Card } from './Card';
import { perNote, type RegisterParts } from './register-parts';

export function LinksState({ registers, copy, formats: { number } }: RegisterParts) {
  const { totals, orphans, unreferenced, unresolved } = registers;
  return (
    <Card title={copy.linksState} small className="flex flex-[1_1_260px] flex-col">
      <dl className="dotted-rows mt-2.5 flex flex-1 flex-col text-15 *:flex *:flex-1 *:items-center *:justify-between *:gap-3 *:py-1.75 [&_dd]:text-right [&_dd]:font-bold [&_dt]:min-w-0">
        <div>
          <dt>{copy.linksPerNote}</dt>
          <dd>{number(perNote(totals.links, totals.notes), { maximumFractionDigits: 1 })}</dd>
        </div>
        <div>
          <dt>{copy.orphansShare}</dt>
          <dd className="text-stamp">{copy.share(orphans.total, totals.notes)}</dd>
        </div>
        <div>
          <dt>{copy.unreferencedShare}</dt>
          <dd className="text-stamp">{copy.share(unreferenced.total, totals.notes)}</dd>
        </div>
        <div>
          <dt>{copy.toWrite}</dt>
          <dd>{number(unresolved.length)}</dd>
        </div>
      </dl>
    </Card>
  );
}
