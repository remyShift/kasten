'use client';

import { useRef } from 'react';
import type { EditableBody } from '@/authoring/properties';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { noteHref } from '@/shared/routes';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import type { ProjectNote } from '@/vault-index/projects';
import { usePanelForm } from './panel-form';
import { PeekPanel, SaveActions } from './PeekPanel';
import { TaskContent } from './TaskContent';

/**
 * A note of the project that is not a task, beside its board: its properties to read, its body to
 * read or edit and save (ADR 0015). Its properties are changed in Obsidian or on its full page.
 */
export function NotePeek({
  note,
  projectNote,
  body,
  closeHref,
  children,
}: {
  note: ProjectNote;
  /** Whether this is the project note, which holds the project's own settings. */
  projectNote: boolean;
  body: EditableBody | null;
  closeHref: string;
  /** The body rendered on the server. */
  children: React.ReactNode;
}) {
  const copy = useMessages().projects;
  const panel = useRef<HTMLElement>(null);
  const heading = { title: note.title, href: noteHref(note.path), eyebrow: projectNote ? copy.projectNote : null };
  return (
    <PeekPanel panel={panel} label={copy.notePanel(note.title)} heading={heading} closeHref={closeHref}>
      <NoteForm note={note} body={body} closeHref={closeHref} panel={panel}>
        {children}
      </NoteForm>
    </PeekPanel>
  );
}

interface NoteFormProps {
  panel: React.RefObject<HTMLElement | null>;
  note: ProjectNote;
  body: EditableBody | null;
  closeHref: string;
  children: React.ReactNode;
}

function NoteForm({ panel, note, body, closeHref, children }: NoteFormProps) {
  const copy = useMessages().projects;
  const form = usePanelForm(note, body, { panel, closeHref, gone: copy.noteGone });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.save();
      }}
    >
      <NoteProperties properties={note.properties} />
      <TaskContent
        body={body}
        content={form.content}
        saving={form.saving.state === 'saving'}
        onContent={form.setContent}
      >
        {children}
      </TaskContent>
      <SaveActions saving={form.saving} />
    </form>
  );
}

/** A value as the panel shows it, a list as its items. */
const shown = (value: PropertyValue): string => (Array.isArray(value) ? value.map(shown).join(', ') : String(value));

function NoteProperties({ properties }: { properties: Properties }) {
  const copy = useMessages().projects;
  const entries = Object.entries(properties);
  if (entries.length === 0) return null;
  return (
    <section>
      <h3 className="eyebrow">{copy.properties}</h3>
      <dl className="mt-1.5 grid grid-cols-[minmax(90px,140px)_minmax(0,1fr)] gap-x-2.5 gap-y-1 text-14">
        {entries.map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="truncate font-grotesk text-13 font-bold">{key}</dt>
            <dd className="wrap-anywhere">{shown(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
