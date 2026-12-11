import Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildGraph } from '@/vault-index/graph-builder';
import { applyGraphSchema, replaceGraph } from '@/vault-index/graph-store';
import { HIT_END, HIT_START } from '@/vault-index/graph-queries';
import { searchResults, snippetParts } from './search-results';

const db = new Database(':memory:');

beforeAll(() => {
  applyGraphSchema(db);
  replaceGraph(db, buildGraph([{ relativePath: 'K/Blind spots.md', raw: 'Optimizing for writing time.', mtimeMs: 1 }], []));
});

describe('snippetParts', () => {
  it('splits a snippet into plain text and matched terms, keeping real brackets', () => {
    const s = `for ${HIT_START}writing${HIT_END} [[time]] and ${HIT_START}write${HIT_END}`;
    expect(snippetParts(s)).toEqual([
      { text: 'for ', hit: false },
      { text: 'writing', hit: true },
      { text: ' [[time]] and ', hit: false },
      { text: 'write', hit: true },
    ]);
  });
});

describe('searchResults', () => {
  it('returns titles, note links and highlighted snippets', () => {
    expect(searchResults(db, 'writ')).toEqual([
      {
        path: 'K/Blind spots.md',
        title: 'Blind spots',
        href: '/notes/K/Blind%20spots',
        snippet: [
          { text: 'Optimizing for ', hit: false },
          { text: 'writing', hit: true },
          { text: ' time.', hit: false },
        ],
      },
    ]);
  });

  it('returns nothing for a blank query', () => {
    expect(searchResults(db, '  ')).toEqual([]);
  });
});
