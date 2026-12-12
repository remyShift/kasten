'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Properties } from '@/vault-index/frontmatter';
import { NewTaskForm } from './NewTaskForm';
import type { CardView } from './projects-data';
import { isPropertyName, PROPERTY_KINDS, type PropertyKind } from './property-types';
import { HTTP_CONFLICT, HTTP_NOT_FOUND, HTTP_UNPROCESSABLE, refusal, sendJson } from './responses';
import { APART, changesOf, fieldsOf, statusOf, type Field } from './task-fields';

/** A list field grows with its items, up to this many lines. */
const MAX_LIST_ROWS = 5;

type Saving = { state: 'idle' } | { state: 'saving' } | { state: 'nothing' } | { state: 'failed'; message: string };

const whyNotSaved = (status: number | undefined, copy: Messages['projects']) =>
  refusal(status, { [HTTP_NOT_FOUND]: copy.taskGone, [HTTP_UNPROCESSABLE]: copy.unreadable }, copy.saveFailed);

/** The dialog's fields, and their save: only what changed, against the values the user saw; a conflict shows the note as it is now. */
function useTaskForm(card: CardView, onSaved: () => void) {
  const copy = useMessages().projects;
  const router = useRouter();
  const [seen, setSeen] = useState<Properties>(card.properties);
  const [status, setStatus] = useState(card.status);
  const [fields, setFields] = useState<Field[]>(() => fieldsOf(card.properties));
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });

  async function save() {
    if (saving.state === 'saving') return;
    const outcome = changesOf(fields, status, seen);
    if ('invalid' in outcome) return setSaving({ state: 'failed', message: copy.invalidValue(outcome.invalid) });
    if (!outcome.changes) return setSaving({ state: 'nothing' });
    setSaving({ state: 'saving' });
    const response = await sendJson('/api/tasks', 'PATCH', { path: card.path, ...outcome.changes });
    if (response?.ok) {
      router.refresh();
      return onSaved();
    }
    if (response?.status !== HTTP_CONFLICT)
      return setSaving({ state: 'failed', message: whyNotSaved(response?.status, copy) });
    const { properties } = (await response.json().catch(() => ({ properties: {} }))) as { properties: Properties };
    setSeen(properties);
    setFields(fieldsOf(properties));
    setStatus(statusOf(properties));
    router.refresh();
    setSaving({ state: 'failed', message: copy.taskConflict });
  }

  return { seen, status, setStatus, fields, setFields, saving, save };
}

/** A task's details: its status, its free properties to edit, add or remove, its history, and a new sub-task. */
export function TaskDialog({
  project,
  card,
  columns,
  onClose,
}: {
  project: string;
  card: CardView;
  columns: string[];
  onClose: () => void;
}) {
  const copy = useMessages().projects;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const close = () => {
    dialog.current?.close();
    onClose();
  };
  const form = useTaskForm(card, close);

  return (
    <dialog
      ref={dialog}
      className="dialog mt-[8vh] border-t-8 border-t-accent"
      aria-label={copy.taskDialog(card.title)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-grotesk text-22 font-bold">{card.title}</h2>
          <Link href={card.href} className="flex-none text-14">
            {copy.openNote}
          </Link>
        </div>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void form.save();
          }}
        >
          <StatusField status={form.status} columns={columns} onChange={form.setStatus} />
          <PropertyFields fields={form.fields} onChange={form.setFields} />
          <NewPropertyFieldset
            taken={form.fields.map((field) => field.key)}
            onAdd={(field) => form.setFields([...form.fields, field])}
          />
          <TaskHistory history={Array.isArray(form.seen.history) ? form.seen.history.map(String) : []} />
          <SaveActions saving={form.saving} onClose={close} />
        </form>
        <NewTaskForm
          project={project}
          status={card.status}
          parent={card.path}
          openLabel={copy.addSubtask}
          fieldLabel={copy.subtaskTitle}
        />
      </div>
    </dialog>
  );
}

