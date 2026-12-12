import { TimelinePage } from '@/features/projects/TimelinePage';

export default async function Page({ params }: { params: Promise<{ project: string }> }) {
  const { project } = await params;
  return <TimelinePage segment={project} />;
}
