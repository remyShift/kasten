import { searchResults } from '@/features/search/search-results';
import { getIndex } from '@/vault-index/index-service';

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q') ?? '';
  return Response.json(searchResults(getIndex().db, query));
}
