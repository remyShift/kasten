'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { editSession } from './edit-session';
import { lineSeparatorOf } from './line-separator';
import styles from './editor.module.css';

function EditorLoading() {
  return <p>{useMessages().editor.loading}</p>;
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
        <div className={styles.toolbar}>
          <button type="button" className={`grotesk ${styles.button}`} onClick={start} disabled={state.mode === 'loading'}>
            {state.mode === 'loading' ? t.editor.loading : t.editor.edit}
          </button>
          {state.mode === 'viewing' && state.failed && <span role="alert">{state.failed === 'notText' ? t.editor.notText : t.editor.loadFailed}</span>}
        </div>
        {children}
      </>
    );
  }

  return (
    <div className={styles.editor}>
      <div className={styles.toolbar}>
        <button type="button" className={`grotesk ${styles.button} ${styles.primary}`} onClick={() => void save()} disabled={editing.status === 'saving'}>
          {editing.status === 'saving' ? t.editor.saving : t.editor.save}
        </button>
        <button type="button" className={`grotesk ${styles.button}`} onClick={() => dispatch({ type: 'cancelled' })}>
          {t.editor.cancel}
        </button>
        <span className={styles.hint}>{t.editor.shortcut}</span>
      </div>
      {editing.status === 'conflict' && (
        <div role="alert" className={styles.alert}>
          <p>{t.editor.conflict}</p>
          <div className={styles.toolbar}>
            <button type="button" className={`grotesk ${styles.button}`} onClick={() => dispatch({ type: 'reloaded' })}>
              {t.editor.reload}
            </button>
            <button type="button" className={`grotesk ${styles.button}`} onClick={() => void copy()}>
              {t.editor.copy}
            </button>
            {copied && <span role="status">{t.editor.copied}</span>}
          </div>
        </div>
      )}
      {editing.status === 'deleted' && (
        <div role="alert" className={styles.alert}>
          <p>{t.editor.deleted}</p>
          <button type="button" className={`grotesk ${styles.button}`} onClick={() => void copy()}>
            {t.editor.copy}
          </button>
          {copied && <span role="status">{t.editor.copied}</span>}
        </div>
      )}
      {editing.status === 'failed' && (
        <p role="alert" className={styles.alert}>
          {t.editor.failed}
        </p>
      )}
      <MarkdownEditor value={editing.text} label={t.editor.label} lineSeparator={lineSeparator} readOnly={editing.status === 'saving'} onChange={onChange} />
    </div>
  );
}
