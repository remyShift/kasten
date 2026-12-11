import { beforeAll, describe, expect, it } from 'vitest';
import { indexVault, type IndexedVault } from '@/testing/temp-vault';
import { searchResults } from './search-results';

let vault: IndexedVault;

beforeAll(async () => {
  vault = await indexVault({ 'K/Blind spots.md': 'Optimizing for writing [[time]] and write.' });
});

describe('searchResults', () => {
  it('returns titles, note links and snippets with the matched terms highlighted, keeping the brackets of the note', () => {
    expect(searchResults(vault.db, 'writ')).toEqual([
      {
        path: 'K/Blind spots.md',
        title: 'Blind spots',
        href: '/notes/K/Blind%20spots',
        snippet: [
          { text: 'Optimizing for ', hit: false },
          { text: 'writing', hit: true },
          { text: ' [[time]] and ', hit: false },
          { text: 'write', hit: true },
          { text: '.', hit: false },
        ],
      },
    ]);
  });

  it('returns nothing for a blank query', () => {
    expect(searchResults(vault.db, '  ')).toEqual([]);
  });
});
