'use client';

import { useId, useState } from 'react';

/**
 * A part of the panel folded away until asked, pushing what follows down once unfolded. Its toggle
 * is either its heading, a chevron that turns once open (`disclosure`), or a + beside it that turns
 * into a ✕ (`plus`), for a part that adds something. Once `pinned` (it holds changes not saved yet)
 * it unfolds and offers no toggle, so nothing a save would send stays out of sight.
 */
export function Foldable({
  title,
  labels,
  toggle = 'plus',
  pinned = false,
  children,
}: {
  title: React.ReactNode;
  /** The names of the + and the ✕; a disclosure heading is named by its title. */
  labels?: { unfold: string; fold: string };
  toggle?: 'plus' | 'disclosure';
  pinned?: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  if (pinned && !open) setOpen(true);
  const flip = () => setOpen(!open);
  return (
    <section>
      {toggle === 'disclosure' ? (
        <DisclosureHeading title={title} open={open} pinned={pinned} controls={id} onToggle={flip} />
      ) : (
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h3 className="eyebrow">{title}</h3>
          {!pinned && labels && <FoldButton open={open} controls={id} labels={labels} onToggle={flip} />}
        </div>
      )}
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

/** A heading that unfolds its part: a chevron, then the title. Pinned, it is a plain heading. */
function DisclosureHeading({
  title,
  open,
  pinned,
  controls,
  onToggle,
}: {
  title: React.ReactNode;
  open: boolean;
  pinned: boolean;
  controls: string;
  onToggle: () => void;
}) {
  if (pinned) return <h3 className="eyebrow flex min-h-8 items-center">{title}</h3>;
  return (
    <h3 className="flex min-h-8 items-center">
      <button
        type="button"
        className="group eyebrow inline-flex items-center gap-1.5 hover:text-ink"
        aria-expanded={open}
        aria-controls={controls}
        onClick={onToggle}
      >
        <span
          aria-hidden="true"
          className="inline-block transition-transform duration-200 group-aria-expanded:rotate-90 motion-reduce:transition-none"
        >
          ▸
        </span>
        {title}
      </button>
    </h3>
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
