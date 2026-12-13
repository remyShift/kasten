'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { StatusColor } from '@/settings/config-values';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { columnColorEntries, columnColorsOf, unreadColorItems } from '@/vault-index/column-colors';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { ColumnList, type ColumnRow } from './ColumnList';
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

/**
 * What the project note held when the dialog opened, whatever its shape (only compared), the
 * columns the board showed, and the colours the note gives statuses outside the board's own
 * columns, which the dialog does not list.
 */
interface Settings {
  columns: PropertyValue | null;
  colors: PropertyValue | null;
  shown: string[];
  stray: Record<string, StatusColor>;
}

type Changes = { set: Record<string, PropertyValue | null>; expect: Record<string, PropertyValue | null> };

/**
 * The project note's changes for these rows, each checked against what the note held (ADR 0020):
 * the columns when they differ from those the board showed, so a board that follows the config's
 * columns keeps following them; the colours when one of them changed. Null when nothing changed.
 */
function changesOf(columns: string[], rows: ColumnRow[], setting: Settings): Changes | null {
  const moved = columns.length !== setting.shown.length || columns.some((name, at) => name !== setting.shown[at]);
  const colors = colorsChange(columns, rows, setting);
  if (!moved && !colors) return null;
  const own: Changes = moved ? { set: { columns }, expect: { columns: setting.columns } } : { set: {}, expect: {} };
  return { set: { ...own.set, ...colors?.set }, expect: { ...own.expect, ...colors?.expect } };
}

/**
 * The colours to write when one of them changed, else null. The colour of a status outside the
 * rows is carried over, unless a row now takes its name, and so are the items the board cannot
 * read, as written; null removes the colours once nothing is left of them.
 */
function colorsChange(columns: string[], rows: ColumnRow[], setting: Settings): Changes | null {
  const picked = Object.fromEntries(rows.flatMap((row) => (row.color ? [[row.name.trim(), row.color]] : [])));
  const others = Object.keys(setting.stray).filter((status) => !columns.includes(status));
  const kept = Object.fromEntries(others.map((status) => [status, setting.stray[status]]));
  if (sameColors(columnColorsOf(setting.colors ?? undefined), { ...kept, ...picked })) return null;
  const colors = [
    ...columnColorEntries(columns, picked as Record<string, StatusColor>),
    ...columnColorEntries(others, setting.stray),
    ...unreadColorItems(setting.colors),
  ];
  return { set: { colors: colors.length > 0 ? colors : null }, expect: { colors: setting.colors } };
}

/** Whether two sets of colours give each status the same colour. */
function sameColors(before: Record<string, string>, after: Record<string, string>): boolean {
  const statuses = Object.keys(before);
  return (
    statuses.length === Object.keys(after).length &&
    statuses.every((status) => Object.hasOwn(after, status) && after[status] === before[status])
  );
}

/** Saves the columns and their colours, checked against those the user saw; reloads the board once saved or found changed. */
function useSaveColumns(project: string, setting: Settings, onSaved: () => void) {
  const copy = useMessages().projects;
  const router = useRouter();
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  async function save(rows: ColumnRow[]) {
    const saved = validColumns(rows.map((row) => row.name));
    if (saving.state === 'saving') return;
    if (!saved) return setSaving({ state: 'failed', message: copy.columnsInvalid });
    const changes = changesOf(saved, rows, setting);
    // Nothing to write: the note is left as it is, the config's columns still followed.
    if (!changes) return onSaved();
    setSaving({ state: 'saving' });
    const response = await sendJson('/api/projects', 'PATCH', { project, ...changes });
    if (response?.ok) onSaved();
    if (response?.ok || response?.status === HTTP_CONFLICT) router.refresh();
    setSaving(response?.ok ? { state: 'idle' } : { state: 'failed', message: whyNotSaved(response?.status, copy) });
  }
  return { saving, save, reset: () => setSaving({ state: 'idle' }) };
}

/** The colours the note gives statuses that are not among these columns. */
const strayColors = (columns: string[], colors: Record<string, StatusColor>) =>
  Object.fromEntries(Object.entries(colors).filter(([status]) => !columns.includes(status)));

/** The rows of the dialog for the board's columns, each with the colour the note picks for it. */
const rowsOf = (columns: string[], colors: Record<string, StatusColor>): ColumnRow[] =>
  columns.map((name, id) => ({ id, name, color: Object.hasOwn(colors, name) ? colors[name] : null }));

/** Edits a board's columns and their colours, kept in the project note (ADR 0010, 0020). */
export function ColumnsEditor({
  project,
  columns,
  setting,
  colors,
  colorsSetting,
}: {
  project: string;
  columns: string[];
  setting: PropertyValue | null;
  colors: Record<string, StatusColor>;
  colorsSetting: PropertyValue | null;
}) {
  const copy = useMessages().projects;
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState(() => rowsOf(columns, colors));
  const settings = { columns: setting, colors: colorsSetting, shown: columns, stray: strayColors(columns, colors) };
  const { saving, save, reset } = useSaveColumns(project, settings, () => dialog.current?.close());

  function open() {
    setRows(rowsOf(columns, colors));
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
        className="dialog mt-[10vh] w-[min(560px,calc(100vw-32px))] border-t-8 border-t-accent"
        aria-label={copy.columnsDialog}
      >
        <form
          className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5"
          onSubmit={(event) => {
            event.preventDefault();
            void save(rows);
          }}
        >
          <h2 className="font-grotesk text-20 font-bold">{copy.columnsDialog}</h2>
          <p className="text-13 text-muted">{copy.columnsHint}</p>
          <ColumnList rows={rows} onChange={setRows} />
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
