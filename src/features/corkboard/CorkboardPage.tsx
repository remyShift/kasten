import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import type { Messages } from '@/shared/i18n/fr';
import { corkboardHref, notePathFromSegments } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { Board } from './Board';
import { corkboardView, defaultCentre, type CorkboardView, type Scope } from './corkboard-data';

/** `/corkboard` without a note: the most cited one, or an empty board when no note links to another. */
export async function CorkboardHome() {
  const copy = await getMessages();
  await connection();
  const centre = defaultCentre(getIndex().db);
  if (centre) redirect(corkboardHref(centre));
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <p className="card my-4 px-5.5 py-5">{copy.corkboard.emptyVault}</p>
    </main>
  );
}

export async function CorkboardPage({ segments, scope }: { segments: string[]; scope: Scope }) {
  const copy = await getMessages();
  await connection();
  const view = corkboardView(getIndex(), notePathFromSegments(segments), scope);
  if (!view) notFound();
  const alone = view.nodes.length === 1;

  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <div className="grid grid-cols-[minmax(0,1fr)_280px] items-start gap-7 max-lg:grid-cols-1">
        <section className="cork relative">
          <Board
            // A new board opens fitted to the screen, wherever the last one was left.
            key={corkboardHref(view.centre.path, scope)}
            cards={view.nodes}
            links={view.links}
            board={view.board}
            centre={view.centre.path}
            label={copy.corkboard.board(view.centre.title)}
          />
          {alone && (
            <p className="kraft absolute bottom-6 left-1/2 max-w-[34em] -translate-x-1/2 px-3.5 py-2.5 text-center text-14">
              {copy.corkboard.alone}
            </p>
          )}
        </section>

        <aside className="flex flex-col gap-5.5">
          <CentreTicket view={view} copy={copy} />
          <ModeSwitch view={view} copy={copy} />
          <Reach view={view} copy={copy} />
          {view.hidden > 0 && <p className="mt-1.5 text-13 text-muted">{copy.corkboard.hidden(view.hidden)}</p>}
          {!alone && <p className="mt-1.5 text-13 text-muted">{copy.corkboard.hint}</p>}
          {view.legend.length > 0 && <Legend view={view} copy={copy} />}
        </aside>
      </div>
    </main>
  );
}

function CentreTicket({ view, copy }: { view: CorkboardView; copy: Messages }) {
  return (
    <section className="card border-t-6 border-t-accent px-4 pt-3.5 pb-4" style={{ borderTopColor: view.centre.color }}>
      <h2 className="eyebrow">{copy.corkboard.centre}</h2>
      <h1 className="mt-1.5 font-grotesk text-26 leading-snug font-bold wrap-anywhere">{view.centre.title}</h1>
      <p className="mt-1.5 text-13 text-muted">{copy.corkboard.citations(view.centre.backlinks)}</p>
      <Link className="btn mt-3 px-3.5" href={view.centre.noteHref}>
        {copy.corkboard.openNote}
      </Link>
    </section>
  );
}

function Legend({ view, copy }: { view: CorkboardView; copy: Messages }) {
  return (
    <section>
      <h2 className="eyebrow">{copy.corkboard.legend}</h2>
      <ul className="mt-2 flex flex-col gap-1.5 text-14">
        {view.legend.map((drawer) => (
          <li key={drawer.label ?? ''}>
            <span
              className="mr-2 inline-block size-3 align-[-1px]"
              style={{ background: drawer.color }}
              aria-hidden="true"
            />
            {drawer.label === null ? copy.corkboard.noDrawer : `${drawer.key} · ${drawer.label}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ModeSwitch({ view, copy }: { view: CorkboardView; copy: Messages }) {
  return (
    <nav aria-label={copy.corkboard.modeLabel}>
      <h2 className="eyebrow">{copy.corkboard.modeLabel.toUpperCase()}</h2>
      <div className="mt-2 flex gap-1.5">
        {(['links', 'folders'] as const).map((by) => (
          <Link
            key={by}
            href={view.modes[by]}
            aria-current={by === view.scope.by ? 'page' : undefined}
            className="border border-line bg-card px-3 py-2 font-grotesk text-14 font-bold hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
          >
            {copy.corkboard.mode[by]}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** How far the board reaches, and the steps to reach less, more, or the whole vault. */
function Reach({ view, copy }: { view: CorkboardView; copy: Messages }) {
  const steps = [
    { href: view.narrower, label: copy.corkboard.narrower },
    { href: view.wider, label: copy.corkboard.wider },
    { href: view.vault, label: copy.corkboard.wholeVault },
  ];
  return (
    <nav aria-label={copy.corkboard.reachLabel}>
      <h2 className="eyebrow">{copy.corkboard.reachLabel.toUpperCase()}</h2>
      <p className="mt-1.5 font-grotesk text-16 font-bold wrap-anywhere">{reachOf(view, copy)}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {steps.map(({ href, label }) =>
          href ? (
            <Link key={label} className="btn btn-sm px-3" href={href}>
              {label}
            </Link>
          ) : (
            <button key={label} type="button" className="btn btn-sm px-3" disabled>
              {label}
            </button>
          ),
        )}
      </div>
    </nav>
  );
}

function reachOf({ level }: CorkboardView, copy: Messages): string {
  if (level.by === 'links') return copy.corkboard.reach.links(level.depth);
  return level.by === 'folders' ? copy.corkboard.reach.folder(level.folder) : copy.corkboard.reach.vault;
}
