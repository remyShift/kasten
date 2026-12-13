import { describe, expect, it, vi } from 'vitest';
import type { SemanticSearch } from '@/archivist/semantic-search';
import { findNeighbours } from './neighbours';

const note = {
  path: 'K/CQRS.md',
  title: 'CQRS',
  body: `Split reads from writes. ${'More words. '.repeat(200)}The very end.`,
};

/** A semantic search that, like the real one, returns at most the number of results asked for. */
const searchOver = (ranked: string[]) => ({
  search: vi.fn(async (_query: string, limit: number) => ranked.slice(0, limit)),
});

describe('findNeighbours', () => {
  it('keeps notes close in meaning that are not the note itself nor already linked, up to the limit', async () => {
    const search = searchOver(['K/CQRS.md', 'K/Repository.md', 'K/Blind spots.md', 'K/DTO.md', 'K/Coder.md']);
    expect(await findNeighbours(search, note, new Set(['K/Repository.md']), 2)).toEqual([
      'K/Blind spots.md',
      'K/DTO.md',
    ]);
  });

  it('searches with the title and the beginning of the body, not the whole note', async () => {
    const search = searchOver([]);
    await findNeighbours(search, note, new Set(), 3);
    const [query] = search.search.mock.calls[0]!;
    expect(query).toMatch(/^CQRS\nSplit reads from writes\./);
    expect(query).not.toContain('The very end.');
  });

  it('returns nothing when the search fails, so the note page still renders', async () => {
    const search: SemanticSearch = { search: async () => Promise.reject(new Error('server down')) };
    expect(await findNeighbours(search, note, new Set(), 3)).toEqual([]);
  });
});
