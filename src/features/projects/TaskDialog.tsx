'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import type { CardView } from './projects-data';
import { changedProperties, fromInput, isPropertyName, kindOf, PROPERTY_KINDS, toInput, type PropertyKind } from './property-types';
import { NewTaskForm } from './NewTaskForm';

/** Properties the card shows apart: the status has its own field, the history is only read. */
const APART = new Set(['status', 'history']);

interface Field {
  key: string;
  kind: PropertyKind;
  input: string | boolean;
  /** The value the note had and what its field first showed: an untouched field sends that value back, never its text. */
  value?: PropertyValue;
  initial?: string | boolean;
}

const fieldsOf = (properties: Properties): Field[] =>
  Object.entries(properties)
    .filter(([key]) => !APART.has(key))
    .map(([key, value]) => {
      const kind = kindOf(value);
      const input = toInput(value, kind);
      return { key, kind, input, value, initial: input };
    });
const statusOf = (properties: Properties) => (typeof properties.status === 'number' ? String(properties.status) : typeof properties.status === 'string' ? properties.status.trim() : '');

type Saving = { state: 'idle' } | { state: 'saving' } | { state: 'nothing' } | { state: 'failed'; message: string };

/** A task's details: its status, its free properties to edit, add or remove, its history, and a new sub-task. */
export function TaskDialog({ project, card, columns, onClose }: { project: string; card: CardView; columns: string[]; onClose: () => void }) {
  const t = useMessages().projects;
  const router = useRouter();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [seen, setSeen] = useState<Properties>(card.properties);
  const [status, setStatus] = useState(card.status);
  const [fields, setFields] = useState<Field[]>(() => fieldsOf(card.properties));
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<PropertyKind>('text');
  const [newError, setNewError] = useState<string | null>(null);
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  function addProperty() {
    const key = newName.trim();
    if (!isPropertyName(key)) return setNewError(t.invalidPropertyName);
    if (APART.has(key) || fields.some((f) => f.key === key)) return setNewError(t.propertyTaken);
    setFields([...fields, { key, kind: newKind, input: newKind === 'checkbox' ? false : '' }]);
    setNewName('');
    setNewError(null);
  }

  const update = (key: string, input: string | boolean) => setFields(fields.map((f) => (f.key === key ? { ...f, input } : f)));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving.state === 'saving') return;
    const after: Record<string, PropertyValue | null> = {};
    for (const field of fields) {
      // A list of numbers or a hand-written link reads back otherwise from its text: only a field the user edited is parsed.
      if (field.value !== undefined && field.input === field.initial) {
        after[field.key] = field.value;
        continue;
      }
      const parsed = fromInput(field.kind, field.input);
      if (!parsed.ok) return setSaving({ state: 'failed', message: t.invalidValue(field.key) });
      after[field.key] = parsed.value;
    }
    // An untouched status is sent back as written, so a status Obsidian wrote with spaces is no change.
    after.status = status === statusOf(seen) ? (seen.status ?? null) : status;
    const before = Object.fromEntries(Object.entries(seen).filter(([key]) => key !== 'history'));
    const changes = changedProperties(before, after);
    if (!changes) return setSaving({ state: 'nothing' });

    setSaving({ state: 'saving' });
    const response = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: card.path, ...changes }),
    }).catch(() => null);
    if (response?.ok) {
      router.refresh();
      close();
      return;
    }
    if (response?.status === 409) {
      const { properties } = (await response.json().catch(() => ({ properties: {} }))) as { properties: Properties };
      setSeen(properties);
      setFields(fieldsOf(properties));
      setStatus(statusOf(properties));
      router.refresh();
      return setSaving({ state: 'failed', message: t.taskConflict });
    }
    const message = response?.status === 404 ? t.taskGone : response?.status === 422 ? t.unreadable : t.saveFailed;
    setSaving({ state: 'failed', message });
  }

  const history = Array.isArray(seen.history) ? seen.history : [];
  const statuses = columns.includes(status) || !status ? columns : [...columns, status];

  return (
    <dialog ref={dialog} className="dialog mt-[8vh] border-t-8 border-t-accent" aria-label={t.taskDialog(card.title)} onClose={onClose}>
      <div className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-grotesk text-22 font-bold">{card.title}</h2>
          <Link href={card.href} className="flex-none text-14">
            {t.openNote}
          </Link>
        </div>

        <form className="flex flex-col gap-3" onSubmit={save}>
          <div className="flex items-center gap-3 text-14">
            <label className="eyebrow" htmlFor={`${id}-status`}>
              {t.status}
            </label>
            <select id={`${id}-status`} className="field w-auto font-grotesk font-bold" value={status} onChange={(e) => setStatus(e.target.value)}>
              {statuses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <section>
            <h3 className="eyebrow">{t.properties}</h3>
            {fields.length === 0 ? (
              <p className="mt-1.5 text-13 text-muted">{t.noProperties}</p>
            ) : (
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {fields.map((f) => (
                  <li key={f.key} className="grid grid-cols-[minmax(90px,140px)_minmax(0,1fr)_auto] items-center gap-2.5">
                    <label htmlFor={`${id}-${f.key}`} className="truncate font-grotesk text-13 font-bold">
                      {f.key}
                    </label>
                    {f.kind === 'checkbox' ? (
                      <input id={`${id}-${f.key}`} type="checkbox" className="size-4.5 justify-self-start accent-accent" checked={f.input === true} onChange={(e) => update(f.key, e.target.checked)} />
                    ) : f.kind === 'list' ? (
                      <textarea id={`${id}-${f.key}`} className="field resize-y text-14 leading-normal" rows={Math.min(5, String(f.input).split('\n').length + 1)} value={String(f.input)} title={t.listHint} onChange={(e) => update(f.key, e.target.value)} />
                    ) : (
                      <input
                        id={`${id}-${f.key}`}
                        type={f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text'}
                        step={f.kind === 'number' ? 'any' : undefined}
                        className="field text-14"
                        value={String(f.input)}
                        onChange={(e) => update(f.key, e.target.value)}
                      />
                    )}
                    <button type="button" className="btn btn-sm px-2.5" aria-label={t.removeProperty(f.key)} onClick={() => setFields(fields.filter((x) => x.key !== f.key))}>
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <fieldset className="kraft flex flex-wrap items-end gap-2.5 px-3 pt-1.5 pb-3">
            <legend className="eyebrow px-1 text-kraft-ink">{t.newProperty}</legend>
            <div className="flex flex-col gap-1 text-12">
              <label htmlFor={`${id}-new-name`}>{t.propertyName}</label>
              <input
                id={`${id}-new-name`}
                className="field w-40 bg-card text-14"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  addProperty();
                }}
              />
            </div>
            <div className="flex flex-col gap-1 text-12">
              <label htmlFor={`${id}-new-kind`}>{t.propertyKind}</label>
              <select id={`${id}-new-kind`} className="field w-auto bg-card text-14" value={newKind} onChange={(e) => setNewKind(e.target.value as PropertyKind)}>
                {PROPERTY_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t.kinds[kind]}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="btn btn-sm" onClick={addProperty}>
              {t.addProperty}
            </button>
            {newError && (
              <p role="alert" className="w-full text-13">
                {newError}
              </p>
            )}
          </fieldset>

          {history.length > 0 && (
            <section>
              <h3 className="eyebrow">{t.history}</h3>
              <ol className="mt-1.5 flex flex-col gap-0.5 font-typewriter text-13 text-muted">
                {history.map((entry, i) => (
                  <li key={i}>{String(entry)}</li>
                ))}
              </ol>
            </section>
          )}

          {saving.state === 'nothing' && (
            <p role="status" className="text-14">
              {t.nothingToSave}
            </p>
          )}
          {saving.state === 'failed' && (
            <p role="alert" className="text-14">
              {saving.message}
            </p>
          )}
          <div className="flex gap-2.5">
            <button type="submit" className="btn btn-primary" disabled={saving.state === 'saving'}>
              {saving.state === 'saving' ? t.saving : t.save}
            </button>
            <button type="button" className="btn" onClick={close}>
              {t.close}
            </button>
          </div>
        </form>

        <NewTaskForm project={project} status={card.status} parent={card.path} openLabel={t.addSubtask} fieldLabel={t.subtaskTitle} />
      </div>
    </dialog>
  );
}
