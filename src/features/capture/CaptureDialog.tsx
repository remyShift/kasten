'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { MAX_CAPTURE_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';
import { filingError } from './filing';

type Filing =
  | { state: 'idle' }
  | { state: 'sending' }
  | { state: 'filed'; path: string; href: string }
  | { state: 'failed'; status: number | null };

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
      <dialog ref={dialog} className="dialog mt-[10vh] border-t-8 border-t-accent" aria-label={t.capture.dialog}>
        <form className="flex flex-col gap-2 px-6 pt-4.5 pb-5.5" onSubmit={file}>
          <div className="eyebrow font-grotesk text-12 tracking-widest">{t.capture.label}</div>
          <label className="mt-1.5 text-13 text-muted" htmlFor="capture-title">
            {t.capture.title}
          </label>
          <input
            id="capture-title"
            className="field text-22 font-bold"
            maxLength={MAX_TITLE_LENGTH}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
          <label className="mt-1.5 text-13 text-muted" htmlFor="capture-text">
            {t.capture.text}
          </label>
          <textarea
            id="capture-text"
            className="field resize-y leading-normal"
            rows={8}
            maxLength={MAX_CAPTURE_LENGTH}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {filing.state === 'filed' && (
            <p role="status" className="mt-1 text-14">
              {t.capture.filed}{' '}
              <Link href={filing.href} onClick={() => dialog.current?.close()}>
                {filing.path}
              </Link>
            </p>
          )}
          {filing.state === 'failed' && (
            <p role="alert" className="mt-1 text-14">
              {filingError(filing.status, t)}
            </p>
          )}
          <div className="mt-2.5 flex gap-2.5">
            <button type="submit" className="btn btn-primary" disabled={filing.state === 'sending' || !title.trim()}>
              {t.capture.file}
            </button>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              {t.capture.cancel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
