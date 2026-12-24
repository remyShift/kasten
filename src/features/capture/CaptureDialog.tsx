'use client';

import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import type { Filed, FilingRefusal } from '@/features/archivist/archivist-host';
import type { LinkComponent } from '@/features/shell/link';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { MAX_CAPTURE_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';

export interface Card {
  title: string;
  text: string;
}

export interface CaptureDialogProps {
  isOpen: boolean;
  /** Called once the dialog is closed, by the user or because `isOpen` said so. */
  onClose: () => void;
  Link: LinkComponent;
  /** Makes a note of the card in the Capture folder, never over another one. */
  file: (card: Card) => Promise<Filed>;
  /** Called when the dialog opens; gives back what to call once it is closed. */
  followDialog?: () => () => void;
}

type Filing = { state: 'idle' } | { state: 'sending' } | { state: 'answered'; filed: Filed };

const EMPTY_CARD: Card = { title: '', text: '' };

/** A new card: a title and a text, filed into the Capture folder by the site or the Obsidian plugin (ADR 0051). */
export function CaptureDialog({ isOpen, onClose, Link, file, followDialog }: CaptureDialogProps) {
  const copy = useSharedMessages().capture;
  const dialog = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState(EMPTY_CARD);
  const { filing, send } = useFiling({ isOpen, file });
  useModal(dialog, { isOpen, followDialog });
  const close = () => dialog.current?.close();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await send(card)) setCard(EMPTY_CARD);
  }

  return (
    <dialog
      ref={dialog}
      className="dialog mt-[10vh] border-t-8 border-t-accent"
      aria-label={copy.dialog}
      onClose={onClose}
    >
      <form className="flex flex-col gap-2 px-6 pt-4.5 pb-5.5" onSubmit={submit}>
        <div className="eyebrow font-grotesk text-12 tracking-widest">{copy.label}</div>
        <CardFields card={card} onChange={setCard} />
        {filing.state === 'answered' && <Answer filed={filing.filed} Link={Link} onLeave={close} />}
        <div className="mt-2.5 flex gap-2.5">
          <button type="submit" className="btn btn-primary" disabled={filing.state === 'sending' || !card.title.trim()}>
            {copy.file}
          </button>
          <button type="button" className="btn" onClick={close}>
            {copy.cancel}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function useModal(
  dialog: RefObject<HTMLDialogElement | null>,
  { isOpen, followDialog }: { isOpen: boolean; followDialog: (() => () => void) | undefined },
) {
  useEffect(() => {
    if (!isOpen) dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [dialog, isOpen]);
  useEffect(() => (isOpen ? followDialog?.() : undefined), [isOpen, followDialog]);
}

/** What the last card became, forgotten each time the dialog opens. */
function useFiling({ isOpen, file }: Pick<CaptureDialogProps, 'isOpen' | 'file'>) {
  const [filing, setFiling] = useState<Filing>({ state: 'idle' });
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setFiling({ state: 'idle' });
  }

  async function send(card: Card): Promise<boolean> {
    if (filing.state === 'sending') return false;
    setFiling({ state: 'sending' });
    const filed = await file(card);
    setFiling({ state: 'answered', filed });
    return filed.ok;
  }
  return { filing, send };
}

function CardFields({ card, onChange }: { card: Card; onChange: (card: Card) => void }) {
  const copy = useSharedMessages().capture;
  return (
    <>
      <label className="mt-1.5 text-13 text-muted" htmlFor="capture-title">
        {copy.title}
      </label>
      <input
        id="capture-title"
        className="field text-22 font-bold"
        maxLength={MAX_TITLE_LENGTH}
        value={card.title}
        onChange={({ target }) => onChange({ ...card, title: target.value })}
        autoFocus
      />
      <label className="mt-1.5 text-13 text-muted" htmlFor="capture-text">
        {copy.text}
      </label>
      <textarea
        id="capture-text"
        className="field resize-y leading-normal"
        rows={8}
        maxLength={MAX_CAPTURE_LENGTH}
        value={card.text}
        onChange={({ target }) => onChange({ ...card, text: target.value })}
      />
    </>
  );
}

function Answer({ filed, Link, onLeave }: { filed: Filed; Link: LinkComponent; onLeave: () => void }) {
  const copy = useSharedMessages().capture;
  if (!filed.ok)
    return (
      <p role="alert" className="mt-1 text-14">
        {whyRefused(copy)[filed.refused]}
      </p>
    );
  return (
    <p role="status" className="mt-1 text-14">
      {copy.filed}{' '}
      <Link href={filed.href} onClick={onLeave}>
        {filed.path}
      </Link>
    </p>
  );
}

const whyRefused = (copy: SharedMessages['capture']): Record<FilingRefusal, string> => ({
  exists: copy.exists,
  'invalid-title': copy.invalidTitle,
  failed: copy.failed,
});
