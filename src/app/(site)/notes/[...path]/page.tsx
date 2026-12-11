import { NotePage } from '@/features/note/NotePage';

export default async function Page({ params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  return <NotePage segments={path} />;
}
