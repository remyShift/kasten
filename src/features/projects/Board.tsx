'use client';

import { useState, type CSSProperties } from 'react';
import type { StatusColor } from '@/settings/config-values';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { statusColorToken } from '@/shared/ui/status-colors';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import { byTitle } from '@/vault-index/task-order';
import { NewTaskForm } from './NewTaskForm';
import { ParentLabel } from './ParentLabel';
import type { CardView } from './projects-data';
import { useProjectsHost } from './projects-host';

export interface BoardColumn {
  name: string;
  cards: CardView[];
}

/** Properties a card does not list: the board shows them otherwise. */
const NOT_ON_CARD = new Set(['status', 'history', 'parent']);
const MAX_ON_CARD = 3;

function shownValue(value: PropertyValue): string | null {
  if (typeof value === 'boolean') return null;
  if (!Array.isArray(value)) return String(value);
  return value.length > 0 ? value.map(String).join(', ') : null;
}

const chipsOf = (properties: Properties) =>
  Object.entries(properties)
    .filter(([key]) => !NOT_ON_CARD.has(key))
    .map(([key, value]) => [key, shownValue(value)] as const)
    .filter((entry): entry is readonly [string, string] => entry[1] !== null)
    .slice(0, MAX_ON_CARD);

const whyNotMoved = (copy: SharedMessages['projects']) => ({
  conflict: copy.moveConflict,
  gone: copy.taskGone,
  unreadable: copy.unreadable,
  failed: copy.moveFailed,
});

/**
 * Moves shown while they are written. A card is held until its move is answered, which is once the
 * board has its new status (ADR 0041): a second move must expect that one.
 */
function useMoves(columns: BoardColumn[]) {
  const copy = useSharedMessages().projects;
  const { actions } = useProjectsHost();
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const cards = columns.flatMap((column) => column.cards);
  const held = (path: string) => Object.hasOwn(moves, path);

  async function move(path: string, to: string) {
    const card = cards.find((candidate) => candidate.path === path);
    if (!card || card.status === to || held(path)) return;
    setMoves((current) => ({ ...current, [path]: to }));
    setAlert(null);
    const outcome = await actions.moveTask({ path, from: card.rawStatus, to });
    setMoves((current) => Object.fromEntries(Object.entries(current).filter(([moved]) => moved !== path)));
    if (!outcome.ok) setAlert(whyNotMoved(copy)[outcome.refused]);
  }

  const cardsIn = (column: string) =>
    cards.filter((card) => (moves[card.path] ?? card.status) === column).toSorted(byTitle);

  return { cardsIn, held, alert, move };
}

/**
 * A card opens its task in the panel beside the board (ADR 0015). A column the project gives a colour
 * is edged with it, and its cards cast their shadow in it (ADR 0020).
 */
export function Board({ project, columns, colors = {}, opened = null }: BoardProps) {
  const { links } = useProjectsHost();
  const { cardsIn, held, alert, move } = useMoves(columns);
  const { setDragged, drop } = useDrop(move);
  return (
    <>
      {alert && (
        <p role="alert" className="kraft mb-3.5 px-3.5 py-2.5 text-14">
          {alert}
        </p>
      )}
      <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col items-start gap-3.5 overflow-x-auto pb-3">
        {columns.map((column) => {
          const color = Object.hasOwn(colors, column.name) ? colors[column.name] : undefined;
          return (
            <ColumnView key={column.name} project={project} name={column.name} color={color} onDrop={drop}>
              {cardsIn(column.name).map((card) => (
                <Card
                  key={card.path}
                  card={card}
                  href={links.peek(project, 'board', card.path)}
                  opened={card.path === opened}
                  pending={held(card.path)}
                  coloured={color !== undefined}
                  onDrag={setDragged}
                />
              ))}
            </ColumnView>
          );
        })}
      </div>
    </>
  );
}

interface BoardProps {
  project: string;
  columns: BoardColumn[];
  colors?: Record<string, StatusColor>;
  opened?: string | null;
}

/** A type of the board's own: as plain text, a card dropped on a note open beside the board writes its path there. */
const CARD_TYPE = 'application/x-kasten-card';

function useDrop(move: (path: string, to: string) => Promise<void>) {
  const [dragged, setDragged] = useState<string | null>(null);
  const drop = (column: string, fallback: string | undefined) => {
    const path = dragged ?? fallback;
    setDragged(null);
    if (path) void move(path, column);
  };
  return { setDragged, drop };
}

interface ColumnProps {
  project: string;
  name: string;
  color?: StatusColor | undefined;
  onDrop: (column: string, fallback: string | undefined) => void;
  children: React.ReactNode[];
}

