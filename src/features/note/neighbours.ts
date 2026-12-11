import type { SemanticSearch } from '@/archivist/semantic-search';

const QUERY_BODY_LENGTH = 600;

/**
 * Notes close in meaning to this one with no link between them: semantic search on the title
 * and the beginning of the body, minus the note itself and the notes it is already linked with.
 */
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
