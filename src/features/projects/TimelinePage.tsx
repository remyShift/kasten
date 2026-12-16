import { ProjectTimeline } from './ProjectTimeline';
import { SiteProject, type ProjectRoute } from './SiteProject';
import { timelineToday } from './timeline';

export function TimelinePage(route: ProjectRoute) {
  return (
    <SiteProject
      route={route}
      draw={(page, settings) => (
        <ProjectTimeline {...page} dates={settings.projects.timeline} today={timelineToday()} />
      )}
    />
  );
}
