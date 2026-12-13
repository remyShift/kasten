'use client';

import { useId, useState } from 'react';

/**
 * A part of the panel folded away until asked: a + unfolds it, pushing what follows down, a ✕ folds
 * it again. Once `pinned` (it holds changes not saved yet) it unfolds and offers no ✕, so nothing a
 * save would send stays out of sight.
 */
export function Foldable({
  title,
  labels,
  pinned = false,
  children,
}: {
  title: React.ReactNode;
  labels: { unfold: string; fold: string };
  pinned?: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  if (pinned && !open) setOpen(true);
  return (
    <section>
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="eyebrow">{title}</h3>
        {!pinned && <FoldButton open={open} controls={id} labels={labels} onToggle={() => setOpen(!open)} />}
      </div>
      <div
        id={id}
        data-open={open || undefined}
        inert={!open}
        className="invisible grid grid-rows-[0fr] transition-[grid-template-rows,visibility] duration-300 ease-out data-open:visible data-open:grid-rows-[1fr] motion-reduce:transition-none"
      >
        {/* The clip margin keeps the focus rings of the fields at its edges in sight. */}
        <div className="min-h-0 overflow-clip [overflow-clip-margin:4px]">{children}</div>
      </div>
    </section>
  );
}

/** The + that unfolds a part of the panel, the ✕ that folds it again. */
function FoldButton({
  open,
  controls,
  labels,
  onToggle,
}: {
  open: boolean;
  controls: string;
  labels: { unfold: string; fold: string };
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="btn btn-sm px-2.5"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={open ? labels.fold : labels.unfold}
      onClick={onToggle}
    >
      {open ? '✕' : '+'}
    </button>
  );
}
