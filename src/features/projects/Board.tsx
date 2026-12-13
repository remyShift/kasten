'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import type { StatusColor } from '@/settings/config-values';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { projectHref } from '@/shared/routes';
import { statusColorToken } from '@/shared/ui/status-colors';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import { NewTaskForm } from './NewTaskForm';
import { ParentLabel } from './ParentLabel';
import type { CardView } from './projects-data';
import { HTTP_CONFLICT, HTTP_NOT_FOUND, HTTP_UNPROCESSABLE, refusal, sendJson } from './responses';

export interface BoardColumn {
  name: string;
  cards: CardView[];
}

/** Properties a card does not list: the board shows them otherwise. */
const NOT_ON_CARD = new Set(['status', 'history', 'parent']);
const MAX_ON_CARD = 3;

/** A property as a card lists it; nothing for a checkbox or an empty list. */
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

const whyNotMoved = (status: number | undefined, copy: Messages['projects']) =>
  refusal(
    status,
    { [HTTP_CONFLICT]: copy.moveConflict, [HTTP_NOT_FOUND]: copy.taskGone, [HTTP_UNPROCESSABLE]: copy.unreadable },
    copy.moveFailed,
  );

/**
 * Moves shown before the server confirms them, and cards held until the board the server sends back
 * carries their new status (a second move must expect that one). A new board lets go of the moves it
 * shows and of those already written; a move still under way stays, as when a card opens in the panel.
 */
function useMoves(columns: BoardColumn[]) {
  const copy = useMessages().projects;
  const router = useRouter();
  const { moves, setMoves, pending, setPending, setWritten } = useHeldMoves(columns);
  const [alert, setAlert] = useState<string | null>(null);
  const cards = columns.flatMap((column) => column.cards);
  const columnOf = (card: CardView) => moves[card.path] ?? card.status;

  async function move(path: string, to: string) {
    const card = cards.find((candidate) => candidate.path === path);
    if (!card || columnOf(card) === to || pending.has(path)) return;
    setMoves((current) => ({ ...current, [path]: to }));
    setPending((current) => new Set(current).add(path));
    setAlert(null);
    const response = await sendJson('/api/tasks', 'PATCH', {
      path,
      set: { status: to },
      expect: { status: card.rawStatus },
    });
    if (response?.ok) {
      setWritten((current) => new Set(current).add(path));
      return router.refresh();
    }
    setPending((current) => new Set([...current].filter((held) => held !== path)));
    setMoves((current) => Object.fromEntries(Object.entries(current).filter(([moved]) => moved !== path)));
    setAlert(whyNotMoved(response?.status, copy));
    if (response?.status === HTTP_CONFLICT || response?.status === HTTP_NOT_FOUND) router.refresh();
  }

  return { cards, columnOf, pending, alert, move };
}

/** The moves shown and the cards held, kept across a new board only while their write is under way. */
function useHeldMoves(columns: BoardColumn[]) {
  const [seen, setSeen] = useState(columns);
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [written, setWritten] = useState<Set<string>>(new Set());
  if (seen !== columns) {
    const statuses = new Map(columns.flatMap((column) => column.cards).map((card) => [card.path, card.status]));
    const underWay = (path: string) => !written.has(path) && statuses.get(path) !== moves[path];
    setSeen(columns);
    setMoves(Object.fromEntries(Object.entries(moves).filter(([path]) => underWay(path))));
    setPending(new Set([...pending].filter(underWay)));
    setWritten(new Set());
  }
  return { moves, setMoves, pending, setPending, setWritten };
}

/**
 * A project's board: a column per status, cards moved by drag and drop, a task created in any column.
 * A card opens its task in the panel beside the board (ADR 0015); `opened` is the task shown there.
 * A column the project gives a colour is edged with it (ADR 0020), and its cards cast their shadow in it.
 */
export function Board({ project, columns, colors = {}, opened = null }: BoardProps) {
  const { cards, columnOf, pending, alert, move } = useMoves(columns);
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
              {cards
                .filter((card) => columnOf(card) === column.name)
                .map((card) => (
                  <Card
                    key={card.path}
                    card={card}
                    href={`${projectHref(project)}?peek=${encodeURIComponent(card.path)}`}
                    opened={card.path === opened}
                    pending={pending.has(card.path)}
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
  /** The colour the project picks for a column, by column. */
  colors?: Record<string, StatusColor>;
  opened?: string | null;
}

/** The card being dragged, and the move a drop on a column makes of it (or of the path the drop carries). */
function useDrop(move: (path: string, to: string) => Promise<void>) {
  const [dragged, setDragged] = useState<string | null>(null);
  const drop = (column: string, fallback: string | undefined) => {
    const path = dragged ?? fallback;
    setDragged(null);
    if (path) void move(path, column);
  };
  return { setDragged, drop };
}

/** One column: a drop target for cards, its cards, and the form for a new task in it. */
interface ColumnProps {
  project: string;
  name: string;
  color?: StatusColor;
  onDrop: (column: string, fallback: string | undefined) => void;
  children: React.ReactNode[];
}

/** A column, kraft, or edged on top with the colour the project picks for it. */
const PLAIN_COLUMN = 'drop-target kraft flex min-h-40 flex-col gap-2.5 px-2.5 pt-2.5 pb-3';
const COLOURED_COLUMN =
  'drop-target kraft flex min-h-40 flex-col gap-2.5 border-t-8 border-t-(--status) px-2.5 pt-2.5 pb-3';

function ColumnView({ project, name, color, onDrop, children }: ColumnProps) {
  const copy = useMessages().projects;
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
        onDrop(name, event.dataTransfer?.getData('text/plain'));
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
  /** The board with this task open in its panel. */
  href: string;
  opened: boolean;
  pending: boolean;
  /** Whether its column has a colour, which the card's shadow takes (the column sets it as `--status`). */
  coloured: boolean;
  onDrag: (path: string | null) => void;
}

/** A card to drag to another column, or to open in the panel. */
function Card({ card, href, opened, pending, coloured, onDrag }: CardProps) {
  return (
    <li
      draggable={!pending}
      onDragStart={(event) => {
        event.dataTransfer?.setData('text/plain', card.path);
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
 * A card's face. On a coloured column its shadow takes the column's colour: `pressable` draws its
 * shadow in `--press-shadow`, which the coloured face points at the column's `--status`.
 */
const CARD_FACE =
  'card pressable flex flex-col gap-1.5 px-3 py-2.5 aria-[current=true]:outline-2 aria-[current=true]:outline-accent';
const COLOURED_CARD_FACE =
  'card pressable [--press-shadow:var(--status)] flex flex-col gap-1.5 px-3 py-2.5 aria-[current=true]:outline-2 aria-[current=true]:outline-accent';

function CardFace({ card, href, opened, coloured }: Pick<CardProps, 'card' | 'href' | 'opened' | 'coloured'>) {
  const copy = useMessages().projects;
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
  const copy = useMessages().projects;
  return (
    <p className="flex items-center gap-2 text-12 text-muted">
      <span aria-hidden="true" className="block h-1.5 w-16 bg-line">
        <span className="block h-full bg-accent" style={{ width: `${(done / total) * 100}%` }} />
      </span>
      {copy.subtasks(done, total)}
    </p>
  );
}
