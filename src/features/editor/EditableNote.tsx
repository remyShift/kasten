'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { editSession } from './edit-session';
import { lineSeparatorOf } from './line-separator';

function EditorLoading() {
  return <p className="my-4">{useMessages().editor.loading}</p>;
}

const MarkdownEditor = dynamic(() => import('./MarkdownEditor'), { ssr: false, loading: () => <EditorLoading /> });

const notesUrl = (path: string) => `/api/notes?path=${encodeURIComponent(path)}`;

/** The note's body, replaced by a markdown editor once the user clicks "Modifier". */
export function EditableNote({ path, children }: { path: string; children: React.ReactNode }) {
  const t = useMessages();
  const router = useRouter();
  const [state, dispatch] = useReducer(editSession, { mode: 'viewing' });
  const [copied, setCopied] = useState(false);
  const [lineSeparator, setLineSeparator] = useState('\n');
  // A second ⌘S before the first save answered would send a stale version: one save at a time.
  const saving = useRef(false);

  async function start() {
    dispatch({ type: 'started' });
    const response = await fetch(notesUrl(path), { cache: 'no-store' }).catch(() => null);
    if (response?.ok) {
      const note = (await response.json()) as { body: string; version: string };
      setLineSeparator(lineSeparatorOf(note.body));
      dispatch({ type: 'loaded', ...note });
    } else {
      dispatch({ type: response?.status === 422 ? 'notText' : 'failed' });
    }
  }

  const editing = state.mode === 'editing' ? state : null;
  const save = useCallback(async () => {
    if (!editing || saving.current) return;
    saving.current = true;
    dispatch({ type: 'saving' });
    setCopied(false);
    const sent = editing.text;
    const response = await fetch(notesUrl(path), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body: sent, version: editing.version }),
    })
      .catch(() => null)
      .finally(() => {
        saving.current = false;
      });
    if (response?.ok) {
      dispatch({ type: 'saved', sent, ...((await response.json()) as { version: string }) });
      router.refresh();
    } else if (response?.status === 409) {
      dispatch({ type: 'conflict', ...((await response.json()) as { body: string; version: string }) });
    } else if (response?.status === 404) {
      dispatch({ type: 'deleted' });
    } else {
      dispatch({ type: 'failed' });
    }
  }, [editing, path, router]);

  useEffect(() => {
    if (!editing) return;
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, save]);

  const onChange = useCallback((text: string) => dispatch({ type: 'changed', text }), []);

  async function copy() {
    if (!editing) return;
    await navigator.clipboard.writeText(editing.text).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  }

  if (!editing) {
    return (
      <>
        <div className="my-2 flex min-h-8 flex-wrap items-center gap-2.5">
          <button type="button" className="btn btn-sm" onClick={start} disabled={state.mode === 'loading'}>
            {state.mode === 'loading' ? t.editor.loading : t.editor.edit}
          </button>
          {state.mode === 'viewing' && state.failed && (
            <span role="alert">{state.failed === 'notText' ? t.editor.notText : t.editor.loadFailed}</span>
          )}
        </div>
        {children}
      </>
    );
  }

  return (
    <div className="mt-2">
      {/* One ruled line between the buttons and the editor's focus outline, so its lines stay on the paper's. */}
      <div className="mt-2 mb-10 flex min-h-8 flex-wrap items-center gap-2.5">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => void save()}
          disabled={editing.status === 'saving'}
        >
          {editing.status === 'saving' ? t.editor.saving : t.editor.save}
        </button>
        <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'cancelled' })}>
          {t.editor.cancel}
        </button>
        <span className="text-13 text-muted">{t.editor.shortcut}</span>
      </div>
      {editing.status === 'conflict' && (
        <div role="alert" className="my-2 border-2 border-stamp bg-card px-3.5 py-2 text-ink [&_p]:mb-1">
          <p>{t.editor.conflict}</p>
          <div className="my-2 flex min-h-8 flex-wrap items-center gap-2.5">
            <button type="button" className="btn btn-sm" onClick={() => dispatch({ type: 'reloaded' })}>
              {t.editor.reload}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => void copy()}>
              {t.editor.copy}
            </button>
            {copied && <span role="status">{t.editor.copied}</span>}
          </div>
        </div>
      )}
      {editing.status === 'deleted' && (
        <div role="alert" className="my-2 border-2 border-stamp bg-card px-3.5 py-2 text-ink [&_p]:mb-1">
          <p>{t.editor.deleted}</p>
          <button type="button" className="btn btn-sm" onClick={() => void copy()}>
            {t.editor.copy}
          </button>
          {copied && <span role="status">{t.editor.copied}</span>}
        </div>
      )}
      {editing.status === 'failed' && (
        <p role="alert" className="my-2 border-2 border-stamp bg-card px-3.5 py-2 text-ink">
          {t.editor.failed}
        </p>
      )}
      <MarkdownEditor
        value={editing.text}
        label={t.editor.label}
        lineSeparator={lineSeparator}
        readOnly={editing.status === 'saving'}
        onChange={onChange}
      />
    </div>
  );
}
