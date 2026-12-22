'use client';

import { useId, useState } from 'react';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { MAX_NAME_LENGTH } from '@/shared/limits';
import { useProjectsHost } from './projects-host';

type Creating = { state: 'idle' } | { state: 'sending' } | { state: 'failed'; message: string };

const whyNotCreated = (copy: SharedMessages['projects']) => ({
  exists: copy.projectExists,
  invalid: copy.invalidProjectName,
  failed: copy.createProjectFailed,
});

/** Names a new project: its folder, its project note and its Obsidian view are created, the projects folder too if needed. */
export function NewProjectForm() {
  const copy = useSharedMessages().projects;
  const { actions, links, open } = useProjectsHost();
  const id = useId();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState<Creating>({ state: 'idle' });

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (creating.state === 'sending' || !name.trim()) return;
    setCreating({ state: 'sending' });
    const outcome = await actions.createProject(name);
    if (outcome.ok) return open(links.project(outcome.name, 'board'));
    setCreating({ state: 'failed', message: whyNotCreated(copy)[outcome.refused] });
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
