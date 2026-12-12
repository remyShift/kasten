import { ProjectBoardPage } from '@/features/projects/ProjectBoardPage';

export default async function Page({ params }: { params: Promise<{ project: string }> }) {
  const { project } = await params;
  return <ProjectBoardPage segment={project} />;
}
