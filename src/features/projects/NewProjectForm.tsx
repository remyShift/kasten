'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';

type Creating = { state: 'idle' } | { state: 'sending' } | { state: 'failed'; status: number | null };

/** Names a new project: its folder, its project note and its Obsidian view are created, the projects folder too if needed. */
export function NewProjectForm() {
  const t = useMessages().projects;
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState<Creating>({ state: 'idle' });

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (creating.state === 'sending' || !name.trim()) return;
    setCreating({ state: 'sending' });
    const response = await fetch('/api/projects', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => null);
    if (response?.status === 201) {
      const { href } = (await response.json()) as { href: string };
      router.push(href);
    } else {
      setCreating({ state: 'failed', status: response?.status ?? null });
    }
  }

  const failed = creating.state === 'failed' ? creating.status : undefined;
  return (
    <form className="flex flex-col gap-2" onSubmit={create}>
      <label className="eyebrow font-grotesk text-12 tracking-widest" htmlFor={id}>
        {t.newProject}
      </label>
      <div className="flex flex-wrap items-center gap-2.5">
        <input id={id} aria-label={t.projectName} placeholder={t.projectName} className="field max-w-80 bg-card text-16" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={creating.state === 'sending' || !name.trim()}>
          {t.createProject}
        </button>
      </div>
      {creating.state === 'failed' && (
        <p role="alert" className="text-14">
          {failed === 409 ? t.projectExists : failed === 400 ? t.invalidProjectName : t.createProjectFailed}
        </p>
      )}
    </form>
  );
}
