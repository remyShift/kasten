import { useEffect, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { ConfigIssue } from './config-fields';
import type { Outcome } from './use-settings-form';

/** The window's foot less the bar's `bottom-4`. */
const STICKING_LINE = '0px 0px -16px 0px';

interface SaveBarProps {
  outcome: Outcome;
  canSave: boolean;
  reload: () => void;
  restartNeeded: boolean;
  /** What holds or refuses the save out of view: in another tab, in a folded section, or at a key with no field. */
  elsewhere: ConfigIssue[];
}

/**
 * Framed while it floats over the sheet, bare once the reader is at the sheet's foot, where it rests.
 * Its paper stays, unseen on the sheet's own: the frame fades, and the fields never show through meanwhile.
 */
export function SaveBar({ outcome, canSave, reload, restartNeeded, elsewhere }: SaveBarProps) {
  const messages = useMessages();
  const { footRef, floating } = useFloating();
  return (
    <>
      <div className="card sticky bottom-4 -mx-4.5 px-4.5 py-3.5">
        <div
          aria-hidden
          data-floating={floating || undefined}
          className="raised absolute inset-0 opacity-0 transition-opacity duration-300 ease-out data-floating:opacity-100 motion-reduce:transition-none"
        />
        <div className="relative flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={!canSave}>
            {outcome.state === 'saving' ? messages.editor.saving : messages.editor.save}
          </button>
          <SaveOutcome outcome={outcome} restartNeeded={restartNeeded} reload={reload} />
          <Elsewhere issues={elsewhere} />
        </div>
      </div>
      <div ref={footRef} aria-hidden className="absolute bottom-4 h-px w-px" />
    </>
  );
}

/**
 * Whether the bar is stuck above its place: the mark at the sheet's foot, where the bar rests, is then
 * below the line it sticks to. CSS alone cannot tell in Firefox, which has no `scroll-state()` query.
 */
function useFloating() {
  const footRef = useRef<HTMLDivElement>(null);
  const [floating, setFloating] = useState(false);
  useEffect(() => {
    if (!footRef.current) return;
    // A late callback gets every crossing since the last one, oldest first: only the latest still holds.
    const observer = new IntersectionObserver((crossings) => setFloating(crossings.at(-1)?.isIntersecting === false), {
      rootMargin: STICKING_LINE,
    });
    observer.observe(footRef.current);
    return () => observer.disconnect();
  }, []);
  return { footRef, floating };
}

function SaveOutcome({ outcome, restartNeeded, reload }: Omit<SaveBarProps, 'canSave' | 'elsewhere'>) {
  const messages = useMessages();
  if (outcome.state === 'saved')
    return <p className="text-14">{restartNeeded ? messages.settings.savedForRestart : messages.settings.saved}</p>;
  if (outcome.state === 'failed')
    return (
      <p role="alert" className="text-14">
        {outcome.message}
      </p>
    );
  if (outcome.state !== 'conflict') return null;
  return (
    <>
      <p role="alert" className="text-14">
        {messages.settings.conflict}
      </p>
      <button type="button" className="btn btn-sm" onClick={reload}>
        {messages.editor.reload}
      </button>
    </>
  );
}

/** Each refusal with its key. */
function Elsewhere({ issues }: { issues: ConfigIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="w-full text-13 leading-snug">
      {issues.map((issue) => (
        <li key={`${issue.path.join('.')} ${issue.message}`} className="flex gap-2">
          <code className="font-code">{issue.path.join('.')}</code>
          <span className="text-stamp">{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}
