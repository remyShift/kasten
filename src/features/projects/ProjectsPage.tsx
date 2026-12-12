import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { getIndex } from '@/vault-index/index-service';
import { projectsOverview } from './projects-data';
import { ProjectsView } from './ProjectsView';

export async function ProjectsPage() {
  const t = await getMessages();
  await connection();
  const { db, settings } = getIndex();
  return (
    <main className="mx-auto max-w-page px-gutter pt-6 pb-16">
      <h1 className="font-grotesk text-32 font-bold tracking-tight">{t.projects.title}</h1>
      <p className="mt-1 text-15 text-muted">{t.projects.subtitle}</p>
      <ProjectsView t={t} overview={projectsOverview(db, settings)} />
    </main>
  );
}
