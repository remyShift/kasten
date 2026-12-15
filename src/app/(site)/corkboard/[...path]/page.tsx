import { CorkboardPage } from '@/features/corkboard/CorkboardPage';
import { parseScope } from '@/features/corkboard/corkboard-data';
import { isIndexReady } from '@/vault-index/index-service';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  const [{ path }, { by, depth }] = await Promise.all([params, searchParams]);
  return <CorkboardPage segments={path} scope={parseScope(by, depth)} />;
}
