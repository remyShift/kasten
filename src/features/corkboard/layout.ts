import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceRadial,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationNodeDatum,
} from 'd3-force';
import { CARD, CARD_LAYOUT_MAX } from './card';

export { CARD, CARD_LAYOUT_MAX };

/** Smallest board, so a lone note or a small neighbourhood is not blown up to fill the screen. */
const MIN_BOARD = { width: 960, height: 560 };
const MARGIN = 24;
/** The middle of a length, as a share of it: a card or a board is centred on it. */
const MIDDLE = 0.5;
/** Fixed seed: the same notes always get the same board. */
const SEED = 1;
/** d3's own linear congruential generator: same seed, same sequence. */
const LCG = { multiplier: 1664525, increment: 1013904223, modulus: 4294967296 };
/** Positions are sent to the page to a tenth of a unit. */
const PRECISION = 10;

/** Two cards may overlap by this much at their corners, in board units. */
const CARD_OVERLAP = 8;
/** Cards: rings around the centre, the neighbours of the centre on the first, theirs on the second. */
const CARDS = {
  ring: 190,
  /** Two cards never come closer than this, centre to centre: the card's diagonal, a little overlap allowed. */
  spacing: Math.hypot(CARD.width, CARD.height) - CARD_OVERLAP,
  ticks: 300,
  linkStrength: 0.2,
  charge: -400,
  ringStrength: 0.6,
  /** Pulls the notes of a folder, which have no ring, towards the middle. */
  gravity: 0.1,
  collideIterations: 4,
};
/** Pins: a string's length apart, cooled in half d3's ticks, which dominate a large board's request (ADR 0034). */
const PINS = { spacing: 36, ticks: 150, linkStrength: 0.5, charge: -60, gravity: 0.05 };
/**
 * Pins crowd at the heart of a board, far closer than a string's length: cards wait until three
 * notes in four stand at least this far from their nearest neighbour.
 */
const CLOSE_SHARE = 0.25;

export interface BoardInput {
  /** `distance` from the centre in links, or null when the board is a folder's. */
  nodes: { id: string; distance: number | null }[];
  links: { source: string; target: string }[];
}

export interface Board {
  width: number;
  height: number;
  /** How far apart neighbouring notes sit, in board units: the page draws cards only once they fit. */
  spacing: number;
  positions: Map<string, { x: number; y: number }>;
}

type Point = { x: number; y: number };

interface Node extends SimulationNodeDatum {
  id: string;
  distance: number | null;
}

/**
 * Lays out notes as cards pinned on a board, or as pins past `CARD_LAYOUT_MAX` notes; on a board of
 * links the centre is pinned in the middle. Pure and deterministic: the simulation runs synchronously
 * for a fixed number of ticks from a fixed seed, over the notes and links in a fixed order.
 */
export function layoutBoard(input: BoardInput): Board {
  const layout = layoutInSteps(input);
  let step = layout.next();
  while (!step.done) step = layout.next();
  return step.value;
}

/**
 * The same layout, a few milliseconds at a time: a caller that shares its thread with an interface asks for
 * the next step when it has the time, and drops the layout by asking no more (ADR 0043).
 */
export function* layoutInSteps(input: BoardInput): Generator<undefined, Board, undefined> {
  const { nodes, links } = canonical(input);
  const simNodes: Node[] = nodes.map((node) => (node.distance === 0 ? { ...node, fx: 0, fy: 0 } : { ...node }));
  const simLinks = links.map((link) => ({ ...link }));
  const simulation = forceSimulation(simNodes).randomSource(seeded(SEED)).stop();
  const strings = forceLink<Node, (typeof simLinks)[number]>(simLinks).id((node) => node.id);
  if (nodes.length <= CARD_LAYOUT_MAX) {
    arrangeCards(simulation.force('link', strings.distance(CARDS.ring).strength(CARDS.linkStrength)), simNodes);
    yield* ticks(simulation, CARDS.ticks);
    return framed(simNodes, CARD, CARDS.spacing);
  }
  arrangePins(simulation.force('link', strings.distance(PINS.spacing).strength(PINS.linkStrength)));
  yield* ticks(simulation, PINS.ticks);
  const board = framed(simNodes, { width: 0, height: 0 }, PINS.spacing);
  return { ...board, spacing: closeSpacing([...board.positions.values()]) };
}

