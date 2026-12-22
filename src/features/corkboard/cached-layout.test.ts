import { describe, expect, it } from 'vitest';
import { cachedLayout } from './cached-layout';
import { layoutBoard, type BoardInput } from './layout';

/** A folder's notes, each linked to the next: enough of them to be laid out as pins. */
const NOTES = 100;
const nodes = Array.from({ length: NOTES }, (_, at) => ({ id: `Note ${at}`, distance: null }));
const board: BoardInput = {
  nodes,
  links: nodes.slice(1).map((node, before) => ({ source: node.id, target: nodes[before]!.id })),
};

describe('cachedLayout', () => {
  it('is the same board, from the cache, whatever order its notes and links come in', () => {
    const first = cachedLayout(board);
    const reordered = {
      nodes: board.nodes.toReversed(),
      links: board.links.toReversed().map((link) => ({ source: link.target, target: link.source })),
    };
    expect(first).toEqual(layoutBoard(board));
    expect(cachedLayout(reordered)).toBe(first);
  });

  it('is laid out once for the same notes and links, and again when a link changes', () => {
    const first = cachedLayout(board);
    expect(cachedLayout({ nodes: [...board.nodes], links: [...board.links] })).toBe(first);
    expect(cachedLayout({ ...board, links: board.links.slice(1) })).not.toBe(first);
  });
});
