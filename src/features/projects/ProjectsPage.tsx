import { basename } from 'node:path';
import { connection } from 'next/server';
import { projectsOverview } from './projects-data';
import { ProjectsView } from './ProjectsView';
import { SiteProjectsHost } from './SiteProjectsHost';
import { siteSource } from './site-source';

export async function ProjectsPage() {
  await connection();
  const source = siteSource();
  return (
    <SiteProjectsHost vaultName={basename(source.settings.vaultDir)}>
      <ProjectsView overview={await projectsOverview(source)} />
    </SiteProjectsHost>
  );
}
