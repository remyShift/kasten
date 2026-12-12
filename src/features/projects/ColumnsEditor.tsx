'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { HTTP_BAD_REQUEST, HTTP_CONFLICT, HTTP_UNPROCESSABLE, refusal, sendJson } from './responses';

type Saving = { state: 'idle' } | { state: 'saving' } | { state: 'failed'; message: string };

/** Column names as they are saved, or null when one is empty or repeated. */
function validColumns(names: string[]): string[] | null {
  const trimmed = names.map((name) => name.trim());
  const valid = trimmed.length > 0 && trimmed.every(Boolean) && new Set(trimmed).size === trimmed.length;
  return valid ? trimmed : null;
}

const whyNotSaved = (status: number | undefined, copy: Messages['projects']) =>
  refusal(
    status,
    {
      [HTTP_CONFLICT]: copy.columnsConflict,
      [HTTP_BAD_REQUEST]: copy.columnsInvalid,
      [HTTP_UNPROCESSABLE]: copy.unreadable,
    },
    copy.actionFailed,
  );

/** Saves the columns, checked against those the user saw; reloads the board once saved or found changed. */
function useSaveColumns(project: string, setting: PropertyValue | null, onSaved: () => void) {
  const copy = useMessages().projects;
  const router = useRouter();
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  async function save(names: string[]) {
    const saved = validColumns(names);
    if (saving.state === 'saving') return;
    if (!saved) return setSaving({ state: 'failed', message: copy.columnsInvalid });
    setSaving({ state: 'saving' });
    // The columns as the user saw them in the project note, whatever their shape: only compared.
    const response = await sendJson('/api/projects', 'PATCH', {
      project,
      set: { columns: saved },
      expect: { columns: setting },
    });
    if (response?.ok) onSaved();
    if (response?.ok || response?.status === HTTP_CONFLICT) router.refresh();
    setSaving(response?.ok ? { state: 'idle' } : { state: 'failed', message: whyNotSaved(response?.status, copy) });
  }
  return { saving, save, reset: () => setSaving({ state: 'idle' }) };
}

/** Edits a board's columns, kept in the `columns` property of the project note (ADR 0010). */
export function ColumnsEditor({
  project,
  columns,
  setting,
}: {
  project: string;
  columns: string[];
  setting: PropertyValue | null;
}) {
  const copy = useMessages().projects;
  const dialog = useRef<HTMLDialogElement>(null);
  const [names, setNames] = useState(columns);
  const { saving, save, reset } = useSaveColumns(project, setting, () => dialog.current?.close());

  function open() {
    setNames(columns);
    reset();
    dialog.current?.showModal();
  }

  return (
    <>
      <button type="button" className="btn btn-sm" onClick={open}>
        {copy.editColumns}
      </button>
      <dialog
        ref={dialog}
        className="dialog mt-[10vh] w-[min(460px,calc(100vw-32px))] border-t-8 border-t-accent"
        aria-label={copy.columnsDialog}
      >
        <form
          className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5"
          onSubmit={(event) => {
            event.preventDefault();
            void save(names);
          }}
        >
          <h2 className="font-grotesk text-20 font-bold">{copy.columnsDialog}</h2>
          <p className="text-13 text-muted">{copy.columnsHint}</p>
          <ColumnList names={names} onChange={setNames} />
          <SaveActions saving={saving} onCancel={() => dialog.current?.close()} />
        </form>
      </dialog>
    </>
  );
}

function SaveActions({ saving, onCancel }: { saving: Saving; onCancel: () => void }) {
  const copy = useMessages().projects;
  return (
    <>
      {saving.state === 'failed' && (
        <p role="alert" className="text-14">
          {saving.message}
        </p>
      )}
      <div className="flex gap-2.5">
        <button type="submit" className="btn btn-primary" disabled={saving.state === 'saving'}>
          {saving.state === 'saving' ? copy.saving : copy.save}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          {copy.cancel}
        </button>
      </div>
    </>
  );
}

/** The columns in order, each renamed, moved or removed in place, and a button for one more. */
function ColumnList({ names, onChange }: { names: string[]; onChange: (names: string[]) => void }) {
  const copy = useMessages().projects;
  const swap = (from: number, to: number) => {
    const next = [...names];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  };
  return (
    <>
      <ol className="flex flex-col gap-1.5">
        {names.map((name, index) => (
          <li key={index} className="flex items-center gap-1.5">
            <span className="w-5 flex-none text-right text-12 text-muted">{index + 1}</span>
            <input
              aria-label={copy.columnName(index + 1)}
              className="field text-14"
              value={name}
              onChange={(event) => onChange(names.map((other, at) => (at === index ? event.target.value : other)))}
            />
            <button
              type="button"
              className="btn btn-sm px-2.5"
              aria-label={copy.moveColumnUp(name)}
              disabled={index === 0}
              onClick={() => swap(index, index - 1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn btn-sm px-2.5"
              aria-label={copy.moveColumnDown(name)}
              disabled={index === names.length - 1}
              onClick={() => swap(index, index + 1)}
            >
              ↓
            </button>
            <button
              type="button"
              className="btn btn-sm px-2.5"
              aria-label={copy.removeColumn(name)}
              disabled={names.length === 1}
              onClick={() => onChange(names.filter((_, at) => at !== index))}
            >
              ✕
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-sm self-start border-dashed" onClick={() => onChange([...names, ''])}>
        {copy.addColumn}
      </button>
    </>
  );
}
