import { ProjectBoard } from './ProjectBoard';
import { SiteProject, type ProjectRoute } from './SiteProject';

export function ProjectBoardPage(route: ProjectRoute) {
  return <SiteProject route={route} draw={(page) => <ProjectBoard {...page} />} />;
}
