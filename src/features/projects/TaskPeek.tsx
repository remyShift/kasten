'use client';

import { useRef } from 'react';
import type { EditableBody } from '@/authoring/properties';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { DeleteTask } from './DeleteTask';
import { Foldable } from './Foldable';
import { NewTaskForm } from './NewTaskForm';
import { ParentLabel } from './ParentLabel';
import { usePanelForm } from './panel-form';
import type { TaskDeletion } from './peek-data';
import { PeekPanel, SaveActions } from './PeekPanel';
import type { CardView } from './projects-data';
import { TaskContent } from './TaskContent';
import { NewPropertyFieldset, PropertyFields, StatusField } from './task-property-fields';

/**
 * A task beside its board (ADR 0015): its status, its properties to edit, add or remove, its body to
 * read or edit, its history, a new sub-task and its deletion (ADR 0019). One save writes the properties
 * and the body together.
 */
export function TaskPeek({
  project,
  card,
  columns,
  body,
  deletion,
  closeHref,
  children,
}: {
  project: string;
  card: CardView;
  columns: string[];
  body: EditableBody | null;
  /** What deleting the task needs, null when the note could not be read as text. */
  deletion: TaskDeletion | null;
  closeHref: string;
  /** The body rendered on the server. */
  children: React.ReactNode;
}) {
  const copy = useMessages().projects;
  const panel = useRef<HTMLElement>(null);
  const heading = {
    title: card.title,
    href: card.href,
    eyebrow: card.parent ? <ParentLabel title={card.parent.title} /> : null,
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
      {deletion && <DeleteTask path={card.path} title={card.title} deletion={deletion} closeHref={closeHref} />}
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
      <Foldable
        title={copy.propertiesCount(form.fields.length)}
        labels={{ unfold: copy.showProperties, fold: copy.hideProperties }}
        pinned={form.fieldsChanged}
      >
        <PropertyFields fields={form.fields} onChange={form.setFields} />
      </Foldable>
      <Foldable title={copy.newProperty} labels={{ unfold: copy.showNewProperty, fold: copy.hideNewProperty }}>
        <NewPropertyFieldset
          taken={form.fields.map((field) => field.key)}
          onAdd={(field) => form.setFields([...form.fields, field])}
        />
      </Foldable>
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