const PLAIN_COLUMN = 'drop-target kraft flex min-h-40 flex-col gap-2.5 px-2.5 pt-2.5 pb-3';
const COLOURED_COLUMN =
  'drop-target kraft flex min-h-40 flex-col gap-2.5 border-t-8 border-t-(--status) px-2.5 pt-2.5 pb-3';

function ColumnView({ project, name, color, onDrop, children }: ColumnProps) {
  const copy = useSharedMessages().projects;
  const [over, setOver] = useState(false);
  return (
    <section
      aria-label={copy.columnLabel(name, children.length)}
      data-over={over || undefined}
      data-color={color}
      className={color ? COLOURED_COLUMN : PLAIN_COLUMN}
      style={color ? ({ '--status': statusColorToken(color) } as CSSProperties) : undefined}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onDrop(name, event.dataTransfer?.getData(CARD_TYPE));
      }}
    >
      <h2 className="flex items-baseline justify-between gap-2 px-0.5 font-grotesk text-15 font-bold">
        <span className="truncate">{name}</span>
        <span className="stamp -rotate-3 px-1.5 text-12">{children.length}</span>
      </h2>
      {children.length === 0 ? (
        <p className="px-0.5 text-13 text-kraft-ink opacity-70">{copy.emptyColumn}</p>
      ) : (
        <ul className="flex flex-col gap-2">{children}</ul>
      )}
      <NewTaskForm project={project} status={name} openLabel={copy.addTask} fieldLabel={copy.newTaskIn(name)} />
    </section>
  );
}

interface CardProps {
  card: CardView;
  href: string;
  opened: boolean;
  pending: boolean;
  coloured: boolean;
  onDrag: (path: string | null) => void;
}

function Card({ card, href, opened, pending, coloured, onDrag }: CardProps) {
  return (
    <li
      draggable={!pending}
      onDragStart={(event) => {
        event.dataTransfer?.setData(CARD_TYPE, card.path);
        onDrag(card.path);
      }}
      onDragEnd={() => onDrag(null)}
      className="cursor-grab data-pending:cursor-progress data-pending:opacity-60"
      data-pending={pending || undefined}
    >
      <CardFace card={card} href={href} opened={opened} coloured={coloured} />
    </li>
  );
}

/**
 * On a coloured column the shadow takes the column's colour: `pressable` draws its shadow in
 * `--press-shadow`, which the coloured face points at the `--status` the column sets.
 */
const CARD_FACE =
  'card pressable flex flex-col gap-1.5 px-3 py-2.5 aria-[current=true]:outline-2 aria-[current=true]:outline-accent';
const COLOURED_CARD_FACE =
  'card pressable [--press-shadow:var(--status)] flex flex-col gap-1.5 px-3 py-2.5 aria-[current=true]:outline-2 aria-[current=true]:outline-accent';

function CardFace({ card, href, opened, coloured }: Pick<CardProps, 'card' | 'href' | 'opened' | 'coloured'>) {
  const copy = useSharedMessages().projects;
  const { Link } = useProjectsHost();
  return (
    <article
      aria-label={card.title}
      aria-current={opened || undefined}
      data-shadow={coloured ? 'column' : undefined}
      className={coloured ? COLOURED_CARD_FACE : CARD_FACE}
    >
      {card.parent && (
        <p className="text-12 text-muted">
          <ParentLabel title={card.parent.title} />
        </p>
      )}
      {/* Stretched over the card (`press-link`), so the whole card opens it; not draggable itself, so a
          drag that starts on it moves the card. */}
      <Link
        href={href}
        scroll={false}
        draggable={false}
        aria-label={copy.details(card.title)}
        className="press-link font-grotesk text-15 leading-snug font-bold text-ink no-underline hover:underline"
      >
        {card.title}
      </Link>
      <CardChips properties={card.properties} />
      {card.subtasks && <SubtaskProgress done={card.subtasks.done} total={card.subtasks.total} />}
    </article>
  );
}

function CardChips({ properties }: { properties: Properties }) {
  const chips = chipsOf(properties);
  if (chips.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1">
      {chips.map(([key, value]) => (
        // Positioned, so it sits over the title stretched across the card and its key shows on hover;
        // `press-still`, as a press on it opens nothing.
        <li
          key={key}
          title={key}
          className="press-still relative max-w-full truncate border border-line px-1.5 text-12 text-muted"
        >
          {value}
        </li>
      ))}
    </ul>
  );
}

function SubtaskProgress({ done, total }: { done: number; total: number }) {
  const copy = useSharedMessages().projects;
  return (
    <p className="flex items-center gap-2 text-12 text-muted">
      <span aria-hidden="true" className="block h-1.5 w-16 bg-line">
        <span className="block h-full bg-accent" style={{ width: `${(done / total) * 100}%` }} />
      </span>
      {copy.subtasks(done, total)}
    </p>
  );
}
