// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { Board } from './Board';
import { CARD_LAYOUT_MAX } from './card';
import type { BoardCard } from './corkboard-data';

const open = vi.fn();

const SCREEN = { width: 1000, height: 500 };

/** The board measures its screen: jsdom lays nothing out, so the observer reports a fixed size. */
class FixedScreen {
  constructor(private readonly report: ResizeObserverCallback) {}
  observe() {
    this.report([{ contentRect: SCREEN } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  disconnect() {}
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', FixedScreen);
  Element.prototype.setPointerCapture = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  open.mockReset();
});

function note(title: string, at: { x: number; y: number }, backlinks = 1): BoardCard {
  return {
    path: `Knowledge/${title}.md`,
    title,
    drawer: 'Knowledge',
    backlinks,
    distance: 1,
    ...at,
    key: 'K',
    color: 'var(--color-drawer-1)',
    noteHref: `/notes/Knowledge/${title}`,
    boardHref: `/corkboard/Knowledge/${title}`,
  };
}

const small = [
  note('CQRS', { x: 480, y: 280 }, 3),
  note('Repository', { x: 200, y: 280 }),
  note('Blind spots', { x: 760, y: 280 }),
];
const smallBoard = { width: 960, height: 560, spacing: 172 };

/** A grid of pins, 36 units apart, the centre in the middle. */
const crowd = Array.from({ length: (CARD_LAYOUT_MAX + 1) * 2 }, (_, at) =>
  note(at === 0 ? 'Centre' : `Pin ${at}`, { x: 850 + (at % 10) * 36, y: 850 + Math.floor(at / 10) * 36 }),
);
const crowdBoard = { width: 2000, height: 2000, spacing: 36 };

const boardOf = (cards: BoardCard[], size = smallBoard) => (
  <Board
    cards={cards}
    links={[{ source: cards[0]!.path, target: cards[1]!.path, mutual: false }]}
    board={size}
    centre={cards[0]!.path}
    label="Graphe centré sur CQRS"
    open={open}
  />
);

function board(cards: BoardCard[], size = smallBoard) {
  render(boardOf(cards, size));
  return screen.getByRole('group', { name: 'Graphe centré sur CQRS' });
}

const box = (svg: HTMLElement) => (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);

describe('a small board', () => {
  it('pins every note as its card, the centre marked', () => {
    const svg = board(small);
    expect(within(svg).getAllByRole('link')).toHaveLength(3);
    expect(within(svg).getByRole('link', { name: 'CQRS, 3 renvois' }).getAttribute('aria-current')).toBe('page');
    expect(within(svg).getByText('Repository', { selector: 'span' })).toBeTruthy();
    expect(within(svg).getAllByText(`K · ${fr.corkboard.citations(1)}`)).toHaveLength(2);
  });

  it('opens fitted to the screen, the whole board in view', () => {
    const [left, top, width, height] = box(board(small));
    expect(width).toBeGreaterThanOrEqual(smallBoard.width);
    expect(height).toBeGreaterThanOrEqual(smallBoard.height);
    expect(left).toBeLessThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(0);
  });
});

it('is measured by its own window, since that of another one hears nothing while it does not render', () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const frame = document.body.appendChild(document.createElement('iframe'));
  const own = frame.contentWindow!;
  Object.assign(own, { ResizeObserver: FixedScreen });
  const container = own.document.body.appendChild(own.document.createElement('div'));
  render(boardOf(small), { container });
  const [, , width = 0, height = 0] = box(within(container).getByRole('group'));
  expect(width / height).toBeCloseTo(SCREEN.width / SCREEN.height);
  frame.remove();
});

describe('zooming and panning', () => {
  it('zooms in and out with its buttons, and fits the board again', () => {
    const svg = board(small);
    const fitted = box(svg);
    fireEvent.click(screen.getByRole('button', { name: fr.corkboard.zoomIn }));
    expect(box(svg)[2]).toBeLessThan(fitted[2]!);
    fireEvent.click(screen.getByRole('button', { name: fr.corkboard.fit }));
    expect(box(svg)).toEqual(fitted);
    fireEvent.click(screen.getByRole('button', { name: fr.corkboard.zoomOut }));
    expect(box(svg)[2]).toBeGreaterThan(fitted[2]!);
  });

  it('answers the keyboard: + and - zoom, arrows slide, 0 fits', () => {
    const svg = board(small);
    const fitted = box(svg);
    svg.focus();
    fireEvent.keyDown(svg, { key: '+' });
    const zoomed = box(svg);
    expect(zoomed[2]).toBeLessThan(fitted[2]!);
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(box(svg)[0]).toBeGreaterThan(zoomed[0]!);
    fireEvent.keyDown(svg, { key: '0' });
    expect(box(svg)).toEqual(fitted);
    expect(svg.hasAttribute('aria-describedby')).toBe(true);
    expect(document.getElementById(svg.getAttribute('aria-describedby')!)?.textContent).toBe(fr.corkboard.keys);
  });

  it('zooms with the wheel, without scrolling the page', () => {
    const svg = board(small);
    const fitted = box(svg);
    const wheel = new WheelEvent('wheel', { deltaY: -200, clientX: 500, clientY: 250, cancelable: true });
    act(() => void svg.dispatchEvent(wheel));
    expect(wheel.defaultPrevented).toBe(true);
    expect(box(svg)[2]).toBeLessThan(fitted[2]!);
  });

  it('keeps the board under the screen after a wheel zoom in its margin, so the next drag does not jump', () => {
    const svg = board(crowd, crowdBoard);
    for (let turn = 0; turn < 6; turn++)
      act(
        () =>
          void svg.dispatchEvent(new WheelEvent('wheel', { deltaY: -200, clientX: 0, clientY: 0, cancelable: true })),
      );
    const zoomed = box(svg);
    fireEvent.pointerDown(svg, { button: 0, clientX: 500, clientY: 250, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 495, clientY: 250, pointerId: 1, buttons: 1 });
    fireEvent.pointerUp(svg, { pointerId: 1 });
    const scale = SCREEN.width / zoomed[2]!;
    expect(box(svg)[0]).toBeCloseTo(zoomed[0]! + 5 / scale);
    expect(box(svg)[1]).toBeCloseTo(zoomed[1]!);
  });

  it('slides with a drag, which does not count as a click on the card it started on', () => {
    const svg = board(small);
    fireEvent.click(screen.getByRole('button', { name: fr.corkboard.zoomIn }));
    const before = box(svg);
    const card = within(svg).getByRole('link', { name: 'Repository, 1 renvoi' });
    fireEvent.pointerDown(card, { button: 0, clientX: 300, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 360, clientY: 230, pointerId: 1, buttons: 1 });
    expect(svg.hasAttribute('data-dragging')).toBe(true);
    fireEvent.pointerUp(svg, { pointerId: 1 });
    fireEvent.click(card, { detail: 1 });
    act(() => vi.runAllTimers());
    expect(open).not.toHaveBeenCalled();
    expect(box(svg)[0]).toBeLessThan(before[0]!);
    expect(svg.hasAttribute('data-dragging')).toBe(false);
  });

  it('ends a press released off the board: moving over it afterwards slides nothing, and a click still recentres', () => {
    const svg = board(small);
    const before = box(svg);
    const card = within(svg).getByRole('link', { name: 'Repository, 1 renvoi' });
    fireEvent.pointerDown(card, { button: 0, clientX: 300, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 340, clientY: 220, pointerId: 1, buttons: 0 });
    fireEvent.pointerMove(svg, { clientX: 420, clientY: 260, pointerId: 1, buttons: 0 });
    expect(box(svg)).toEqual(before);
    expect(svg.hasAttribute('data-dragging')).toBe(false);
    act(() => vi.runAllTimers());
    fireEvent.click(card, { detail: 1 });
    act(() => vi.runAllTimers());
    expect(open).toHaveBeenCalledWith('/corkboard/Knowledge/Repository');
  });

  it('keeps a press that barely moves a click, which recentres', () => {
    const svg = board(small);
    const card = within(svg).getByRole('link', { name: 'Repository, 1 renvoi' });
    fireEvent.pointerDown(card, { button: 0, clientX: 300, clientY: 200, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 302, clientY: 201, pointerId: 1, buttons: 1 });
    fireEvent.pointerUp(svg, { pointerId: 1 });
    act(() => vi.runAllTimers());
    fireEvent.click(card, { detail: 1 });
    act(() => vi.runAllTimers());
    expect(open).toHaveBeenCalledWith('/corkboard/Knowledge/Repository');
  });

  it('opens a note on a double click', () => {
    const svg = board(small);
    fireEvent.doubleClick(within(svg).getByRole('link', { name: 'Blind spots, 1 renvoi' }));
    expect(open).toHaveBeenCalledWith('/notes/Knowledge/Blind spots');
  });
});

describe('a board too large for cards', () => {
  it('draws pins when zoomed out, only the centre titled and in the tab order', () => {
    const svg = board(crowd, crowdBoard);
    expect(svg.getAttribute('data-detail')).toBe('pins');
    expect(within(svg).getAllByRole('link')).toHaveLength(crowd.length);
    expect(within(svg).queryByText(`K · ${fr.corkboard.citations(1)}`)).toBeNull();
    expect(within(svg).getAllByText('Centre')).toHaveLength(2);
    expect(within(svg).getByText('Pin 7', { selector: 'title' })).toBeTruthy();
    expect(within(svg).queryByText('Pin 7', { selector: 'text' })).toBeNull();
    expect(within(svg).getByRole('link', { name: 'Pin 7, 1 renvoi' }).getAttribute('tabindex')).toBe('-1');
    expect(within(svg).getByRole('link', { name: 'Centre, 1 renvoi' }).hasAttribute('tabindex')).toBe(false);
  });

  it('titles its pins, then shows its cards, as it zooms in, only for the notes on screen', () => {
    const svg = board(crowd, crowdBoard);
    for (let press = 0; press < 4; press++) fireEvent.keyDown(svg, { key: '+' });
    expect(svg.getAttribute('data-detail')).toBe('titles');
    expect(within(svg).getAllByText(/^Pin \d+$/, { selector: 'text' }).length).toBeGreaterThan(0);
    for (let press = 0; press < 3; press++) fireEvent.keyDown(svg, { key: '+' });
    expect(svg.getAttribute('data-detail')).toBe('cards');
    const drawn = within(svg).getAllByRole('link');
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.length).toBeLessThan(crowd.length);
    expect(drawn.every((link) => !link.hasAttribute('tabindex'))).toBe(true);
  });

  it('keeps the note in focus on the board while the keys slide it off screen', () => {
    const svg = board(crowd, crowdBoard);
    for (let press = 0; press < 4; press++) fireEvent.keyDown(svg, { key: '+' });
    const pin = within(svg).getByRole('link', { name: 'Pin 7, 1 renvoi' });
    act(() => pin.focus());
    for (let press = 0; press < 10; press++) fireEvent.keyDown(pin, { key: 'ArrowRight' });
    expect(within(svg).queryByText('Pin 3', { selector: 'text' })).toBeNull();
    expect(pin.isConnected).toBe(true);
    expect(document.activeElement).toBe(pin);
    fireEvent.keyDown(pin, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(pin);
  });
});
