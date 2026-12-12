import { PinnedPage } from '@/features/pinned/PinnedPage';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ tab: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ tab }, { view }] = await Promise.all([params, searchParams]);
  return <PinnedPage slug={tab} view={view} />;
}
