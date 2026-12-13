'use client';

import Link from 'next/link';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Saving } from './panel-form';

/** A note beside its board: its title, a link to its full page, a way back to the board alone. */
export function PeekPanel({
  panel,
  label,
  heading,
  closeHref,
  children,
}: {
  panel: React.RefObject<HTMLElement | null>;
  label: string;
  heading: { title: string; href: string; eyebrow: React.ReactNode };
  closeHref: string;
  children: React.ReactNode;
}) {
  return (
    <aside
      ref={panel}
      aria-label={label}
      className="paper sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col overflow-y-auto border-t-8 border-t-accent"
    >
      <div className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5">
        <PeekHeader heading={heading} closeHref={closeHref} />
        {children}
      </div>
    </aside>
  );
}

function PeekHeader({
  heading,
  closeHref,
}: {
  heading: { title: string; href: string; eyebrow: React.ReactNode };
  closeHref: string;
}) {
  const copy = useMessages().projects;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        {heading.eyebrow && <p className="text-12 text-muted">{heading.eyebrow}</p>}
        <h2 className="font-grotesk text-22 font-bold wrap-anywhere">{heading.title}</h2>
        <Link href={heading.href} className="text-14">
          {copy.openNote}
        </Link>
      </div>
      <Link href={closeHref} scroll={false} className="btn btn-sm flex-none px-2.5" aria-label={copy.closePanel}>
        ✕
      </Link>
    </div>
  );
}

/** The save button and what the last save said. */
export function SaveActions({ saving }: { saving: Saving }) {
  const copy = useMessages().projects;
  return (
    <>
      {saving.state === 'nothing' && (
        <p role="status" className="text-14">
          {copy.nothingToSave}
        </p>
      )}
      {saving.state === 'failed' && (
        <p role="alert" className="text-14">
          {saving.message}
        </p>
      )}
      <div className="flex items-center gap-2.5">
        <button type="submit" className="btn btn-primary" disabled={saving.state === 'saving'}>
          {saving.state === 'saving' ? copy.saving : copy.save}
        </button>
        <span className="text-13 text-muted">{copy.saveShortcut}</span>
      </div>
    </>
  );
}
