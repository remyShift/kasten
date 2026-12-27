import { DrawerPage } from '@/features/drawer/DrawerPage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ folder?: string[] }> }) {
  if (!isIndexReady()) return null;
  const { folder } = await params;
  return <DrawerPage segments={folder} />;
}
