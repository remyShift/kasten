import { createHash } from 'node:crypto';
import { canonical, layoutBoard, type Board, type BoardInput } from './layout';

/** Boards kept laid out, the most recently asked for last. */
const CACHED_BOARDS = 8;

const cache = new Map<string, Board>();

/**
 * Lays out a board once per set of notes and links: a large board takes seconds to lay out, and
 * its layout only changes when its notes or links do.
 */
export function cachedLayout(input: BoardInput): Board {
  const key = signature(canonical(input));
  const board = cache.get(key) ?? layoutBoard(input);
  cache.delete(key);
  cache.set(key, board);
  for (const old of cache.keys()) {
    if (cache.size <= CACHED_BOARDS) break;
    cache.delete(old);
  }
  return board;
}

function signature({ nodes, links }: BoardInput): string {
  const hash = createHash('sha1');
  for (const node of nodes) hash.update(`${node.id}\0${node.distance ?? ''}\n`);
  hash.update('\u0001');
  for (const link of links) hash.update(`${link.source}\0${link.target}\n`);
  return hash.digest('hex');
}
