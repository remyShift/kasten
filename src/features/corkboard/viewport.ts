import { CARD } from './card';

/** What the screen shows of the board: the board point at its middle, and screen pixels per board unit. */
export interface View {
  cx: number;
  cy: number;
  scale: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** What a note is drawn as at a given zoom: a bare pin, a pin and its title, or its index card. */
export type Detail = 'pins' | 'titles' | 'cards';

/** The middle of a length, as a share of it: a card or a board is centred on it. */
const MIDDLE = 0.5;
/** Zoomed all the way out, the fitted board takes half the screen. */
const FARTHEST = 0.5;
/** Zoomed all the way in, two neighbouring notes stand this many card widths apart, and never closer than at 2:1. */
const CLOSEST = { cardWidths: 1.25, scale: 2 };
/** Below this width on screen, in pixels, a card's title is too small to read. */
const READABLE_CARD = 64;
/** Room, in pixels between two neighbouring notes, that a title needs. */
const TITLE_ROOM = 32;
/** Cards may cover a tenth of their neighbours, as they do once laid out. */
const CARD_ROOM = 0.9;
/** A wheel turns in lines or pixels; a pinch on a trackpad comes as a wheel with the control key, in small steps. */
const WHEEL = { pixelsPerLine: 16, perPixel: 0.002, perPinchPixel: 0.01 };
const WHEEL_IN_LINES = 1;

export function fitView(board: Size, screen: Size): View {
  const scale = Math.min(1, screen.width / board.width, screen.height / board.height);
  return { cx: board.width * MIDDLE, cy: board.height * MIDDLE, scale };
}

/** The part of the board under the screen, as an SVG `viewBox`. */
export function viewBox(view: View, screen: Size): Point & Size {
  const width = screen.width / view.scale;
  const height = screen.height / view.scale;
  return { x: view.cx - width * MIDDLE, y: view.cy - height * MIDDLE, width, height };
}

export function toBoard(view: View, screen: Size, point: Point): Point {
  const box = viewBox(view, screen);
  return { x: box.x + point.x / view.scale, y: box.y + point.y / view.scale };
}

export function zoomRange(board: Size, screen: Size, spacing: number): { min: number; max: number } {
  return {
    min: fitView(board, screen).scale * FARTHEST,
    max: Math.max(CLOSEST.scale, (CLOSEST.cardWidths * CARD.width) / spacing),
  };
}

/** Zooms by `factor`, the board point `anchor` staying where it is on the screen. */
export function zoomAt(
  view: View,
  { factor, anchor }: { factor: number; anchor: Point },
  range: { min: number; max: number },
): View {
  const scale = Math.min(range.max, Math.max(range.min, view.scale * factor));
  const kept = view.scale / scale;
  return { cx: anchor.x - (anchor.x - view.cx) * kept, cy: anchor.y - (anchor.y - view.cy) * kept, scale };
}

export function wheelFactor(wheel: { deltaY: number; deltaMode: number; ctrlKey: boolean }): number {
  const pixels = wheel.deltaMode === WHEEL_IN_LINES ? wheel.deltaY * WHEEL.pixelsPerLine : wheel.deltaY;
  return Math.exp(-pixels * (wheel.ctrlKey ? WHEEL.perPinchPixel : WHEEL.perPixel));
}

/** Slides the board by `moved` screen pixels, as a hand slides it, the middle of the screen kept over the board. */
export function panBy(view: View, moved: Point, board: Size): View {
  return onBoard({ ...view, cx: view.cx - moved.x / view.scale, cy: view.cy - moved.y / view.scale }, board);
}

/** Keeps the middle of the screen over the board, wherever a pan or a zoom around the cursor took it. */
export function onBoard(view: View, board: Size): View {
  return {
    cx: Math.min(board.width, Math.max(0, view.cx)),
    cy: Math.min(board.height, Math.max(0, view.cy)),
    scale: view.scale,
  };
}

/** `spacing`: how far apart neighbouring notes sit on the board, in board units. */
export function detailAt(scale: number, spacing: number): Detail {
  const room = scale * spacing;
  const cardWidth = CARD.width * Math.min(scale, 1);
  if (room >= cardWidth * CARD_ROOM && cardWidth >= READABLE_CARD) return 'cards';
  return room >= TITLE_ROOM ? 'titles' : 'pins';
}

/** A card zooms with the board up to its own size, then keeps it while the notes spread apart. */
export function cardScale(scale: number): number {
  return Math.min(scale, 1) / scale;
}

/** A pin and its title keep their size on screen at any zoom. */
export function pinScale(scale: number): number {
  return 1 / scale;
}

/** Whether a board point is on screen, or within `margin` pixels of it. */
export function inView(view: View, screen: Size, margin: number): (point: Point) => boolean {
  const box = viewBox(view, screen);
  const reach = margin / view.scale;
  return ({ x, y }) =>
    x >= box.x - reach && x <= box.x + box.width + reach && y >= box.y - reach && y <= box.y + box.height + reach;
}
