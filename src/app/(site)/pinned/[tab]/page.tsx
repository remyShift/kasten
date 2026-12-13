import { PinnedPage } from '@/features/pinned/PinnedPage';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ tab: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const [{ tab }, { view }] = await Promise.all([params, searchParams]);
  return <PinnedPage slug={tab} view={view} />;
}
