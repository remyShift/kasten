import { basename } from 'node:path';
import { connection } from 'next/server';
import { vaultDatesOf } from '@/vault-index/date-format';
import { getIndex } from '@/vault-index/index-service';
import { projectsOverview } from './projects-data';
import { ProjectsView } from './ProjectsView';
import { SiteProjectsHost } from './SiteProjectsHost';
import { siteSource } from './site-source';

export async function ProjectsPage() {
  await connection();
  const source = siteSource();
  return (
    <SiteProjectsHost
      vaultName={basename(source.settings.vaultDir)}
      dateNotation={vaultDatesOf(source.settings, getIndex().dateFormat)}
    >
      <ProjectsView overview={await projectsOverview(source)} />
    </SiteProjectsHost>
  );
}
