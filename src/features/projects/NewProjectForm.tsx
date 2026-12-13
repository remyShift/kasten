'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { MAX_NAME_LENGTH } from '@/shared/limits';
import { HTTP_BAD_REQUEST, HTTP_CONFLICT, HTTP_CREATED, refusal, sendJson } from './responses';

type Creating = { state: 'idle' } | { state: 'sending' } | { state: 'failed'; message: string };

/** Names a new project: its folder, its project note and its Obsidian view are created, the projects folder too if needed. */
export function NewProjectForm() {
  const copy = useMessages().projects;
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState<Creating>({ state: 'idle' });

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (creating.state === 'sending' || !name.trim()) return;
    setCreating({ state: 'sending' });
    const response = await sendJson('/api/projects', 'POST', { name });
    if (response?.status === HTTP_CREATED) {
      const { href } = (await response.json()) as { href: string };
      router.push(href);
      return;
    }
    const reasons = { [HTTP_CONFLICT]: copy.projectExists, [HTTP_BAD_REQUEST]: copy.invalidProjectName };
    setCreating({ state: 'failed', message: refusal(response?.status, reasons, copy.createProjectFailed) });
  }

  return (
    <form className="flex flex-col gap-2" onSubmit={create}>
      <label className="eyebrow font-grotesk text-12 tracking-widest" htmlFor={id}>
        {copy.newProject}
      </label>
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          id={id}
          aria-label={copy.projectName}
          placeholder={copy.projectName}
          className="field max-w-80 bg-card text-16"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={creating.state === 'sending' || !name.trim()}>
          {copy.createProject}
        </button>
      </div>
      {creating.state === 'failed' && (
        <p role="alert" className="text-14">
          {creating.message}
        </p>
      )}
    </form>
  );
}
