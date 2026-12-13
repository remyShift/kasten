import { ProjectBoardPage } from '@/features/projects/ProjectBoardPage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0022)
  const [{ project }, { peek }] = await Promise.all([params, searchParams]);
  return <ProjectBoardPage segment={project} peek={typeof peek === 'string' ? peek : null} />;
}
