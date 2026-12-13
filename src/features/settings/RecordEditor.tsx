'use client';

import { useState, type ReactNode } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { Issues } from './fields';
import { SmallButton } from './ListEditor';

interface Row {
  id: string;
  status: string;
  value: string;
}

/** Draws the control of a row's value, named after its status. */
type ValueControl = (status: string, value: string, set: (value: string) => void) => ReactNode;

interface RecordEditorProps {
  label: string;
  record: unknown;
  onChange: (record: Record<string, unknown> | undefined) => void;
  issues: string[];
  /** The value a new row starts with. */
  blankValue: string;
  parse: (text: string) => unknown;
  renderValue: ValueControl;
}

/** A value by status (the days before a follow-up, the colour of a status), one row each. */
export function RecordEditor({ label, record, onChange, issues, blankValue, parse, renderValue }: RecordEditorProps) {
  const copy = useMessages().settings.item;
  const { rows, edit, remove, add } = useRecordRows(record, (named) =>
    onChange(
      named.length > 0 ? Object.fromEntries(named.map((row) => [row.status.trim(), parse(row.value)])) : undefined,
    ),
  );
  return (
    <fieldset className="col-span-full flex flex-col gap-2">
      <legend className="mb-2 font-grotesk text-15 font-bold">{label}</legend>
      {rows.map((row) => (
        <RecordRow
          key={row.id}
          row={row}
          onEdit={(change) => edit(row.id, change)}
          onRemove={() => remove(row.id)}
          renderValue={renderValue}
        />
      ))}
      <Issues issues={issues} />
      <button type="button" className="btn btn-sm self-start border-dashed" onClick={() => add(blankValue)}>
        {copy.addStatus}
      </button>
    </fieldset>
  );
}

/**
 * The rows kept here as typed, so a status being renamed keeps its place and its value. Each change
 * hands over the rows that name a status.
 */
function useRecordRows(record: unknown, onNamed: (rows: Row[]) => void) {
  const [rows, setRows] = useState<Row[]>(() => rowsOf(record));
  const commit = (next: Row[]) => {
    setRows(next);
    onNamed(next.filter((row) => row.status.trim()));
  };
  return {
    rows,
    edit: (id: string, change: Partial<Row>) =>
      commit(rows.map((row) => (row.id === id ? { ...row, ...change } : row))),
    remove: (id: string) => commit(rows.filter((row) => row.id !== id)),
    add: (value: string) => commit([...rows, { id: crypto.randomUUID(), status: '', value }]),
  };
}

function RecordRow({
  row,
  onEdit,
  onRemove,
  renderValue,
}: {
  row: Row;
  onEdit: (change: Partial<Row>) => void;
  onRemove: () => void;
  renderValue: ValueControl;
}) {
  const copy = useMessages().settings.item;
  const status = row.status || copy.status;
  return (
    <div className="flex items-center gap-2">
      <input
        aria-label={copy.status}
        className="field w-64 flex-none text-14"
        value={row.status}
        onChange={(event) => onEdit({ status: event.target.value })}
      />
      {renderValue(status, row.value, (value) => onEdit({ value }))}
      <SmallButton label={copy.removeStatus(status)} onClick={onRemove}>
        ✕
      </SmallButton>
    </div>
  );
}

function rowsOf(record: unknown): Row[] {
  if (typeof record !== 'object' || record === null || Array.isArray(record)) return [];
  return Object.entries(record).map(([status, value]) => ({ id: crypto.randomUUID(), status, value: String(value) }));
}
