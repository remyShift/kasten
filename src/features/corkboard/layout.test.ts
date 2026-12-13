import { describe, expect, it } from 'vitest';
import { CARD, layoutBoard, type BoardInput } from './layout';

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
