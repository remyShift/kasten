import { PluginTabPage } from '@/features/plugin-tab/PluginTabPage';
import { decodeSegments } from '@/shared/routes';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const { id } = await params;
  // The router may give the segment encoded or already decoded: a bare decodeURIComponent throws on a lone `%`.
  return <PluginTabPage id={decodeSegments([id])} />;
}
