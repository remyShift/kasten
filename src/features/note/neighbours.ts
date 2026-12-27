import type { SemanticSearch } from '@/archivist/semantic-search';

const QUERY_BODY_LENGTH = 600;

export async function findNeighbours(
  search: SemanticSearch,
  note: { path: string; title: string; body: string },
  linked: Set<string>,
  limit: number,
): Promise<string[]> {
  const query = `${note.title}\n${note.body.trim().slice(0, QUERY_BODY_LENGTH)}`;
  try {
    const found = await search.search(query, limit + linked.size + 1);
    return found.filter((path) => path !== note.path && !linked.has(path)).slice(0, limit);
  } catch {
    return [];
  }
}
