'use client';

import { useRef } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import type { ProjectNote } from '@/vault-index/projects';
import { usePanelForm } from './panel-form';
import type { PanelPlace } from './panel-keys';
import type { PanelText } from './panel-text';
import { PeekPanel, SaveActions } from './PeekPanel';
import { useProjectsHost } from './projects-host';
import { TaskContent } from './TaskContent';

/** Only the body is edited here (ADR 0015): properties are changed in Obsidian or on the note's full page. */
export function NotePeek({
  place,
  note,
  projectNote,
  text,
}: {
  place: PanelPlace;
  note: ProjectNote;
  /** The project note holds the project's own settings. */
  projectNote: boolean;
  text: PanelText | null;
}) {
  const copy = useSharedMessages().projects;
  const panel = useRef<HTMLElement>(null);
  const heading = { title: note.title, path: note.path, eyebrow: projectNote ? copy.projectNote : null };
  return (
    <PeekPanel panel={panel} label={copy.notePanel(note.title)} heading={heading} place={place}>
      <NoteForm panel={panel} place={place} note={note} text={text} />
    </PeekPanel>
  );
}

interface NoteFormProps {
  panel: React.RefObject<HTMLElement | null>;
  place: PanelPlace;
  note: ProjectNote;
  text: PanelText | null;
}

function NoteForm({ panel, place, note, text }: NoteFormProps) {
  const copy = useSharedMessages().projects;
  const { TextEditor } = useProjectsHost();
  const form = usePanelForm(note, text, { panel, place, gone: copy.noteGone });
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
        path={note.path}
        text={text}
        draft={form.draft}
        saving={form.saving.state === 'saving'}
        onDraft={form.setDraft}
      />
      {/* Its properties are only read here: without an editor, nothing on it can change. */}
      {TextEditor && <SaveActions saving={form.saving} />}
    </form>
  );
}

const shown = (value: PropertyValue): string => (Array.isArray(value) ? value.map(shown).join(', ') : String(value));

function NoteProperties({ properties }: { properties: Properties }) {
  const copy = useSharedMessages().projects;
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
