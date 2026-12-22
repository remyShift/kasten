'use client';

import { useRef } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { DeleteTask } from './DeleteTask';
import { Foldable } from './Foldable';
import { NewTaskForm } from './NewTaskForm';
import { ParentLabel } from './ParentLabel';
import { usePanelForm } from './panel-form';
import type { PanelPlace } from './panel-keys';
import type { PanelText } from './panel-text';
import { PeekPanel, SaveActions } from './PeekPanel';
import type { CardView } from './projects-data';
import { TaskContent } from './TaskContent';
import { NewPropertyFieldset, PropertyFields, StatusField } from './task-property-fields';

/** One save writes the properties and the body together (ADR 0015); deleting follows ADR 0019. */
export function TaskPeek({
  place,
  card,
  columns,
  text,
}: {
  place: PanelPlace;
  card: CardView;
  columns: string[];
  text: PanelText | null;
}) {
  const copy = useSharedMessages().projects;
  const panel = useRef<HTMLElement>(null);
  const heading = {
    title: card.title,
    path: card.path,
    eyebrow: card.parent ? <ParentLabel title={card.parent.title} /> : null,
  };
  return (
    <PeekPanel panel={panel} label={copy.taskPanel(card.title)} heading={heading} place={place}>
      <TaskForm panel={panel} place={place} card={card} columns={columns} text={text} />
      <NewTaskForm
        project={place.project}
        status={card.status}
        parent={card.path}
        openLabel={copy.addSubtask}
        fieldLabel={copy.subtaskTitle}
      />
      <DeleteTask path={card.path} title={card.title} place={place} />
    </PeekPanel>
  );
}

interface TaskFormProps {
  panel: React.RefObject<HTMLElement | null>;
  place: PanelPlace;
  card: CardView;
  columns: string[];
  text: PanelText | null;
}

function TaskForm({ panel, place, card, columns, text }: TaskFormProps) {
  const copy = useSharedMessages().projects;
  const form = usePanelForm(card, text, { panel, place, gone: copy.taskGone });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.save();
      }}
    >
      <StatusField status={form.status} columns={columns} onChange={form.setStatus} />
      <Foldable title={copy.propertiesCount(form.fields.length)} toggle="disclosure" pinned={form.fieldsChanged}>
        <PropertyFields fields={form.fields} onChange={form.setFields} />
      </Foldable>
      <Foldable title={copy.newProperty} labels={{ unfold: copy.showNewProperty, fold: copy.hideNewProperty }}>
        <NewPropertyFieldset
          taken={form.fields.map((field) => field.key)}
          onAdd={(field) => form.setFields([...form.fields, field])}
        />
      </Foldable>
      <TaskContent
        path={card.path}
        text={text}
        draft={form.draft}
        saving={form.saving.state === 'saving'}
        onDraft={form.setDraft}
      />
      <TaskHistory history={Array.isArray(form.seen.history) ? form.seen.history.map(String) : []} />
      <SaveActions saving={form.saving} />
    </form>
  );
}

function TaskHistory({ history }: { history: string[] }) {
  const copy = useSharedMessages().projects;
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
