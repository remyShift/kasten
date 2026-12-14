import { PluginTabPage } from '@/features/plugin-tab/PluginTabPage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const { id } = await params;
  return <PluginTabPage id={decodeURIComponent(id)} />;
}
