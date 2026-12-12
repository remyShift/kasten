'use client';

import { useRef } from 'react';
import type { EditableBody } from '@/authoring/properties';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { NewTaskForm } from './NewTaskForm';
import { usePanelForm } from './panel-form';
import { PeekPanel, SaveActions } from './PeekPanel';
import type { CardView } from './projects-data';
import { TaskContent } from './TaskContent';
import { NewPropertyFieldset, PropertyFields, StatusField } from './task-property-fields';

/**
 * A task beside its board (ADR 0015): its status, its properties to edit, add or remove, its body to
 * read or edit, its history and a new sub-task. One save writes the properties and the body together.
 */
export function TaskPeek({
  project,
  card,
  columns,
  body,
  closeHref,
  children,
}: {
  project: string;
  card: CardView;
  columns: string[];
  body: EditableBody | null;
  closeHref: string;
  /** The body rendered on the server. */
  children: React.ReactNode;
}) {
  const copy = useMessages().projects;
  const panel = useRef<HTMLElement>(null);
  const heading = {
    title: card.title,
    href: card.href,
    eyebrow: card.parent ? copy.subtaskOf(card.parent.title) : null,
  };
  return (
    <PeekPanel panel={panel} label={copy.taskPanel(card.title)} heading={heading} closeHref={closeHref}>
      <TaskForm card={card} columns={columns} body={body} closeHref={closeHref} panel={panel}>
        {children}
      </TaskForm>
      <NewTaskForm
        project={project}
        status={card.status}
        parent={card.path}
        openLabel={copy.addSubtask}
        fieldLabel={copy.subtaskTitle}
      />
    </PeekPanel>
  );
}

interface TaskFormProps {
  panel: React.RefObject<HTMLElement | null>;
  card: CardView;
  columns: string[];
  body: EditableBody | null;
  closeHref: string;
  children: React.ReactNode;
}

/** The task's fields and body, saved together by one button or ⌘S. */
function TaskForm({ panel, card, columns, body, closeHref, children }: TaskFormProps) {
  const copy = useMessages().projects;
  const form = usePanelForm(card, body, { panel, closeHref, gone: copy.taskGone });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.save();
      }}
    >
      <StatusField status={form.status} columns={columns} onChange={form.setStatus} />
      <PropertyFields fields={form.fields} onChange={form.setFields} />
      <NewPropertyFieldset
        taken={form.fields.map((field) => field.key)}
        onAdd={(field) => form.setFields([...form.fields, field])}
      />
      <TaskContent
        body={body}
        content={form.content}
        saving={form.saving.state === 'saving'}
        onContent={form.setContent}
      >
        {children}
      </TaskContent>
      <TaskHistory history={Array.isArray(form.seen.history) ? form.seen.history.map(String) : []} />
      <SaveActions saving={form.saving} />
    </form>
  );
}

function TaskHistory({ history }: { history: string[] }) {
  const copy = useMessages().projects;
  if (history.length === 0) return null;
  return (
    <section>
      <h3 className="eyebrow">{copy.history}</h3>
      <ol className="mt-1.5 flex flex-col gap-0.5 font-typewriter text-13 text-muted">
        {history.map((entry, index) => (
          <li key={index}>{entry}</li>
        ))}
      </ol>
    </section>
  );
}
