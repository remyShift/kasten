'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { filingError } from './filing';
import styles from './capture.module.css';

type Filing = { state: 'idle' } | { state: 'sending' } | { state: 'filed'; path: string; href: string } | { state: 'failed'; status: number | null };

/** The header's "+ nouvelle fiche": a title and a text, filed into the Capture folder. */
export function CaptureDialog({ className }: { className: string }) {
  const t = useMessages();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [filing, setFiling] = useState<Filing>({ state: 'idle' });

  function open() {
    setFiling({ state: 'idle' });
    dialog.current?.showModal();
  }

  async function file(event: React.FormEvent) {
    event.preventDefault();
    if (filing.state === 'sending') return;
    setFiling({ state: 'sending' });
    const response = await fetch('/api/capture', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title, text }),
    }).catch(() => null);
    if (response?.status === 201) {
      const { path, href } = (await response.json()) as { path: string; href: string };
      setFiling({ state: 'filed', path, href });
      setTitle('');
      setText('');
      router.refresh();
    } else {
      setFiling({ state: 'failed', status: response?.status ?? null });
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={open}>
        {t.header.newNote}
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-label={t.capture.dialog}>
        <form className={styles.form} onSubmit={file}>
          <div className={`grotesk ${styles.label}`}>{t.capture.label}</div>
          <label className={styles.fieldLabel} htmlFor="capture-title">
            {t.capture.title}
          </label>
          <input id="capture-title" className={styles.title} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
          <label className={styles.fieldLabel} htmlFor="capture-text">
            {t.capture.text}
          </label>
          <textarea id="capture-text" className={styles.text} rows={8} value={text} onChange={(e) => setText(e.target.value)} />
          {filing.state === 'filed' && (
            <p role="status" className={styles.message}>
              {t.capture.filed}{' '}
              <Link href={filing.href} onClick={() => dialog.current?.close()}>
                {filing.path}
              </Link>
            </p>
          )}
          {filing.state === 'failed' && (
            <p role="alert" className={styles.message}>
              {filingError(filing.status, t)}
            </p>
          )}
          <div className={styles.actions}>
            <button type="submit" className={`grotesk ${styles.button} ${styles.primary}`} disabled={filing.state === 'sending' || !title.trim()}>
              {t.capture.file}
            </button>
            <button type="button" className={`grotesk ${styles.button}`} onClick={() => dialog.current?.close()}>
              {t.capture.cancel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