function StatusField({
  status,
  columns,
  onChange,
}: {
  status: string;
  columns: string[];
  onChange: (status: string) => void;
}) {
  const copy = useMessages().projects;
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

function PropertyFields({ fields, onChange }: { fields: Field[]; onChange: (fields: Field[]) => void }) {
  const copy = useMessages().projects;
  return (
    <section>
      <h3 className="eyebrow">{copy.properties}</h3>
      {fields.length === 0 ? (
        <p className="mt-1.5 text-13 text-muted">{copy.noProperties}</p>
      ) : (
        <ul className="mt-1.5 flex flex-col gap-1.5">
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
    </section>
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
  const copy = useMessages().projects;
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

/** The field fit for a property's kind: a checkbox, a list one item per line, a number, a date, or text. */
function PropertyInput({
  id,
  field,
  onInput,
}: {
  id: string;
  field: Field;
  onInput: (input: string | boolean) => void;
}) {
  const copy = useMessages().projects;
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
  const text = String(field.input);
  if (field.kind === 'list') {
    const rows = Math.min(MAX_LIST_ROWS, text.split('\n').length + 1);
    return (
      <textarea
        id={id}
        className="field resize-y text-14 leading-normal"
        rows={rows}
        value={text}
        title={copy.listHint}
        onChange={(event) => onInput(event.target.value)}
      />
    );
  }
  const types: Record<PropertyKind, string> = {
    text: 'text',
    number: 'number',
    date: 'date',
    checkbox: 'checkbox',
    list: 'text',
  };
  return (
    <input
      id={id}
      type={types[field.kind]}
      step={field.kind === 'number' ? 'any' : undefined}
      className="field text-14"
      value={text}
      onChange={(event) => onInput(event.target.value)}
    />
  );
}

/** A new property's name and kind, added as an empty field once the name is one YAML reads back and no field has. */
function useNewProperty(taken: string[], onAdd: (field: Field) => void) {
  const copy = useMessages().projects;
  const [name, setName] = useState('');
  const [kind, setKind] = useState<PropertyKind>('text');
  const [error, setError] = useState<string | null>(null);
  function add() {
    const key = name.trim();
    if (!isPropertyName(key)) return setError(copy.invalidPropertyName);
    if (APART.has(key) || taken.includes(key)) return setError(copy.propertyTaken);
    onAdd({ key, kind, input: kind === 'checkbox' ? false : '' });
    setName('');
    setError(null);
  }
  return { name, setName, kind, setKind, error, add };
}

function NewPropertyFieldset({ taken, onAdd }: { taken: string[]; onAdd: (field: Field) => void }) {
  const copy = useMessages().projects;
  const id = useId();
  const { name, setName, kind, setKind, error, add } = useNewProperty(taken, onAdd);
  return (
    <fieldset className="kraft flex flex-wrap items-end gap-2.5 px-3 pt-1.5 pb-3">
      <legend className="eyebrow px-1 text-kraft-ink">{copy.newProperty}</legend>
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
  const copy = useMessages().projects;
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

function TaskHistory({ history }: { history: string[] }) {
  const copy = useMessages().projects;
  if (history.length === 0) return null;
  return (
    <section>
      <h3 className="eyebrow">{copy.history}</h3>
      <ol className="mt-1.5 flex flex-col gap-0.5 font-typewriter text-13 text-muted">
        {history.map((entry, index) => (
          <li key={index}>{entry}</li>
        ))}
      </ol>
    </section>
  );
}

function SaveActions({ saving, onClose }: { saving: Saving; onClose: () => void }) {
  const copy = useMessages().projects;
  return (
    <>
      {saving.state === 'nothing' && (
        <p role="status" className="text-14">
          {copy.nothingToSave}
        </p>
      )}
      {saving.state === 'failed' && (
        <p role="alert" className="text-14">
          {saving.message}
        </p>
      )}
      <div className="flex gap-2.5">
        <button type="submit" className="btn btn-primary" disabled={saving.state === 'saving'}>
          {saving.state === 'saving' ? copy.saving : copy.save}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          {copy.close}
        </button>
      </div>
    </>
  );
}
