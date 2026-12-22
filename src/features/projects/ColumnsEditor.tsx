'use client';

import { useEffect, useRef, useState } from 'react';
import type { StatusColor } from '@/settings/config-values';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_COLUMNS } from '@/shared/limits';
import { ownValue } from '@/shared/own-value';
import { columnColorEntries, columnColorsOf, unreadColorItems } from '@/vault-index/column-colors';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { ColumnList, type ColumnRow } from './ColumnList';
import { useProjectsHost, type PropertyChange } from './projects-host';

type Saving = { state: 'idle' } | { state: 'saving' } | { state: 'failed'; message: string };

function validColumns(names: string[]): string[] | null {
  const trimmed = names.map((name) => name.trim());
  const valid = trimmed.length > 0 && trimmed.every(Boolean) && new Set(trimmed).size === trimmed.length;
  return valid ? trimmed : null;
}

const whyNotSaved = (copy: SharedMessages['projects']) => ({
  conflict: copy.columnsConflict,
  invalid: copy.columnsInvalid,
  unreadable: copy.unreadable,
  failed: copy.actionFailed,
});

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

/**
 * The project note's changes for these rows, each checked against what the note held (ADR 0020):
 * the columns when they differ from those the board showed, so a board that follows the config's
 * columns keeps following them; the colours when one of them changed. Null when nothing changed.
 */
function changesOf(columns: string[], rows: ColumnRow[], setting: Settings): PropertyChange | null {
  const moved = columns.length !== setting.shown.length || columns.some((name, at) => name !== setting.shown[at]);
  const colors = colorsChange(columns, rows, setting);
  if (!moved && !colors) return null;
  const own: PropertyChange = moved
    ? { set: { columns }, expect: { columns: setting.columns } }
    : { set: {}, expect: {} };
  return { set: { ...own.set, ...colors?.set }, expect: { ...own.expect, ...colors?.expect } };
}

/**
 * The colours to write when one of them changed, else null. The colour of a status outside the
 * rows is carried over, unless a row now takes its name, and so are the items the board cannot
 * read, as written; null removes the colours once nothing is left of them.
 */
function colorsChange(columns: string[], rows: ColumnRow[], setting: Settings): PropertyChange | null {
  const picked = Object.fromEntries(rows.flatMap((row) => (row.color ? [[row.name.trim(), row.color]] : [])));
  const kept = strayColors(columns, setting.stray);
  const others = Object.keys(kept);
  if (sameColors(columnColorsOf(setting.colors ?? undefined), { ...kept, ...picked })) return null;
  const colors = [
    ...columnColorEntries(columns, picked as Record<string, StatusColor>),
    ...columnColorEntries(others, setting.stray),
    ...unreadColorItems(setting.colors),
  ];
  return { set: { colors: colors.length > 0 ? colors : null }, expect: { colors: setting.colors } };
}

function sameColors(before: Record<string, string>, after: Record<string, string>): boolean {
  const statuses = Object.keys(before);
  return (
    statuses.length === Object.keys(after).length &&
    statuses.every((status) => Object.hasOwn(after, status) && after[status] === before[status])
  );
}

function useSaveColumns(project: string, setting: Settings, onSaved: () => void) {
  const copy = useSharedMessages().projects;
  const { actions } = useProjectsHost();
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  async function save(rows: ColumnRow[]) {
    const saved = validColumns(rows.map((row) => row.name));
    if (saving.state === 'saving') return;
    if (!saved) return setSaving({ state: 'failed', message: copy.columnsInvalid });
    const changes = changesOf(saved, rows, setting);
    // Nothing to write: the note is left as it is, the config's columns still followed.
    if (!changes) return onSaved();
    // A note may name more columns than a save accepts (ADR 0027): the user removes the extra ones here.
    if (Object.hasOwn(changes.set, 'columns') && saved.length > MAX_COLUMNS)
      return setSaving({ state: 'failed', message: copy.columnsTooMany(MAX_COLUMNS, saved.length - MAX_COLUMNS) });
    setSaving({ state: 'saving' });
    const outcome = await actions.saveColumns({ project, ...changes });
    if (outcome.ok) onSaved();
    setSaving(outcome.ok ? { state: 'idle' } : { state: 'failed', message: whyNotSaved(copy)[outcome.refused] });
  }
  return { saving, save, reset: () => setSaving({ state: 'idle' }) };
}

const strayColors = (columns: string[], colors: Record<string, StatusColor>) =>
  Object.fromEntries(Object.entries(colors).filter(([status]) => !columns.includes(status)));

const rowsOf = (columns: string[], colors: Record<string, StatusColor>): ColumnRow[] =>
  columns.map((name, id) => ({ id, name, color: ownValue(colors, name) ?? null }));

interface ColumnsEditorProps {
  project: string;
  columns: string[];
  setting: PropertyValue | null;
  colors: Record<string, StatusColor>;
  colorsSetting: PropertyValue | null;
}

/** Columns and their colours are kept in the project note (ADR 0010, 0020). */
export function ColumnsEditor({ project, columns, setting, colors, colorsSetting }: ColumnsEditorProps) {
  const copy = useSharedMessages().projects;
  const dialog = useRef<HTMLDialogElement>(null);
  const setIsOpen = useFollowedDialog();
  const [rows, setRows] = useState(() => rowsOf(columns, colors));
  const settings = { columns: setting, colors: colorsSetting, shown: columns, stray: strayColors(columns, colors) };
  const close = () => dialog.current?.close();
  const { saving, save, reset } = useSaveColumns(project, settings, close);

  function open() {
    setRows(rowsOf(columns, colors));
    reset();
    dialog.current?.showModal();
    setIsOpen(true);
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
        onClose={() => setIsOpen(false)}
      >
        <ColumnsForm onSave={() => void save(rows)}>
          <ColumnList rows={rows} onChange={setRows} />
          <SaveActions saving={saving} onCancel={close} />
        </ColumnsForm>
      </dialog>
    </>
  );
}

/** Says a modal dialog is open or closed: its host follows it until it closes, the page leaving included (ADR 0041). */
function useFollowedDialog() {
  const { followDialog } = useProjectsHost();
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => (isOpen ? followDialog?.() : undefined), [isOpen, followDialog]);
  return setIsOpen;
}

function ColumnsForm({ onSave, children }: { onSave: () => void; children: React.ReactNode }) {
  const copy = useSharedMessages().projects;
  return (
    <form
      className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <h2 className="font-grotesk text-20 font-bold">{copy.columnsDialog}</h2>
      <p className="text-13 text-muted">{copy.columnsHint(MAX_COLUMNS)}</p>
      {children}
    </form>
  );
}

function SaveActions({ saving, onCancel }: { saving: Saving; onCancel: () => void }) {
  const copy = useSharedMessages().projects;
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
