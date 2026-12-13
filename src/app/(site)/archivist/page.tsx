import { ArchivistPage } from '@/features/archivist/ArchivistPage';
import { isIndexReady } from '@/vault-index/index-service';

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const params = await searchParams;
  const h = Number(first(params.h));
  return (
    <ArchivistPage question={first(params.q)?.trim() || null} historyId={Number.isInteger(h) && h > 0 ? h : null} />
  );
}
