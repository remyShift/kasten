import { DrawerPage } from '@/features/drawer/DrawerPage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ folder?: string[] }> }) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0022)
  const { folder } = await params;
  return <DrawerPage segments={folder} />;
}
