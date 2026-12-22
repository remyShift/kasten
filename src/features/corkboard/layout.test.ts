import { describe, expect, it } from 'vitest';
import { CARD, CARD_LAYOUT_MAX, layoutBoard, layoutInSteps, type Board, type BoardInput } from './layout';

function star(around: number, second = 0): BoardInput {
  const nodes = [{ id: 'centre', distance: 0 }];
  const links: { source: string; target: string }[] = [];
  for (let i = 0; i < around; i++) {
    nodes.push({ id: `n${i}`, distance: 1 });
    links.push({ source: 'centre', target: `n${i}` });
  }
  for (let i = 0; i < second; i++) {
    nodes.push({ id: `m${i}`, distance: 2 });
    links.push({ source: `n${i % around}`, target: `m${i}` });
  }
  return { nodes, links };
}

function overlap(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const w = Math.max(0, CARD.width - Math.abs(a.x - b.x));
  const h = Math.max(0, CARD.height - Math.abs(a.y - b.y));
  return (w * h) / (CARD.width * CARD.height);
}

describe('layoutBoard', () => {
  it('gives the same layout for the same input', () => {
    expect(layoutBoard(star(12, 8))).toEqual(layoutBoard(star(12, 8)));
  });

  it('pins the centre in the middle of the board', () => {
    const board = layoutBoard(star(12, 8));
    expect(board.positions.get('centre')).toEqual({ x: board.width / 2, y: board.height / 2 });
  });

  it('keeps cards from covering each other', () => {
    for (const input of [star(3), star(12, 8), star(25, 14)]) {
      const points = [...layoutBoard(input).positions.values()];
      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) expect(overlap(points[i]!, points[j]!)).toBeLessThan(0.1);
      }
    }
  });

  it('fits every card inside the board', () => {
    for (const input of [star(0), star(3), star(25, 14)]) {
      const board = layoutBoard(input);
      for (const { x, y } of board.positions.values()) {
        expect(x - CARD.width / 2).toBeGreaterThanOrEqual(0);
        expect(y - CARD.height / 2).toBeGreaterThanOrEqual(0);
        expect(x + CARD.width / 2).toBeLessThanOrEqual(board.width);
        expect(y + CARD.height / 2).toBeLessThanOrEqual(board.height);
      }
    }
  });

  it('puts a lone note alone in the middle of a board of the minimum size', () => {
    const board = layoutBoard(star(0));
    expect(board.positions.size).toBe(1);
    expect(board.width).toBeGreaterThan(CARD.width);
  });
});

function pairs<T>(items: T[]): [T, T][] {
  return items.flatMap((one, at) => items.slice(at + 1).map((other): [T, T] => [one, other]));
}

/** Notes of a folder: no centre, no distance, each linked to the next and to the first. */
function folder(count: number): BoardInput {
  const nodes = Array.from({ length: count }, (_, at) => ({ id: `f${String(at).padStart(4, '0')}`, distance: null }));
  const links = nodes.slice(1).flatMap((node, before) => [
    { source: node.id, target: nodes[before]!.id },
    { source: node.id, target: nodes[0]!.id },
  ]);
  return { nodes, links };
}

describe('a board of a folder', () => {
  it('lays its cards out without overlap, around the middle', () => {
    const board = layoutBoard(folder(12));
    for (const [one, other] of pairs([...board.positions.values()])) expect(overlap(one, other)).toBeLessThan(0.1);
    expect(board.spacing).toBeGreaterThanOrEqual(CARD.width);
  });

  it('does not depend on the order the notes come in', () => {
    const input = folder(12);
    expect(layoutBoard({ ...input, nodes: input.nodes.toReversed() })).toEqual(layoutBoard(input));
  });
});

describe('a board too large for cards', () => {
  const large = folder(CARD_LAYOUT_MAX + 60);

  it('lays its notes out as pins, much closer than cards, every one inside the board', () => {
    const board = layoutBoard(large);
    expect(board.spacing).toBeLessThan(CARD.width / 2);
    expect(board.positions.size).toBe(large.nodes.length);
    for (const { x, y } of board.positions.values()) {
      expect(x).toBeGreaterThan(0);
      expect(y).toBeGreaterThan(0);
      expect(x).toBeLessThan(board.width);
      expect(y).toBeLessThan(board.height);
    }
  });

  it('keeps pins apart', () => {
    const distances = pairs([...layoutBoard(large).positions.values()]).map(([one, other]) =>
      Math.hypot(one.x - other.x, one.y - other.y),
    );
    expect(Math.min(...distances)).toBeGreaterThan(2);
  });

  it('measures how close its pins stand: a quarter of them within the spacing of their nearest neighbour', () => {
    const board = layoutBoard(large);
    const points = [...board.positions.values()];
    const nearest = points.map((one) =>
      Math.min(...points.filter((other) => other !== one).map((other) => Math.hypot(one.x - other.x, one.y - other.y))),
    );
    const within = nearest.filter((gap) => gap <= board.spacing).length / points.length;
    expect(within).toBeGreaterThanOrEqual(0.25);
    expect(within).toBeLessThan(0.3);
  });

  it('is the same board whatever order its notes and links come in', () => {
    const reordered = {
      nodes: large.nodes.toReversed(),
      links: large.links.toReversed().map((link) => ({ source: link.target, target: link.source })),
    };
    expect(layoutBoard(reordered)).toEqual(layoutBoard(large));
  });
});

/** Runs a layout to its end, one step at a time, and counts the steps. */
function advanced(input: BoardInput): { board: Board; steps: number } {
  const layout = layoutInSteps(input);
  let steps = 1;
  let step = layout.next();
  while (!step.done) {
    steps += 1;
    step = layout.next();
  }
  return { board: step.value, steps };
}

describe('a board laid out in steps', () => {
  const large = folder(CARD_LAYOUT_MAX + 60);
  const boards = { 'cards around a centre': star(12, 8), 'cards of a folder': folder(12), pins: large };

  it.each(Object.entries(boards))('is the board laid out at once: %s', (_, input) => {
    expect(advanced(input).board).toEqual(layoutBoard(input));
  });

  it('hands back to its caller often enough to share a long layout between frames', () => {
    expect(advanced(large).steps).toBeGreaterThan(100);
  });

  it('can be left halfway without changing the next one', () => {
    const left = layoutInSteps(large);
    left.next();
    left.next();
    expect(advanced(large).board).toEqual(layoutBoard(large));
  });

  it('can be advanced in turn with another without either changing', () => {
    const [one, other] = [layoutInSteps(large), layoutInSteps(large)];
    one.next();
    let step = one.next();
    while (!step.done) {
      other.next();
      step = one.next();
    }
    expect(step.value).toEqual(layoutBoard(large));
  });
});
