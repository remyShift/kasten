import { TimelinePage } from '@/features/projects/TimelinePage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ project: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const [{ project }, { peek }] = await Promise.all([params, searchParams]);
  return <TimelinePage segment={project} peek={typeof peek === 'string' ? peek : null} />;
}
