import { describe, expect, it } from 'vitest';
import { CARD } from './card';
import {
  cardScale,
  detailAt,
  fitView,
  inView,
  onBoard,
  panBy,
  pinScale,
  toBoard,
  viewBox,
  wheelFactor,
  zoomAt,
  zoomRange,
} from './viewport';

const screen = { width: 1000, height: 500 };
const board = { width: 4000, height: 1000 };

describe('fitting the board to the screen', () => {
  it('shows the whole board, centred, at the scale of its tighter side', () => {
    expect(fitView(board, screen)).toEqual({ cx: 2000, cy: 500, scale: 0.25 });
    expect(fitView({ width: 1000, height: 2000 }, screen)).toEqual({ cx: 500, cy: 1000, scale: 0.25 });
  });

  it('never blows a small board up past its own size', () => {
    expect(fitView({ width: 400, height: 200 }, screen).scale).toBe(1);
  });

  it('the view box covers the screen, centred on the view', () => {
    expect(viewBox({ cx: 2000, cy: 500, scale: 0.25 }, screen)).toEqual({ x: 0, y: -500, width: 4000, height: 2000 });
    expect(viewBox({ cx: 100, cy: 50, scale: 2 }, screen)).toEqual({ x: -150, y: -75, width: 500, height: 250 });
  });
});

describe('zooming', () => {
  const range = { min: 0.1, max: 4 };

  it('keeps the point under the cursor in place', () => {
    const view = { cx: 2000, cy: 500, scale: 0.25 };
    const anchor = { x: 3000, y: 800 };
    const zoomed = zoomAt(view, { factor: 2, anchor }, range);
    expect(zoomed.scale).toBe(0.5);
    const before = viewBox(view, screen);
    const after = viewBox(zoomed, screen);
    expect((anchor.x - before.x) / before.width).toBeCloseTo((anchor.x - after.x) / after.width);
    expect((anchor.y - before.y) / before.height).toBeCloseTo((anchor.y - after.y) / after.height);
  });

  it('stops at the ends of its range, without moving past them', () => {
    const view = { cx: 10, cy: 10, scale: 3 };
    expect(zoomAt(view, { factor: 10, anchor: { x: 0, y: 0 } }, range).scale).toBe(4);
    expect(zoomAt({ ...view, scale: 4 }, { factor: 2, anchor: { x: 0, y: 0 } }, range)).toEqual({ ...view, scale: 4 });
    expect(zoomAt(view, { factor: 0.001, anchor: { x: 0, y: 0 } }, range).scale).toBe(0.1);
  });

  it('reaches from half the fitted board to close enough for cards to stand apart', () => {
    const pins = zoomRange(board, screen, 36);
    expect(pins.min).toBe(0.125);
    expect(36 * pins.max).toBeGreaterThan(CARD.width);
    const cards = zoomRange({ width: 960, height: 560 }, screen, 180);
    expect(cards.max).toBe(2);
  });

  it('turns a wheel turn into a factor, faster for a pinch, the same back and forth', () => {
    expect(wheelFactor({ deltaY: -100, deltaMode: 0, ctrlKey: false })).toBeGreaterThan(1);
    expect(wheelFactor({ deltaY: 100, deltaMode: 0, ctrlKey: false })).toBeLessThan(1);
    expect(
      wheelFactor({ deltaY: 100, deltaMode: 0, ctrlKey: false }) *
        wheelFactor({ deltaY: -100, deltaMode: 0, ctrlKey: false }),
    ).toBeCloseTo(1);
    expect(wheelFactor({ deltaY: -10, deltaMode: 0, ctrlKey: true })).toBeGreaterThan(
      wheelFactor({ deltaY: -10, deltaMode: 0, ctrlKey: false }),
    );
    expect(wheelFactor({ deltaY: -3, deltaMode: 1, ctrlKey: false })).toBeGreaterThan(
      wheelFactor({ deltaY: -3, deltaMode: 0, ctrlKey: false }),
    );
  });
});

describe('panning', () => {
  it('moves the board with the pointer, by screen pixels', () => {
    expect(panBy({ cx: 2000, cy: 500, scale: 0.5 }, { x: 100, y: -50 }, board)).toEqual({
      cx: 1800,
      cy: 600,
      scale: 0.5,
    });
  });

  it('keeps the middle of the screen over the board', () => {
    expect(panBy({ cx: 100, cy: 100, scale: 1 }, { x: 500, y: 500 }, board)).toEqual({ cx: 0, cy: 0, scale: 1 });
    expect(panBy({ cx: 3900, cy: 900, scale: 1 }, { x: -500, y: -500 }, board)).toEqual({
      cx: 4000,
      cy: 1000,
      scale: 1,
    });
  });

  it('brings the middle of the screen back over the board, as a zoom around a point off it may leave it', () => {
    expect(onBoard({ cx: -83, cy: 4100, scale: 5 }, board)).toEqual({ cx: 0, cy: 1000, scale: 5 });
    expect(onBoard({ cx: 10, cy: 20, scale: 5 }, board)).toEqual({ cx: 10, cy: 20, scale: 5 });
  });

  it('reads a point of the screen on the board', () => {
    expect(toBoard({ cx: 2000, cy: 500, scale: 0.25 }, screen, { x: 500, y: 250 })).toEqual({ x: 2000, y: 500 });
    expect(toBoard({ cx: 100, cy: 50, scale: 2 }, screen, { x: 0, y: 0 })).toEqual({ x: -150, y: -75 });
  });
});

describe('level of detail', () => {
  it('draws cards when they fit side by side and can be read', () => {
    expect(detailAt(1, 180)).toBe('cards');
    expect(detailAt(0.45, 180)).toBe('cards');
    expect(detailAt(5, 36)).toBe('cards');
  });

  it('draws pins with their titles when cards would cover each other', () => {
    expect(detailAt(2, 36)).toBe('titles');
    expect(detailAt(0.33, 180)).toBe('titles');
  });

  it('draws bare pins when even titles would run into each other', () => {
    expect(detailAt(0.5, 36)).toBe('pins');
    expect(detailAt(0.15, 180)).toBe('pins');
  });

  it('a card grows with the zoom up to its own size, a pin keeps its size on screen', () => {
    expect(cardScale(0.5)).toBe(1);
    expect(cardScale(1)).toBe(1);
    expect(cardScale(4)).toBe(0.25);
    expect(pinScale(0.5)).toBe(2);
    expect(pinScale(4)).toBe(0.25);
  });
});

describe('what is in view', () => {
  const view = { cx: 500, cy: 250, scale: 1 };

  it('keeps the notes on screen and a margin around it', () => {
    expect(inView(view, screen, 20)({ x: 990, y: 10 })).toBe(true);
    expect(inView(view, screen, 20)({ x: 1015, y: 10 })).toBe(true);
    expect(inView(view, screen, 20)({ x: 1030, y: 10 })).toBe(false);
    expect(inView(view, screen, 20)({ x: 500, y: -30 })).toBe(false);
  });
});
