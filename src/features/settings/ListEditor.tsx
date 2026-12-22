'use client';

import { useId, useState, type ReactNode } from 'react';
import { useMessages } from '@/shared/i18n/use-messages';
import { issuesExactlyAt, withValueAt, type ConfigIssue, type RawConfig } from './config-fields';
import { Issues } from './fields';

export type ListKey = 'projects.pinned' | 'drawers' | 'shelves';

interface Row {
  id: string;
  item: RawConfig;
}

export function ListEditor({
  name,
  items,
  onChange,
  issues,
  children,
}: {
  name: ListKey;
  items: RawConfig[];
  onChange: (items: RawConfig[]) => void;
  issues: ConfigIssue[];
  children: (item: RawConfig, key: string, set: (field: string, value: unknown) => void) => ReactNode;
}) {
  const copy = useMessages().settings.lists[name];
  const labelId = useId();
  const { rows, commit, setField, add } = useRows(items, onChange);
  return (
    <div className="flex flex-col gap-3">
      <h3 id={labelId} className="font-grotesk text-15 font-bold">
        {copy.label}
      </h3>
      <p className="text-13 leading-snug text-muted">{copy.hint}</p>
      <Issues issues={issuesExactlyAt(issues, name)} />
      <ul aria-labelledby={labelId} className="flex flex-col gap-3">
        {rows.map((row, position) => (
          <ItemCard key={row.id} name={name} rows={rows} position={position} issues={issues} onMove={commit}>
            {children(row.item, `${name}.${position}`, setField(position))}
          </ItemCard>
        ))}
      </ul>
      <button type="button" className="btn btn-sm self-start border-dashed" onClick={add}>
        {copy.add}
      </button>
    </div>
  );
}

/** Each item gets an id, so its fields keep what they hold when it moves. */
function useRows(items: RawConfig[], onChange: (items: RawConfig[]) => void) {
  const [rows, setRows] = useState<Row[]>(() => items.map((item) => ({ id: crypto.randomUUID(), item })));
  const commit = (next: Row[]) => {
    setRows(next);
    onChange(next.map((row) => row.item));
  };
  return {
    rows,
    commit,
    setField: (position: number) => (field: string, value: unknown) =>
      commit(rows.map((row, at) => (at === position ? { ...row, item: withValueAt(row.item, field, value) } : row))),
    add: () => commit([...rows, { id: crypto.randomUUID(), item: {} }]),
  };
}

function ItemCard({
  name,
  rows,
  position,
  issues,
  onMove,
  children,
}: {
  name: ListKey;
  rows: Row[];
  position: number;
  issues: ConfigIssue[];
  onMove: (rows: Row[]) => void;
  children: ReactNode;
}) {
  const copy = useMessages().settings.lists;
  const row = rows[position];
  if (!row) return null;
  const { item } = row;
  const title = typeof item.label === 'string' && item.label ? item.label : copy[name].item(position + 1);
  return (
    <li className="card flex flex-col gap-4 border border-line px-5 py-4">
      <div className="flex items-center gap-1.5">
        <span className="eyebrow mr-auto">{title}</span>
        <MoveButtons title={title} rows={rows} position={position} onMove={onMove} />
      </div>
      <Issues issues={issuesExactlyAt(issues, `${name}.${position}`)} />
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 max-lg:grid-cols-1">{children}</div>
    </li>
  );
}

function MoveButtons({
  title,
  rows,
  position,
  onMove,
}: {
  title: string;
  rows: Row[];
  position: number;
  onMove: (rows: Row[]) => void;
}) {
  const copy = useMessages().settings.lists;
  const swap = (other: number) => {
    const mine = rows[position];
    const theirs = rows[other];
    if (!mine || !theirs) return;
    const next = [...rows];
    next[position] = theirs;
    next[other] = mine;
    onMove(next);
  };
  return (
    <>
      <SmallButton label={copy.moveUp(title)} disabled={position === 0} onClick={() => swap(position - 1)}>
        ↑
      </SmallButton>
      <SmallButton
        label={copy.moveDown(title)}
        disabled={position === rows.length - 1}
        onClick={() => swap(position + 1)}
      >
        ↓
      </SmallButton>
      <SmallButton label={copy.remove(title)} onClick={() => onMove(rows.filter((_, other) => other !== position))}>
        ✕
      </SmallButton>
    </>
  );
}

export function SmallButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="btn btn-sm px-2.5" aria-label={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
