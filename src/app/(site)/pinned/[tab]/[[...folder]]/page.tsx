import { PinnedPage } from '@/features/pinned/PinnedPage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ tab: string; folder?: string[] }> }) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const { tab, folder } = await params;
  return <PinnedPage slug={tab} segments={folder} />;
}
