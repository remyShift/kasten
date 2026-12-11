import { describe, expect, it } from 'vitest';
import { toDrawers } from './drawers';
import { buildGraph } from './graph-builder';

const files = [
  { relativePath: 'Knowledge/Architecture/CQRS.md', mtimeMs: 2, raw: '---\ntags: [ddd]\n---\nSplit reads from writes. See [[Repository]] and [[Missing]].' },
  { relativePath: 'Knowledge/Architecture/Repository.md', mtimeMs: 1, raw: 'Links back to [[CQRS]].' },
];
const drawers = toDrawers([{ label: 'Knowledge', folder: 'Knowledge' }]);

describe('buildGraph', () => {
  const graph = buildGraph(files, drawers);

  it('creates one note per file, without the frontmatter in the body', () => {
    const cqrs = graph.notes.find((n) => n.title === 'CQRS');
    expect(cqrs).toMatchObject({ drawer: 'Knowledge', folder: 'Knowledge/Architecture', mtimeMs: 2, words: 8 });
    expect(cqrs?.body.startsWith('Split')).toBe(true);
  });

  it('keeps resolved and unresolved links', () => {
    expect(graph.links.get('Knowledge/Architecture/CQRS.md')).toEqual([
      { target: 'Repository', targetPath: 'Knowledge/Architecture/Repository.md', embed: false },
      { target: 'Missing', targetPath: null, embed: false },
    ]);
  });
});

describe('buildGraph with relative links', () => {
  it('resolves links relative to the linking note', () => {
    const graph = buildGraph(
      [
        { relativePath: 'A/B/Note.md', raw: '[[../Other]]', mtimeMs: 1 },
        { relativePath: 'A/Other.md', raw: '', mtimeMs: 1 },
      ],
      [],
    );
    expect(graph.links.get('A/B/Note.md')?.[0].targetPath).toBe('A/Other.md');
  });
});

