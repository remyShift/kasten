'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { PropertyValue } from '@/vault-index/frontmatter';

type Saving = { state: 'idle' } | { state: 'saving' } | { state: 'failed'; message: string };

/** Edits a board's columns, kept in the `columns` property of the project note (ADR 0010). */
export function ColumnsEditor({ project, columns, setting }: { project: string; columns: string[]; setting: PropertyValue | null }) {
  const t = useMessages().projects;
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [names, setNames] = useState(columns);
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });

  function open() {
    setNames(columns);
    setSaving({ state: 'idle' });
    dialog.current?.showModal();
  }

  function swap(i: number, j: number) {
    const next = [...names];
    [next[i], next[j]] = [next[j], next[i]];
    setNames(next);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving.state === 'saving') return;
    const trimmed = names.map((n) => n.trim());
    if (trimmed.length === 0 || trimmed.some((n) => !n) || new Set(trimmed).size !== trimmed.length) return setSaving({ state: 'failed', message: t.columnsInvalid });
    setSaving({ state: 'saving' });
    const response = await fetch('/api/projects', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project, set: { columns: trimmed }, expect: { columns: setting } }),
    }).catch(() => null);
    if (response?.ok) {
      dialog.current?.close();
      setSaving({ state: 'idle' });
      router.refresh();
      return;
    }
    if (response?.status === 409) router.refresh();
    const message = response?.status === 409 ? t.columnsConflict : response?.status === 400 ? t.columnsInvalid : response?.status === 422 ? t.unreadable : t.actionFailed;
    setSaving({ state: 'failed', message });
  }

  return (
    <>
      <button type="button" className="btn btn-sm" onClick={open}>
        {t.editColumns}
      </button>
      <dialog ref={dialog} className="dialog mt-[10vh] w-[min(460px,calc(100vw-32px))] border-t-8 border-t-accent" aria-label={t.columnsDialog}>
        <form className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5" onSubmit={save}>
          <h2 className="font-grotesk text-20 font-bold">{t.columnsDialog}</h2>
          <p className="text-13 text-muted">{t.columnsHint}</p>
          <ol className="flex flex-col gap-1.5">
            {names.map((name, i) => (
              <li key={i} className="flex items-center gap-1.5">
                <span className="w-5 flex-none text-right text-12 text-muted">{i + 1}</span>
                <input aria-label={t.columnName(i + 1)} className="field text-14" value={name} onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))} />
                <button type="button" className="btn btn-sm px-2.5" aria-label={t.moveColumnUp(name)} disabled={i === 0} onClick={() => swap(i, i - 1)}>
                  ↑
                </button>
                <button type="button" className="btn btn-sm px-2.5" aria-label={t.moveColumnDown(name)} disabled={i === names.length - 1} onClick={() => swap(i, i + 1)}>
                  ↓
                </button>
                <button type="button" className="btn btn-sm px-2.5" aria-label={t.removeColumn(name)} disabled={names.length === 1} onClick={() => setNames(names.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className="btn btn-sm self-start border-dashed" onClick={() => setNames([...names, ''])}>
            {t.addColumn}
          </button>
          {saving.state === 'failed' && (
            <p role="alert" className="text-14">
              {saving.message}
            </p>
          )}
          <div className="flex gap-2.5">
            <button type="submit" className="btn btn-primary" disabled={saving.state === 'saving'}>
              {saving.state === 'saving' ? t.saving : t.save}
            </button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              {t.cancel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
