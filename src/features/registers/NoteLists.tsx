import type { NoteRef } from '@/vault-index/graph-queries';
import { Card } from './Card';
import type { RegisterParts } from './register-parts';

/** A list of notes long enough to scroll inside its card, so it never outgrows its neighbours. */
const LIST_SCROLL = 'mt-2.5 max-h-104 overflow-y-auto';
/** A list card with entries, and one with none: a one-line strip after the others, not an empty box. */
const LIST_CARD = 'flex flex-[1_1_300px] flex-col';
const EMPTY_LIST_CARD = 'order-last flex basis-full flex-wrap items-baseline gap-x-3 *:mt-0';
const listCard = (entries: number) => (entries === 0 ? EMPTY_LIST_CARD : LIST_CARD);

export function Orphans(parts: RegisterParts) {
  const { copy } = parts;
  const { orphans } = parts.registers;
  return (
    <Card small title={copy.orphans(orphans.total)} caption={copy.orphansCaption} className={listCard(orphans.total)}>
      <NoteList list={orphans} {...parts} />
    </Card>
  );
}

export function Unreferenced(parts: RegisterParts) {
  const { copy } = parts;
  const { unreferenced } = parts.registers;
  return (
    <Card
      small
      title={copy.unreferenced(unreferenced.total)}
      caption={copy.unreferencedCaption}
      className={listCard(unreferenced.total)}
    >
      <NoteList list={unreferenced} {...parts} />
    </Card>
  );
}

interface NoteListProps extends RegisterParts {
  list: { total: number; notes: NoteRef[] };
}

function NoteList({ list, links: { Link, noteHref }, copy }: NoteListProps) {
  if (list.total === 0) return <p className="mt-2.5 text-muted">{copy.none}</p>;
  return (
    <>
      <div className={LIST_SCROLL}>
        <ul className="dotted-rows *:py-1.25 *:text-14 *:wrap-anywhere">
          {list.notes.map((note) => (
            <li key={note.path}>
              <Link href={noteHref(note.path)}>{note.title}</Link>
            </li>
          ))}
        </ul>
      </div>
      {list.total > list.notes.length && (
        <p className="mt-auto pt-1 text-13 text-muted">{copy.more(list.total - list.notes.length)}</p>
      )}
    </>
  );
}

/** The missing notes that others link to. */
export function Unresolved({ registers: { unresolved }, copy }: RegisterParts) {
  return (
    <Card small title={copy.unresolved} caption={copy.unresolvedCaption} className={listCard(unresolved.length)}>
      {unresolved.length === 0 ? (
        <p className="mt-2.5 text-muted">{copy.noUnresolved}</p>
      ) : (
        <div className={LIST_SCROLL}>
          <ul className="dotted-rows *:flex *:flex-wrap *:justify-between *:gap-x-3 *:gap-y-0.5 *:py-1.25 *:text-14 *:wrap-anywhere">
            {unresolved.map(({ target, count }) => (
              <li key={target}>
                <span className="min-w-0 text-accent-text italic">{target}</span>
                <span className="text-right text-13 text-muted tabular-nums">{copy.asked(count)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