function* ticks(simulation: Simulation<Node, undefined>, count: number): Generator<undefined, void, undefined> {
  for (let tick = 0; tick < count; tick++) {
    yield;
    simulation.tick();
  }
  yield;
}

/**
 * The notes in the order of their paths, each string from the lesser path to the other, strings in
 * that order too: the same board whichever note is its centre, so a recentre finds it in the cache.
 */
export function canonical({ nodes, links }: BoardInput): BoardInput {
  const strings = links.map(({ source, target }) =>
    compare(source, target) <= 0 ? { source, target } : { source: target, target: source },
  );
  return {
    nodes: nodes.toSorted((left, right) => compare(left.id, right.id)),
    links: strings.toSorted((left, right) => compare(left.source, right.source) || compare(left.target, right.target)),
  };
}

function arrangeCards(simulation: Simulation<Node, undefined>, nodes: Node[]): void {
  simulation.force('charge', forceManyBody().strength(CARDS.charge));
  if (nodes.every((node) => node.distance !== null))
    simulation.force(
      'ring',
      forceRadial<Node>((node) => (node.distance ?? 0) * CARDS.ring).strength(CARDS.ringStrength),
    );
  else simulation.force('x', forceX(0).strength(CARDS.gravity)).force('y', forceY(0).strength(CARDS.gravity));
  simulation.force('collide', forceCollide(CARDS.spacing * MIDDLE).iterations(CARDS.collideIterations));
}

function arrangePins(simulation: Simulation<Node, undefined>): void {
  simulation
    // Cools in PINS.ticks ticks instead of d3's 300, down to the same final heat.
    .alphaDecay(1 - Math.pow(simulation.alphaMin(), 1 / PINS.ticks))
    .force('charge', forceManyBody().strength(PINS.charge))
    .force('x', forceX(0).strength(PINS.gravity))
    .force('y', forceY(0).strength(PINS.gravity));
}

/** Moves the notes onto a board that holds them all, its origin at the top left. */
function framed(nodes: Node[], item: { width: number; height: number }, spacing: number): Board {
  const reach = (offset: number, size: number) => Math.abs(offset) + size * MIDDLE + (size ? MARGIN : spacing);
  const halfWidth = Math.ceil(
    Math.max(MIN_BOARD.width * MIDDLE, ...nodes.map((node) => reach(node.x ?? 0, item.width))),
  );
  const halfHeight = Math.ceil(
    Math.max(MIN_BOARD.height * MIDDLE, ...nodes.map((node) => reach(node.y ?? 0, item.height))),
  );
  const positions = new Map<string, { x: number; y: number }>();
  for (const node of nodes)
    positions.set(node.id, { x: round(halfWidth + (node.x ?? 0)), y: round(halfHeight + (node.y ?? 0)) });
  return { width: halfWidth / MIDDLE, height: halfHeight / MIDDLE, spacing, positions };
}

/** The distance to its nearest neighbour that a share `CLOSE_SHARE` of the notes stand within. */
function closeSpacing(nodes: Point[]): number {
  const sideways = nodes.toSorted((left, right) => left.x - right.x);
  const sorted = sideways.map(nearestTo).toSorted((left, right) => left - right);
  return round(sorted[Math.floor(sorted.length * CLOSE_SHARE)] ?? PINS.spacing);
}

/** Looks to each side of a note, among notes sorted from left to right, no further than the nearest one found. */
function nearestTo(node: Point, at: number, sideways: Point[]): number {
  let nearest = Infinity;
  for (const side of [-1, 1]) {
    let next = at + side;
    let other = sideways[next];
    while (other && Math.abs(other.x - node.x) < nearest) {
      nearest = Math.min(nearest, distance(node, other));
      next += side;
      other = sideways[next];
    }
  }
  return nearest;
}

function distance(one: Point, other: Point): number {
  return Math.hypot(one.x - other.x, one.y - other.y);
}

function seeded(seed: number): () => number {
  let state = seed;
  return () => (state = (LCG.multiplier * state + LCG.increment) % LCG.modulus) / LCG.modulus;
}

function compare(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

const round = (value: number) => Math.round(value * PRECISION) / PRECISION;
