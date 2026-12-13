import { connection } from 'next/server';
import { getMessages } from '@/shared/i18n/server';
import { getIndex } from '@/vault-index/index-service';
import { projectsOverview } from './projects-data';
import { ProjectsView } from './ProjectsView';

export async function ProjectsPage() {
  const messages = await getMessages();
  await connection();
  const { db, settings } = getIndex();
  return (
    <main className="mx-auto max-w-page px-gutter pt-6 pb-16">
      <h1 className="font-grotesk text-32 font-bold tracking-tight">{messages.projects.title}</h1>
      <p className="mt-1 text-15 text-muted">{messages.projects.subtitle}</p>
      <ProjectsView messages={messages} overview={await projectsOverview(db, settings)} />
    </main>
  );
}
