'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { STATUS_COLORS, type StatusColor } from '@/settings/config-values';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_COLUMNS, MAX_NAME_LENGTH } from '@/shared/limits';
import { statusColorToken } from '@/shared/ui/status-colors';
import { ownValue } from '@/shared/own-value';

/** `id` stays with the row while it moves. */
export interface ColumnRow {
  id: number;
  name: string;
  color: StatusColor | null;
}

export function moved<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** A column moves by its handle: dragged onto another row, or with the up and down arrows. */
export function ColumnList({ rows, onChange }: { rows: ColumnRow[]; onChange: (rows: ColumnRow[]) => void }) {
  const copy = useSharedMessages().projects;
  const hint = useId();
  const reorder = useReorder(rows, onChange);
  return (
    <>
      <p id={hint} className="sr-only">
        {copy.moveColumnHint}
      </p>
      <ol className="flex flex-col gap-1.5">
        {rows.map((row, index) => (
          <ColumnLine key={row.id} row={row} index={index} reorder={reorder} hint={hint}>
            <ColumnFields row={row} index={index} rows={rows} onChange={onChange} />
          </ColumnLine>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {reorder.announcement}
      </p>
      <AddColumn full={rows.length >= MAX_COLUMNS} onAdd={() => onChange(withNewRow(rows))} />
    </>
  );
}

function AddColumn({ full, onAdd }: { full: boolean; onAdd: () => void }) {
  const copy = useSharedMessages().projects;
  const why = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <button
        type="button"
        className="btn btn-sm border-dashed"
        disabled={full}
        aria-describedby={full ? why : undefined}
        onClick={onAdd}
      >
        {copy.addColumn}
      </button>
      {full && (
        <p id={why} className="text-13 text-muted">
          {copy.columnsFull(MAX_COLUMNS)}
        </p>
      )}
    </div>
  );
}

function ColumnFields({
  row,
  index,
  rows,
  onChange,
}: {
  row: ColumnRow;
  index: number;
  rows: ColumnRow[];
  onChange: (rows: ColumnRow[]) => void;
}) {
  const copy = useSharedMessages().projects;
  const update = (id: number, change: Partial<ColumnRow>) =>
    onChange(rows.map((other) => (other.id === id ? { ...other, ...change } : other)));
  return (
    <>
      <input
        aria-label={copy.columnName(index + 1)}
        className="field min-w-0 text-14"
        maxLength={MAX_NAME_LENGTH}
        value={row.name}
        onChange={(event) => update(row.id, { name: event.target.value })}
      />
      <ColorSelect name={row.name} value={row.color} onChange={(color) => update(row.id, { color })} />
      <button
        type="button"
        className="btn btn-sm px-2.5"
        aria-label={copy.removeColumn(row.name)}
        disabled={rows.length === 1}
        onClick={() => onChange(rows.filter((other) => other.id !== row.id))}
      >
        ✕
      </button>
    </>
  );
}

const withNewRow = (rows: ColumnRow[]): ColumnRow[] => [
  ...rows,
  { id: Math.max(0, ...rows.map((row) => row.id)) + 1, name: '', color: null },
];

type Reorder = ReturnType<typeof useReorder>;

/**
 * How the rows move: the row whose handle is held may be dragged (the others stay plain, so the
 * text of their fields can still be selected), the row a drag hovers is marked, and a move by the
 * arrows keeps the focus on the handle it was made from and is spoken.
 */
function useReorder(rows: ColumnRow[], onChange: (rows: ColumnRow[]) => void) {
  const copy = useSharedMessages().projects;
  const [armed, setArmed] = useState<number | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [focused, setFocused] = useState<number | null>(null);
  const handles = useRef(new Map<number, HTMLButtonElement>());
  // Moving a row moves its handle in the page, which loses the focus: it is given back.
  useEffect(() => {
    if (focused !== null) handles.current.get(focused)?.focus();
  }, [rows, focused]);

  function move(from: number, to: number) {
    const row = rows[from];
    if (!row || from === to || to < 0 || to >= rows.length) return;
    onChange(moved(rows, from, to));
    setAnnouncement(copy.columnMoved(row.name, to + 1));
  }
  function end() {
    setArmed(null);
    setDragged(null);
    setOver(null);
  }
  return { armed, setArmed, dragged, setDragged, over, setOver, announcement, handles, setFocused, move, end };
}

function ColumnLine({
  row,
  index,
  reorder,
  hint,
  children,
}: {
  row: ColumnRow;
  index: number;
  reorder: Reorder;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <li
      draggable={reorder.armed === row.id}
      data-over={reorder.over === index || undefined}
      className="drop-target flex items-center gap-1.5"
      {...dragHandlers(row, index, reorder)}
    >
      <Handle row={row} index={index} reorder={reorder} hint={hint} />
      <span className="w-5 flex-none text-right text-12 text-muted">{index + 1}</span>
      {children}
    </li>
  );
}

function dragHandlers(row: ColumnRow, index: number, reorder: Reorder) {
  return {
    onDragStart: (event: React.DragEvent) => {
      // A text dragged out of a field bubbles up here too: only a drag from the held handle moves the row.
      if (reorder.armed !== row.id) return;
      event.dataTransfer?.setData('text/plain', row.name);
      reorder.setDragged(index);
    },
    onDragOver: (event: React.DragEvent) => {
      if (reorder.dragged === null) return;
      event.preventDefault();
      reorder.setOver(index);
    },
    onDragLeave: () => reorder.setOver(null),
    onDrop: (event: React.DragEvent) => {
      // A text dropped into a field is the browser's to insert: only a row's drop is taken here.
      if (reorder.dragged === null) return;
      event.preventDefault();
      reorder.move(reorder.dragged, index);
      reorder.end();
    },
    onDragEnd: reorder.end,
  };
}

function Handle({ row, index, reorder, hint }: { row: ColumnRow; index: number; reorder: Reorder; hint: string }) {
  const copy = useSharedMessages().projects;
  const step: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };
  return (
    <button
      type="button"
      ref={(button) => {
        if (button) reorder.handles.current.set(row.id, button);
        else reorder.handles.current.delete(row.id);
      }}
      className="btn btn-sm flex-none cursor-grab px-1.5 active:cursor-grabbing"
      aria-label={copy.moveColumn(row.name)}
      aria-describedby={hint}
      onPointerDown={() => reorder.setArmed(row.id)}
      onPointerUp={() => reorder.setArmed(null)}
      onFocus={() => reorder.setFocused(row.id)}
      onBlur={() => reorder.setFocused(null)}
      onKeyDown={(event) => {
        const delta = ownValue(step, event.key);
        if (delta === undefined) return;
        event.preventDefault();
        reorder.move(index, index + delta);
      }}
    >
      <span aria-hidden="true">⠿</span>
    </button>
  );
}

/** Among the palette's colours (ADR 0016), or none: the column then stays kraft. */
function ColorSelect({
  name,
  value,
  onChange,
}: {
  name: string;
  value: StatusColor | null;
  onChange: (color: StatusColor | null) => void;
}) {
  const messages = useSharedMessages();
  return (
    <select
      aria-label={messages.projects.columnColor(name)}
      className={value ? 'field status-stamp w-auto flex-none text-14' : 'field w-auto flex-none text-14'}
      style={value ? ({ '--status': statusColorToken(value) } as CSSProperties) : undefined}
      value={value ?? ''}
      onChange={(event) => onChange((event.target.value || null) as StatusColor | null)}
    >
      <option value="">{messages.projects.noColor}</option>
      {STATUS_COLORS.map((color) => (
        <option key={color} value={color}>
          {messages.projects.colors[color]}
        </option>
      ))}
    </select>
  );
}
