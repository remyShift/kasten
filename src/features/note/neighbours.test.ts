import { describe, expect, it, vi } from 'vitest';
import type { SemanticSearch } from '@/archivist/semantic-search';
import { findNeighbours } from './neighbours';

const note = { path: 'K/CQRS.md', title: 'CQRS', body: 'Split reads from writes. '.repeat(100) };

describe('findNeighbours', () => {
  it('keeps notes close in meaning that are not already linked, up to the limit', async () => {
    const search: SemanticSearch = { search: vi.fn(async () => ['K/CQRS.md', 'K/Repository.md', 'K/Blind spots.md', 'K/DTO.md', 'K/Coder.md']) };
    const found = await findNeighbours(search, note, new Set(['K/Repository.md']), 2);
    expect(found).toEqual(['K/Blind spots.md', 'K/DTO.md']);
  });

  it('queries with the title and the beginning of the body only', async () => {
    const search = { search: vi.fn(async () => []) };
    await findNeighbours(search, note, new Set(), 3);
    const [query, limit] = search.search.mock.calls[0] as unknown as [string, number];
    expect(query.startsWith('CQRS\n')).toBe(true);
    expect(query.length).toBeLessThanOrEqual(605);
    expect(limit).toBeGreaterThan(3);
  });

  it('returns nothing when the search fails, so the note page still renders', async () => {
    const search: SemanticSearch = { search: async () => Promise.reject(new Error('server down')) };
    expect(await findNeighbours(search, note, new Set(), 3)).toEqual([]);
  });
});
