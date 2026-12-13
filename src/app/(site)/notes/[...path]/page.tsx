import { NotePage } from '@/features/note/NotePage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ path: string[] }> }) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const { path } = await params;
  return <NotePage segments={path} />;
}
