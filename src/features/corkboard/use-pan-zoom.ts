'use client';

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import {
  fitView,
  onBoard,
  panBy,
  toBoard,
  wheelFactor,
  zoomAt,
  zoomRange,
  type Point,
  type Size,
  type View,
} from './viewport';

/** A press that moves less than this, in pixels, is a click, not a drag. */
const DRAG_THRESHOLD = 4;
/** One press of a zoom button or key. */
export const ZOOM_STEP = 1.5;
/** One press of an arrow key slides the board by this share of the screen. */
const PAN_STEP = 0.15;

export interface PanZoom {
  /** Null until the board is measured: it then shows the whole board. */
  view: View | null;
  screen: Size | null;
  zoomBy: (factor: number) => void;
  fit: () => void;
  onPointerDown: (event: PointerEvent<SVGSVGElement>) => void;
  onClickCapture: (event: MouseEvent) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}

/** Pans and zooms the board drawn in `svgRef`: drag, wheel or pinch, keys and buttons. */
export function usePanZoom(svgRef: RefObject<SVGSVGElement | null>, board: Size & { spacing: number }): PanZoom {
  const screen = useScreen(svgRef);
  const [moved, setView] = useState<View | null>(null);
  const view = moved ?? (screen ? fitView(board, screen) : null);
  const range = screen ? zoomRange(board, screen, board.spacing) : null;
  const dragged = useRef(false);
  const zoomBy = (factor: number) => {
    if (view && range) setView(zoomAt(view, { factor, anchor: { x: view.cx, y: view.cy } }, range));
  };
  const fit = () => setView(null);
  useWheelZoom(svgRef, { view, screen, range, setView: (next: View) => setView(onBoard(next, board)) });
  const drag = {
    board,
    setView,
    onDrag: () => (dragged.current = true),
    // The click that ends a drag comes right after: it is swallowed, then clicks count again.
    onDrop: () => setTimeout(() => (dragged.current = false)),
  };

  return {
    view,
    screen,
    zoomBy,
    fit,
    onPointerDown: (event) => view && startDrag(event, { ...drag, start: view }),
    onClickCapture: (event) => {
      if (!dragged.current) return;
      event.preventDefault();
      event.stopPropagation();
    },
    onKeyDown: (event) =>
      keyed(event, { zoomBy, fit, pan: (offset) => view && setView(panBy(view, offset, board)), screen }),
  };
}

function useScreen(svgRef: RefObject<SVGSVGElement | null>): Size | null {
  const [screen, setScreen] = useState<Size | null>(null);
  useEffect(() => {
    const svg = svgRef.current;
    // Its own window's: an observer hears of sizes only when its window renders, and Obsidian moves tabs between windows.
    const OwnObserver = svg?.ownerDocument.defaultView?.ResizeObserver;
    if (!svg || !OwnObserver) return;
    const observer = new OwnObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0)
        setScreen({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [svgRef]);
  return screen;
}

/** Zooms around the pointer. React listens to the wheel passively: the page would scroll as the board zooms. */
function useWheelZoom(
  svgRef: RefObject<SVGSVGElement | null>,
  {
    view,
    screen,
    range,
    setView,
  }: { view: View | null; screen: Size | null; range: Range | null; setView: (view: View) => void },
) {
  const onWheel = useEffectEvent((event: WheelEvent) => {
    const svg = svgRef.current;
    if (!svg || !view || !screen || !range) return;
    event.preventDefault();
    const corner = svg.getBoundingClientRect();
    const anchor = toBoard(view, screen, { x: event.clientX - corner.left, y: event.clientY - corner.top });
    setView(zoomAt(view, { factor: wheelFactor(event), anchor }, range));
  });
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const listener = (event: WheelEvent) => onWheel(event);
    svg.addEventListener('wheel', listener, { passive: false });
    return () => svg.removeEventListener('wheel', listener);
  }, [svgRef]);
}

type Range = { min: number; max: number };

/**
 * Dragging anywhere on the board slides it, as a hand slides a sheet; a press that barely moves stays
 * a click on the card under it.
 */
function startDrag(
  event: PointerEvent<SVGSVGElement>,
  drag: { start: View; board: Size; setView: (view: View) => void; onDrag: () => void; onDrop: () => void },
) {
  if (event.button !== 0) return;
  const svg = event.currentTarget;
  const [startX, startY, pointer] = [event.clientX, event.clientY, event.pointerId];
  let dragging = false;
  function move(moving: globalThis.PointerEvent) {
    // Released off the board before the drag began, so the release never reached it: the press is over.
    if (moving.buttons === 0) return stop();
    const offset = { x: moving.clientX - startX, y: moving.clientY - startY };
    if (!dragging && Math.hypot(offset.x, offset.y) < DRAG_THRESHOLD) return;
    if (!dragging) {
      dragging = true;
      drag.onDrag();
      svg.setPointerCapture(pointer);
      svg.setAttribute('data-dragging', '');
    }
    drag.setView(panBy(drag.start, offset, drag.board));
  }
  function stop() {
    svg.removeAttribute('data-dragging');
    svg.removeEventListener('pointermove', move);
    svg.removeEventListener('pointerup', stop);
    svg.removeEventListener('pointercancel', stop);
    if (dragging) drag.onDrop();
  }
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerup', stop);
  svg.addEventListener('pointercancel', stop);
}

function keyed(
  event: KeyboardEvent,
  board: { zoomBy: (factor: number) => void; fit: () => void; pan: (offset: Point) => void; screen: Size | null },
) {
  const step = (board.screen?.width ?? 0) * PAN_STEP;
  const actions: Record<string, () => void> = {
    ArrowLeft: () => board.pan({ x: step, y: 0 }),
    ArrowRight: () => board.pan({ x: -step, y: 0 }),
    ArrowUp: () => board.pan({ x: 0, y: step }),
    ArrowDown: () => board.pan({ x: 0, y: -step }),
    '+': () => board.zoomBy(ZOOM_STEP),
    '=': () => board.zoomBy(ZOOM_STEP),
    '-': () => board.zoomBy(1 / ZOOM_STEP),
    '0': board.fit,
  };
  const action = actions[event.key];
  if (!action || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault();
  action();
}
