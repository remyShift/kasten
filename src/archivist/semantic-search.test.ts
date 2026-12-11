import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { closeMcpClients, createMcpSemanticSearch, notePathsInText } from './semantic-search';

const notes = ['Knowledge/Architecture/Repository.md', 'Knowledge/Blind spots.md', 'Repository.md', 'Inbox/idea.md'];

describe('notePathsInText', () => {
  it('finds note paths mentioned in any text, in order of first appearance, once each', () => {
    const text = 'see `vault/Knowledge/Blind spots.md` then (Knowledge/Architecture/Repository.md) and Knowledge/Blind spots.md';
    expect(notePathsInText(text, notes)).toEqual(['Knowledge/Blind spots.md', 'Knowledge/Architecture/Repository.md']);
  });

  it('does not match a path that is only the tail of another path', () => {
    expect(notePathsInText('vault/Knowledge/Architecture/Repository.md', notes)).toEqual(['Knowledge/Architecture/Repository.md']);
  });

  it('matches composed and decomposed Unicode alike', () => {
    expect(notePathsInText('Notes/Café.md'.normalize('NFD'), ['Notes/Café.md'])).toEqual(['Notes/Café.md']);
  });
});

describe('createMcpSemanticSearch', () => {
  afterAll(() => closeMcpClients());

  it('asks the configured MCP tool and returns the notes it mentions', async () => {
    const server = fileURLToPath(new URL('../../test/fixtures/mcp/fake-search-server.mjs', import.meta.url));
    const search = createMcpSemanticSearch({ command: process.execPath, args: [server], tool: 'search' }, () => notes);
    expect(await search.search('aggregates', 5)).toEqual(['Knowledge/Architecture/Repository.md', 'Knowledge/Blind spots.md']);
  }, 20_000);
});
