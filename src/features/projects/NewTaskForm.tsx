'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';

type Sending = { state: 'idle' } | { state: 'sending' } | { state: 'failed'; status: number | null };

/** A button that opens a one-line form creating a task with this status (and parent), from the project's template. */
export function NewTaskForm({ project, status, parent, openLabel, fieldLabel }: { project: string; status: string; parent?: string; openLabel: string; fieldLabel: string }) {
  const t = useMessages().projects;
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [sending, setSending] = useState<Sending>({ state: 'idle' });

  function cancel() {
    setOpen(false);
    setTitle('');
    setSending({ state: 'idle' });
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (sending.state === 'sending' || !title.trim()) return;
    setSending({ state: 'sending' });
    const response = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ project, title, status, ...(parent ? { parent } : {}) }),
    }).catch(() => null);
    if (response?.status === 201) {
      cancel();
      router.refresh();
    } else {
      setSending({ state: 'failed', status: response?.status ?? null });
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-sm self-start border-dashed border-muted text-muted" onClick={() => setOpen(true)}>
        {openLabel}
      </button>
    );
  }
  const failed = sending.state === 'failed' ? sending.status : undefined;
  const message = failed === 409 ? t.taskExists : failed === 400 ? t.invalidTaskTitle : failed === 422 ? t.templateBroken : t.createTaskFailed;
  return (
    <form className="flex flex-col gap-1.5" onSubmit={create}>
      <label className="sr-only" htmlFor={id}>
        {fieldLabel}
      </label>
      <input id={id} className="field bg-card text-14" placeholder={fieldLabel} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      {sending.state === 'failed' && (
        <p role="alert" className="text-13">
          {message}
        </p>
      )}
      <div className="flex gap-1.5">
        <button type="submit" className="btn btn-primary btn-sm" disabled={sending.state === 'sending' || !title.trim()}>
          {t.add}
        </button>
        <button type="button" className="btn btn-sm" onClick={cancel}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
