import { PluginTabPage } from '@/features/plugin-tab/PluginTabPage';
import { decodeSegments } from '@/shared/routes';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!isIndexReady()) return null;
  const { id } = await params;
  return <PluginTabPage id={decodeSegments([id])} />;
}
