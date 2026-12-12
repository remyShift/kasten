import { ProjectBoardPage } from '@/features/projects/ProjectBoardPage';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ project }, { peek }] = await Promise.all([params, searchParams]);
  return <ProjectBoardPage segment={project} peek={typeof peek === 'string' ? peek : null} />;
}
