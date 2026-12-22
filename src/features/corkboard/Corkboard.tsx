'use client';

import type { LinkComponent } from '@/features/shell/link';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { Board } from './Board';
import type { CorkboardView } from './corkboard-data';

export interface CorkboardProps {
  view: CorkboardView;
  Link: LinkComponent;
  /** Goes to a board or a note, from a click on a card. */
  open: (href: string) => void;
}

/**
 * The board, what steers it and its drawers, drawn from what it is given: by the site, and by the Obsidian
 * plugin, which has neither Next nor routes (ADR 0042). The board is most of the window tall, or `--board-height`
 * when a host sets it. On a narrow page what steers the board makes two lines above it, and the drawers go under it.
 */
export function Corkboard({ view, Link, open }: CorkboardProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_280px] grid-rows-[auto_1fr] items-start gap-x-7 gap-y-5.5 max-lg:grid-cols-1 max-lg:grid-rows-none max-lg:gap-3">
      <aside className="col-start-2 flex flex-col gap-5.5 max-lg:col-start-1 max-lg:gap-5">
        <CentreTicket view={view} Link={Link} />
        <div className="flex flex-col gap-5.5 max-lg:flex-row max-lg:flex-wrap max-lg:items-center max-lg:gap-x-4 max-lg:gap-y-2">
          <ModeSwitch view={view} Link={Link} />
          <Reach view={view} Link={Link} />
        </div>
      </aside>
      <Cork view={view} open={open} />
      <Notices view={view} />
    </div>
  );
}

function Cork({ view, open }: Pick<CorkboardProps, 'view' | 'open'>) {
  const copy = useSharedMessages().corkboard;
  const { centre, scope } = view;
  return (
    <section className="cork relative col-start-1 row-span-2 row-start-1 max-lg:row-span-1 max-lg:row-start-auto">
      <Board
        // A new board opens fitted to the screen, wherever the last one was left.
        key={`${scope.by} ${scope.depth} ${centre.path}`}
        cards={view.nodes}
        links={view.links}
        board={view.board}
        centre={centre.path}
        label={copy.board(centre.title)}
        open={open}
      />
      {isAlone(view) && (
        <p className="kraft absolute bottom-6 left-1/2 max-w-[34em] -translate-x-1/2 px-3.5 py-2.5 text-center text-14">
          {copy.alone}
        </p>
      )}
    </section>
  );
}

const isAlone = (view: CorkboardView) => view.nodes.length === 1;

type Steering = Pick<CorkboardProps, 'view' | 'Link'>;

function CentreTicket({ view: { centre }, Link }: Steering) {
  const copy = useSharedMessages().corkboard;
  return (
    <section
      className="card border-t-6 border-t-accent px-4 pt-3.5 pb-4 max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-4 max-lg:gap-y-2 max-lg:py-2.5"
      style={{ borderTopColor: centre.color }}
    >
      <h2 className="eyebrow max-lg:sr-only">{copy.centre}</h2>
      <h1 className="mt-1.5 font-grotesk text-26 leading-snug font-bold wrap-anywhere max-lg:mt-0 max-lg:min-w-0 max-lg:flex-[1_1_12rem] max-lg:truncate max-lg:text-20">
        {centre.title}
      </h1>
      <p className="mt-1.5 text-13 text-muted max-lg:mt-0">{copy.citations(centre.backlinks)}</p>
      <Link className="btn mt-3 px-3.5 max-lg:mt-0 max-lg:min-h-control-sm max-lg:px-3" href={centre.noteHref}>
        {copy.openNote}
      </Link>
    </section>
  );
}

function ModeSwitch({ view, Link }: Steering) {
  const copy = useSharedMessages().corkboard;
  return (
    <nav aria-label={copy.modeLabel}>
      <h2 className="eyebrow max-lg:sr-only">{copy.modeLabel.toUpperCase()}</h2>
      <div className="mt-2 flex gap-1.5 max-lg:mt-0">
        {(['links', 'folders'] as const).map((by) => (
          <Link
            key={by}
            href={view.modes[by]}
            aria-current={by === view.scope.by ? 'page' : undefined}
            className="border border-line bg-card px-3 py-2 font-grotesk text-14 font-bold hover:no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent aria-[current=page]:text-on-accent"
          >
            {copy.mode[by]}
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** How far the board reaches, and the steps to reach less, more, or the whole vault. */
function Reach({ view, Link }: Steering) {
  const copy = useSharedMessages().corkboard;
  const steps = [
    { href: view.narrower, label: copy.narrower },
    { href: view.wider, label: copy.wider },
    { href: view.vault, label: copy.wholeVault },
  ];
  return (
    <nav
      aria-label={copy.reachLabel}
      className="max-lg:flex max-lg:flex-wrap max-lg:items-center max-lg:gap-x-4 max-lg:gap-y-2"
    >
      <h2 className="eyebrow max-lg:sr-only">{copy.reachLabel.toUpperCase()}</h2>
      <p className="mt-1.5 font-grotesk text-16 font-bold wrap-anywhere max-lg:mt-0 max-lg:text-15">
        {reachOf(view, copy.reach)}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5 max-lg:mt-0">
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

function reachOf({ level }: CorkboardView, reach: SharedMessages['corkboard']['reach']): string {
  if (level.by === 'links') return reach.links(level.depth);
  return level.by === 'folders' ? reach.folder(level.folder) : reach.vault;
}

function Notices({ view }: { view: CorkboardView }) {
  const copy = useSharedMessages().corkboard;
  return (
    <div className="col-start-2 flex flex-col gap-5.5 max-lg:col-start-1 max-lg:gap-3">
      {view.hidden > 0 && <p className="mt-1.5 text-13 text-muted max-lg:mt-0">{copy.hidden(view.hidden)}</p>}
      {!isAlone(view) && <p className="mt-1.5 text-13 text-muted max-lg:hidden">{copy.hint}</p>}
      <Legend legend={view.legend} />
    </div>
  );
}

function Legend({ legend }: Pick<CorkboardView, 'legend'>) {
  const copy = useSharedMessages().corkboard;
  return (
    <section>
      <h2 className="eyebrow max-lg:sr-only">{copy.legend}</h2>
      <ul className="mt-2 flex flex-col gap-1.5 text-14 max-lg:mt-0 max-lg:flex-row max-lg:flex-wrap max-lg:gap-x-4 max-lg:gap-y-1 max-lg:text-13">
        {legend.map((drawer) => (
          <li key={drawer.label ?? ''}>
            <span
              className="mr-2 inline-block size-3 align-[-1px]"
              style={{ background: drawer.color }}
              aria-hidden="true"
            />
            {drawer.label === null ? copy.noDrawer : `${drawer.key} · ${drawer.label}`}
          </li>
        ))}
      </ul>
    </section>
  );
}
