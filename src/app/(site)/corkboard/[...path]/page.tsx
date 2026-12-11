import { CorkboardPage } from '@/features/corkboard/CorkboardPage';
import { parseDepth } from '@/features/corkboard/corkboard-data';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ path }, { depth }] = await Promise.all([params, searchParams]);
  return <CorkboardPage segments={path} depth={parseDepth(depth)} />;
}
