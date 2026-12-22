'use client';

import { useId, useState } from 'react';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_TITLE_LENGTH } from '@/shared/limits';
import { useProjectsHost, type NewTask } from './projects-host';

type TaskPlace = Omit<NewTask, 'title'>;

export function NewTaskForm({
  openLabel,
  fieldLabel,
  project,
  status,
  parent,
}: TaskPlace & { openLabel: string; fieldLabel: string }) {
  const place: TaskPlace = parent ? { project, status, parent } : { project, status };
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-sm self-start border-dashed text-muted" onClick={() => setOpen(true)}>
        {openLabel}
      </button>
    );
  }
  return <TaskTitleForm place={place} fieldLabel={fieldLabel} onClose={() => setOpen(false)} />;
}

type Sending = { state: 'idle' } | { state: 'sending' } | { state: 'failed'; message: string };

const whyNotCreated = (copy: SharedMessages['projects']) => ({
  exists: copy.taskExists,
  invalid: copy.invalidTaskTitle,
  'template-broken': copy.templateBroken,
  failed: copy.createTaskFailed,
});

function TaskTitleForm({ place, fieldLabel, onClose }: { place: TaskPlace; fieldLabel: string; onClose: () => void }) {
  const copy = useSharedMessages().projects;
  const { actions } = useProjectsHost();
  const id = useId();
  const [title, setTitle] = useState('');
  const [sending, setSending] = useState<Sending>({ state: 'idle' });

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (sending.state === 'sending' || !title.trim()) return;
    setSending({ state: 'sending' });
    const outcome = await actions.createTask({ ...place, title });
    if (outcome.ok) return onClose();
    setSending({ state: 'failed', message: whyNotCreated(copy)[outcome.refused] });
  }

  return (
    <form className="flex flex-col gap-1.5" onSubmit={create}>
      <label className="sr-only" htmlFor={id}>
        {fieldLabel}
      </label>
      <input
        id={id}
        className="field bg-card text-14"
        placeholder={fieldLabel}
        maxLength={MAX_TITLE_LENGTH}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        autoFocus
      />
      {sending.state === 'failed' && (
        <p role="alert" className="text-13">
          {sending.message}
        </p>
      )}
      <div className="flex gap-1.5">
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={sending.state === 'sending' || !title.trim()}
        >
          {copy.add}
        </button>
        <button type="button" className="btn btn-sm" onClick={onClose}>
          {copy.cancel}
        </button>
      </div>
    </form>
  );
}
