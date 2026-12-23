import { Card } from './Card';
import { barWidth, mostOf } from './ledger';
import type { RegisterParts } from './register-parts';

export function MostCited({ registers: { hubs }, links: { Link, noteHref }, copy }: RegisterParts) {
  const mostCited = mostOf(hubs.map((hub) => hub.count));
  return (
    <Card title={copy.hubs} caption={copy.hubsCaption} className="flex flex-[5_1_360px] flex-col">
      {hubs.length === 0 ? (
        <p className="mt-2.5 text-muted">{copy.noHubs}</p>
      ) : (
        <ol className="mt-3 flex flex-1 flex-col justify-between">
          {hubs.map(({ path, title, count, key, color }) => (
            <li
              key={path}
              className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_30px] items-center gap-2.5 py-1.25 text-14"
            >
              <span className="min-w-0 wrap-anywhere">
                <b style={{ color }}>{key}</b> <Link href={noteHref(path)}>{title}</Link>
              </span>
              <span className="block h-4" aria-hidden="true">
                <span className="block h-full bg-ticks" style={{ width: barWidth(count, mostCited), color }} />
              </span>
              <span className="text-right text-13 text-muted tabular-nums">{count}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
