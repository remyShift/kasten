import { searchResults } from '@/features/search/search-results';
import { MAX_SEARCH_LENGTH } from '@/shared/limits';
import { getIndex } from '@/vault-index/index-service';
import { vaultNotOpen } from '../vault-guard';

export async function GET(request: Request) {
  const notOpen = vaultNotOpen();
  if (notOpen) return notOpen;
  const query = new URL(request.url).searchParams.get('q') ?? '';
  if (query.length > MAX_SEARCH_LENGTH) return Response.json({ error: 'query too long' }, { status: 400 });
  return Response.json(searchResults(getIndex().db, query));
}
