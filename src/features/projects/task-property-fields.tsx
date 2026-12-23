'use client';

import { useId, useState } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_PROPERTY_TEXT_LENGTH } from '@/shared/limits';
import { useProjectsHost } from './projects-host';
import { isPropertyName, PROPERTY_KINDS, type PropertyKind } from './property-types';
import { APART, type Field } from './task-fields';

/** A list field grows with its items, up to this many lines. */
const MAX_LIST_ROWS = 5;

export function StatusField({
  status,
  columns,
  onChange,
}: {
  status: string;
  columns: string[];
  onChange: (status: string) => void;
}) {
  const copy = useSharedMessages().projects;
  const id = useId();
  // A status no column names is still offered, so the field never shows another one.
  const statuses = columns.includes(status) || !status ? columns : [...columns, status];
  return (
    <div className="flex items-center gap-3 text-14">
      <label className="eyebrow" htmlFor={id}>
        {copy.status}
      </label>
      <select
        id={id}
        className="field w-auto font-grotesk font-bold"
        value={status}
        onChange={(event) => onChange(event.target.value)}
      >
        {statuses.map((column) => (
          <option key={column} value={column}>
            {column}
          </option>
        ))}
      </select>
    </div>
  );
}

export function PropertyFields({ fields, onChange }: { fields: Field[]; onChange: (fields: Field[]) => void }) {
  const copy = useSharedMessages().projects;
  return (
    <>
      {fields.length === 0 ? (
        <p className="text-13 text-muted">{copy.noProperties}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {fields.map((field) => (
            <PropertyRow
              key={field.key}
              field={field}
              onInput={(input) =>
                onChange(fields.map((other) => (other.key === field.key ? { ...other, input } : other)))
              }
              onRemove={() => onChange(fields.filter((other) => other.key !== field.key))}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function PropertyRow({
  field,
  onInput,
  onRemove,
}: {
  field: Field;
  onInput: (input: string | boolean) => void;
  onRemove: () => void;
}) {
  const copy = useSharedMessages().projects;
  const id = useId();
  return (
    <li className="grid grid-cols-[minmax(90px,140px)_minmax(0,1fr)_auto] items-center gap-2.5">
      <label htmlFor={id} className="truncate font-grotesk text-13 font-bold">
        {field.key}
      </label>
      <PropertyInput id={id} field={field} onInput={onInput} />
      <button
        type="button"
        className="btn btn-sm px-2.5"
        aria-label={copy.removeProperty(field.key)}
        onClick={onRemove}
      >
        ✕
      </button>
    </li>
  );
}

const INPUT_TYPES: Record<PropertyKind, string> = {
  text: 'text',
  number: 'number',
  date: 'date',
  checkbox: 'checkbox',
  list: 'text',
};

type InputProps = { id: string; field: Field; onInput: (input: string | boolean) => void };

function PropertyInput({ id, field, onInput }: InputProps) {
  if (field.kind === 'checkbox') {
    return (
      <input
        id={id}
        type="checkbox"
        className="size-4.5 justify-self-start accent-accent"
        checked={field.input === true}
        onChange={(event) => onInput(event.target.checked)}
      />
    );
  }
  if (field.kind === 'list') return <ListInput id={id} field={field} onInput={onInput} />;
  return (
    <input
      id={id}
      type={INPUT_TYPES[field.kind]}
      step={field.kind === 'number' ? 'any' : undefined}
      className="field text-14"
      maxLength={MAX_PROPERTY_TEXT_LENGTH}
      value={String(field.input)}
      onChange={(event) => onInput(event.target.value)}
    />
  );
}

function ListInput({ id, field, onInput }: InputProps) {
  const copy = useSharedMessages().projects;
  const text = String(field.input);
  return (
    <textarea
      id={id}
      className="field resize-y text-14 leading-normal"
      rows={Math.min(MAX_LIST_ROWS, text.split('\n').length + 1)}
      value={text}
      title={copy.listHint}
      onChange={(event) => onInput(event.target.value)}
    />
  );
}

/** Added once the name is one YAML reads back and no field has. */
function useNewProperty(taken: string[], onAdd: (field: Field) => void) {
  const copy = useSharedMessages().projects;
  const { dateNotation } = useProjectsHost();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<PropertyKind>('text');
  const [error, setError] = useState<string | null>(null);
  function add() {
    const key = name.trim();
    if (!isPropertyName(key)) return setError(copy.invalidPropertyName);
    if (APART.has(key) || taken.includes(key)) return setError(copy.propertyTaken);
    onAdd({ key, kind, input: kind === 'checkbox' ? false : '', notation: dateNotation });
    setName('');
    setError(null);
  }
  return { name, setName, kind, setKind, error, add };
}

export function NewPropertyFieldset({ taken, onAdd }: { taken: string[]; onAdd: (field: Field) => void }) {
  const copy = useSharedMessages().projects;
  const id = useId();
  const { name, setName, kind, setKind, error, add } = useNewProperty(taken, onAdd);
  return (
    <fieldset className="kraft flex flex-wrap items-end gap-2.5 px-3 pt-2.5 pb-3">
      {/* The fold above shows the same words. */}
      <legend className="sr-only">{copy.newProperty}</legend>
      <div className="flex flex-col gap-1 text-12">
        <label htmlFor={`${id}-name`}>{copy.propertyName}</label>
        <input
          id={`${id}-name`}
          className="field w-40 bg-card text-14"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            // Enter adds the property here instead of saving the whole form.
            event.preventDefault();
            add();
          }}
        />
      </div>
      <KindSelect kind={kind} onChange={setKind} />
      <button type="button" className="btn btn-sm" onClick={add}>
        {copy.addProperty}
      </button>
      {error && (
        <p role="alert" className="w-full text-13">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function KindSelect({ kind, onChange }: { kind: PropertyKind; onChange: (kind: PropertyKind) => void }) {
  const copy = useSharedMessages().projects;
  const id = useId();
  return (
    <div className="flex flex-col gap-1 text-12">
      <label htmlFor={id}>{copy.propertyKind}</label>
      <select
        id={id}
        className="field w-auto bg-card text-14"
        value={kind}
        onChange={(event) => onChange(event.target.value as PropertyKind)}
      >
        {PROPERTY_KINDS.map((option) => (
          <option key={option} value={option}>
            {copy.kinds[option]}
          </option>
        ))}
      </select>
    </div>
  );
}
