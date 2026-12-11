'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { fr } from '@/shared/i18n/fr';
import { editSession } from './edit-session';
import styles from './editor.module.css';

const MarkdownEditor = dynamic(() => import('./MarkdownEditor'), { ssr: false, loading: () => <p>{fr.editor.loading}</p> });

const notesUrl = (path: string) => `/api/notes?path=${encodeURIComponent(path)}`;

/** The note's body, replaced by a markdown editor once the user clicks "Modifier". */
export function EditableNote({ path, children }: { path: string; children: React.ReactNode }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(editSession, { mode: 'viewing' });
  const [copied, setCopied] = useState(false);

  async function start() {
    dispatch({ type: 'started' });
    const response = await fetch(notesUrl(path), { cache: 'no-store' }).catch(() => null);
    if (response?.ok) dispatch({ type: 'loaded', ...((await response.json()) as { body: string; version: string }) });
    else dispatch({ type: 'failed' });
  }

  const editing = state.mode === 'editing' ? state : null;
  const save = useCallback(async () => {
    if (!editing || editing.status === 'saving') return;
    dispatch({ type: 'saving' });
    setCopied(false);
    const response = await fetch(notesUrl(path), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body: editing.text, version: editing.version }),
    }).catch(() => null);
    if (response?.ok) {
      dispatch({ type: 'saved' });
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
            {state.mode === 'loading' ? fr.editor.loading : fr.editor.edit}
          </button>
          {state.mode === 'viewing' && state.failed && <span role="alert">{fr.editor.loadFailed}</span>}
        </div>
        {children}
      </>
    );
  }

  return (
    <div className={styles.editor}>
      <div className={styles.toolbar}>
        <button type="button" className={`grotesk ${styles.button} ${styles.primary}`} onClick={() => void save()} disabled={editing.status === 'saving'}>
          {editing.status === 'saving' ? fr.editor.saving : fr.editor.save}
        </button>
        <button type="button" className={`grotesk ${styles.button}`} onClick={() => dispatch({ type: 'cancelled' })}>
          {fr.editor.cancel}
        </button>
        <span className={styles.hint}>{fr.editor.shortcut}</span>
      </div>
      {editing.status === 'conflict' && (
        <div role="alert" className={styles.alert}>
          <p>{fr.editor.conflict}</p>
          <div className={styles.toolbar}>
            <button type="button" className={`grotesk ${styles.button}`} onClick={() => dispatch({ type: 'reloaded' })}>
              {fr.editor.reload}
            </button>
            <button type="button" className={`grotesk ${styles.button}`} onClick={() => void copy()}>
              {fr.editor.copy}
            </button>
            {copied && <span role="status">{fr.editor.copied}</span>}
          </div>
        </div>
      )}
      {editing.status === 'deleted' && (
        <div role="alert" className={styles.alert}>
          <p>{fr.editor.deleted}</p>
          <button type="button" className={`grotesk ${styles.button}`} onClick={() => void copy()}>
            {fr.editor.copy}
          </button>
          {copied && <span role="status">{fr.editor.copied}</span>}
        </div>
      )}
      {editing.status === 'failed' && (
        <p role="alert" className={styles.alert}>
          {fr.editor.failed}
        </p>
      )}
      <MarkdownEditor value={editing.text} label={fr.editor.label} onChange={onChange} />
    </div>
  );
}
