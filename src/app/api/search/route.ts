import { searchResults } from '@/features/search/search-results';
import { getIndex } from '@/vault-index/index-service';
import { vaultNotOpen } from '../vault-guard';

export async function GET(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const query = new URL(request.url).searchParams.get('q') ?? '';
  return Response.json(searchResults(getIndex().db, query));
}
