import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceRadial,
  forceSimulation,
  type SimulationNodeDatum,
} from 'd3-force';

import { CARD } from './card';

export { CARD };

/** Smallest board, so a lone note or a small neighbourhood is not blown up to fill the screen. */
const MIN_BOARD = { width: 960, height: 560 };
const MARGIN = 24;
/** Fixed run length and seed: the same note always gets the same board. */
const TICKS = 300;
const SEED = 1;
/** Rings around the centre: the neighbours of the centre on the first, theirs on the second. */
const RING = 190;

export interface BoardInput {
  nodes: { id: string; distance: number }[];
  links: { source: string; target: string }[];
}

export interface Board {
  width: number;
  height: number;
  positions: Map<string, { x: number; y: number }>;
}

interface Node extends SimulationNodeDatum {
  id: string;
  distance: number;
}

/** A linear congruential generator, the one d3 uses itself: same seed, same sequence. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => (state = (1664525 * state + 1013904223) % 4294967296) / 4294967296;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Lays out a neighbourhood as cards pinned on a board, the centre pinned in the middle. Pure and
 * deterministic: the simulation runs synchronously for a fixed number of ticks from a fixed seed.
 */
export function layoutBoard({ nodes, links }: BoardInput): Board {
  const simNodes: Node[] = nodes.map((n) => (n.distance === 0 ? { ...n, fx: 0, fy: 0 } : { ...n }));
  const simLinks = links.map((l) => ({ ...l }));
  forceSimulation(simNodes)
    .randomSource(seeded(SEED))
    .force(
      'link',
      forceLink<Node, (typeof simLinks)[number]>(simLinks)
        .id((n) => n.id)
        .distance(RING)
        .strength(0.2),
    )
    .force('charge', forceManyBody().strength(-400))
    .force('ring', forceRadial<Node>((n) => n.distance * RING).strength(0.6))
    .force('collide', forceCollide(Math.hypot(CARD.width, CARD.height) / 2 - 4).iterations(4))
    .stop()
    .tick(TICKS);

  let halfWidth = MIN_BOARD.width / 2;
  let halfHeight = MIN_BOARD.height / 2;
  for (const n of simNodes) {
    halfWidth = Math.max(halfWidth, Math.abs(n.x ?? 0) + CARD.width / 2 + MARGIN);
    halfHeight = Math.max(halfHeight, Math.abs(n.y ?? 0) + CARD.height / 2 + MARGIN);
  }
  halfWidth = Math.ceil(halfWidth);
  halfHeight = Math.ceil(halfHeight);

  const positions = new Map<string, { x: number; y: number }>();
  for (const n of simNodes)
    positions.set(n.id, { x: round(halfWidth + (n.x ?? 0)), y: round(halfHeight + (n.y ?? 0)) });
  return { width: halfWidth * 2, height: halfHeight * 2, positions };
}
