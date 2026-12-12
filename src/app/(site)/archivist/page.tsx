import { ArchivistPage } from '@/features/archivist/ArchivistPage';

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const h = Number(first(params.h));
  return (
    <ArchivistPage question={first(params.q)?.trim() || null} historyId={Number.isInteger(h) && h > 0 ? h : null} />
  );
}
