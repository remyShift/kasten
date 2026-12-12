'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { HTTP_BAD_REQUEST, HTTP_CONFLICT, HTTP_CREATED, HTTP_UNPROCESSABLE, refusal, sendJson } from './responses';

interface NewTask {
  project: string;
  status: string;
  parent?: string;
}

/** A button that opens a one-line form creating a task with this status (and parent), from the project's template. */
export function NewTaskForm({
  openLabel,
  fieldLabel,
  project,
  status,
  parent,
}: NewTask & { openLabel: string; fieldLabel: string }) {
  // The request carries a parent only for a sub-task.
  const task: NewTask = parent ? { project, status, parent } : { project, status };
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        className="btn btn-sm self-start border-dashed border-muted text-muted"
        onClick={() => setOpen(true)}
      >
        {openLabel}
      </button>
    );
  }
  return <TaskTitleForm task={task} fieldLabel={fieldLabel} onClose={() => setOpen(false)} />;
}

type Sending = { state: 'idle' } | { state: 'sending' } | { state: 'failed'; message: string };

const whyNotCreated = (status: number | undefined, copy: Messages['projects']) =>
  refusal(
    status,
    {
      [HTTP_CONFLICT]: copy.taskExists,
      [HTTP_BAD_REQUEST]: copy.invalidTaskTitle,
      [HTTP_UNPROCESSABLE]: copy.templateBroken,
    },
    copy.createTaskFailed,
  );

function TaskTitleForm({ task, fieldLabel, onClose }: { task: NewTask; fieldLabel: string; onClose: () => void }) {
  const copy = useMessages().projects;
  const router = useRouter();
  const id = useId();
  const [title, setTitle] = useState('');
  const [sending, setSending] = useState<Sending>({ state: 'idle' });

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (sending.state === 'sending' || !title.trim()) return;
    setSending({ state: 'sending' });
    const response = await sendJson('/api/tasks', 'POST', { ...task, title });
    if (response?.status === HTTP_CREATED) {
      onClose();
      router.refresh();
      return;
    }
    setSending({ state: 'failed', message: whyNotCreated(response?.status, copy) });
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
