import { PinnedPage } from '@/features/pinned/PinnedPage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({ params }: { params: Promise<{ tab: string; folder?: string[] }> }) {
  if (!isIndexReady()) return null;
  const { tab, folder } = await params;
  return <PinnedPage slug={tab} segments={folder} />;
}
