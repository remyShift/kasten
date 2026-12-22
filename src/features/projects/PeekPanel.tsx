'use client';

import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { Saving } from './panel-form';
import type { PanelPlace } from './panel-keys';
import { useProjectsHost } from './projects-host';

interface Heading {
  title: string;
  path: string;
  eyebrow: React.ReactNode;
}

/** As tall as what scrolls: the site's window, or the height a host that draws in less sets as `--view-height`. */
export function PeekPanel({
  panel,
  label,
  heading,
  place,
  children,
}: {
  panel: React.RefObject<HTMLElement | null>;
  label: string;
  heading: Heading;
  place: PanelPlace;
  children: React.ReactNode;
}) {
  return (
    <aside
      ref={panel}
      aria-label={label}
      className="paper sticky top-4 flex max-h-[calc(var(--view-height,100vh)-2rem)] flex-col overflow-y-auto border-t-8 border-t-accent"
    >
      <div className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5">
        <PeekHeader heading={heading} place={place} />
        {children}
      </div>
    </aside>
  );
}

function PeekHeader({ heading, place }: { heading: Heading; place: PanelPlace }) {
  const copy = useSharedMessages().projects;
  const { Link, links } = useProjectsHost();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        {heading.eyebrow && <p className="text-12 text-muted">{heading.eyebrow}</p>}
        <h2 className="font-grotesk text-22 font-bold wrap-anywhere">{heading.title}</h2>
        <Link href={links.note(heading.path)} className="text-14">
          {copy.openNote}
        </Link>
      </div>
      <Link
        href={links.project(place.project, place.view)}
        scroll={false}
        className="btn btn-sm flex-none px-2.5"
        aria-label={copy.closePanel}
      >
        ✕
      </Link>
    </div>
  );
}

export function SaveActions({ saving }: { saving: Saving }) {
  const copy = useSharedMessages().projects;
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
