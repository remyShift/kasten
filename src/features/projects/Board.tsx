'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { NewTaskForm } from './NewTaskForm';
import type { CardView } from './projects-data';
import { TaskDialog } from './TaskDialog';

export interface BoardColumn {
  name: string;
  cards: CardView[];
}

/** Properties a card does not list: the board shows them otherwise. */
const NOT_ON_CARD = new Set(['status', 'history', 'parent']);
const MAX_ON_CARD = 3;

const shown = (value: PropertyValue): string | null =>
  typeof value === 'boolean' ? null : Array.isArray(value) ? (value.length > 0 ? value.map(String).join(', ') : null) : String(value);

function Card({ card, pending, onOpen, onDrag }: { card: CardView; pending: boolean; onOpen: () => void; onDrag: (path: string | null) => void }) {
  const t = useMessages().projects;
  const chips = Object.entries(card.properties)
    .filter(([key]) => !NOT_ON_CARD.has(key))
    .map(([key, value]) => [key, shown(value)] as const)
    .filter((entry): entry is readonly [string, string] => entry[1] !== null)
    .slice(0, MAX_ON_CARD);
  return (
    <li
      draggable={!pending}
      onDragStart={(e) => {
        e.dataTransfer?.setData('text/plain', card.path);
        onDrag(card.path);
      }}
      onDragEnd={() => onDrag(null)}
      className="cursor-grab data-pending:cursor-progress data-pending:opacity-60"
      data-pending={pending || undefined}
    >
      <article aria-label={card.title} className="card flex flex-col gap-1.5 px-3 py-2.5 shadow-pile hover:shadow-lift">
        {card.parent && <p className="text-12 text-muted">{t.subtaskOf(card.parent.title)}</p>}
        <button type="button" aria-label={t.details(card.title)} className="cursor-pointer text-left font-grotesk text-15 font-bold leading-snug hover:underline" onClick={onOpen}>
          {card.title}
        </button>
        {chips.length > 0 && (
          <ul className="flex flex-wrap gap-1">
            {chips.map(([key, value]) => (
              <li key={key} title={key} className="max-w-full truncate rounded-cell border border-line px-1.5 text-12 text-muted">
                {value}
              </li>
            ))}
          </ul>
        )}
        {card.subtasks && (
          <p className="flex items-center gap-2 text-12 text-muted">
            <span aria-hidden="true" className="block h-1.5 w-16 bg-line">
              <span className="block h-full bg-accent" style={{ width: `${(card.subtasks.done / card.subtasks.total) * 100}%` }} />
            </span>
            {t.subtasks(card.subtasks.done, card.subtasks.total)}
          </p>
        )}
      </article>
    </li>
  );
}

/** A project's board: a column per status, cards moved by drag and drop, a task created in any column. */
export function Board({ project, columns }: { project: string; columns: BoardColumn[] }) {
  const t = useMessages().projects;
  const router = useRouter();
  // Moves shown before the server confirms them, and cards held until the board the server sends
  // back carries their new status (a second move must expect that one): a new board clears both.
  const [seen, setSeen] = useState(columns);
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<Set<string>>(new Set());
  if (seen !== columns) {
    setSeen(columns);
    setMoves({});
    setPending(new Set());
  }
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [opened, setOpened] = useState<CardView | null>(null);

  const cards = columns.flatMap((c) => c.cards);
  const columnOf = (card: CardView) => moves[card.path] ?? card.status;

  async function move(path: string, to: string) {
    const card = cards.find((c) => c.path === path);
    if (!card || columnOf(card) === to || pending.has(path)) return;
    setMoves((m) => ({ ...m, [path]: to }));
    setPending((p) => new Set(p).add(path));
    setAlert(null);
    const response = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path, set: { status: to }, expect: { status: card.rawStatus } }),
    }).catch(() => null);
    if (response?.ok) {
      router.refresh();
      return;
    }
    setPending((p) => {
      const next = new Set(p);
      next.delete(path);
      return next;
    });
    setMoves((m) => Object.fromEntries(Object.entries(m).filter(([p]) => p !== path)));
    const status = response?.status;
    setAlert(status === 409 ? t.moveConflict : status === 404 ? t.taskGone : status === 422 ? t.unreadable : t.moveFailed);
    if (status === 409 || status === 404) router.refresh();
  }

  return (
    <>
      {alert && (
        <p role="alert" className="kraft mb-3.5 px-3.5 py-2.5 text-14">
          {alert}
        </p>
      )}
      <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col items-start gap-3.5 overflow-x-auto pb-3">
        {columns.map((column) => {
          const inColumn = cards.filter((c) => columnOf(c) === column.name);
          return (
            <section
              key={column.name}
              aria-label={t.columnLabel(column.name, inColumn.length)}
              data-over={over === column.name || undefined}
              className="kraft flex min-h-40 flex-col gap-2.5 rounded-t-folder px-2.5 pt-2.5 pb-3 data-over:outline-2 data-over:outline-offset-2 data-over:outline-accent data-over:outline-dashed"
              onDragOver={(e) => {
                e.preventDefault();
                setOver(column.name);
              }}
              onDragLeave={() => setOver((o) => (o === column.name ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const path = dragged ?? e.dataTransfer?.getData('text/plain');
                setDragged(null);
                if (path) void move(path, column.name);
              }}
            >
              <h2 className="flex items-baseline justify-between gap-2 px-0.5 font-grotesk text-15 font-bold">
                <span className="truncate">{column.name}</span>
                <span className="stamp -rotate-3 px-1.5 text-12">{inColumn.length}</span>
              </h2>
              {inColumn.length === 0 ? (
                <p className="px-0.5 text-13 text-kraft-ink opacity-70">{t.emptyColumn}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {inColumn.map((card) => (
                    <Card key={card.path} card={card} pending={pending.has(card.path)} onOpen={() => setOpened(card)} onDrag={setDragged} />
                  ))}
                </ul>
              )}
              <NewTaskForm project={project} status={column.name} openLabel={t.addTask} fieldLabel={t.newTaskIn(column.name)} />
            </section>
          );
        })}
      </div>
      {opened && <TaskDialog key={opened.path} project={project} card={opened} columns={columns.map((c) => c.name)} onClose={() => setOpened(null)} />}
    </>
  );
}
