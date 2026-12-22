'use client';

import { memo, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { BoardNote } from './BoardNote';
import { CARD, CARD_LAYOUT_MAX } from './card';
import type { BoardCard } from './corkboard-data';
import { ZOOM_STEP, usePanZoom, type PanZoom } from './use-pan-zoom';
import { cardScale, detailAt, fitView, inView, pinScale, viewBox, type Detail, type Size } from './viewport';

/**
 * How long a single click waits before recentring, in case it is the first half of a double click.
 * The browser gives no way to read the OS double-click delay: 500 ms is the usual default and maximum
 * (Windows, macOS), so a slow double click still opens the note instead of recentring first.
 */
const DOUBLE_CLICK_MS = 500;
/** The screen the server draws the board for, before the page measures the real one. */
const ASSUMED_SCREEN = { width: 1000, height: 640 };

type Link = { source: string; target: string; mutual: boolean };

interface BoardProps {
  cards: BoardCard[];
  links: Link[];
  board: Size & { spacing: number };
  centre: string;
  label: string;
  open: (href: string) => void;
}

export function Board({ cards, links, board, centre, label, open }: BoardProps) {
  const copy = useSharedMessages();
  const svgRef = useRef<SVGSVGElement>(null);
  const keys = useId();
  const panZoom = usePanZoom(svgRef, board);
  const [focused, setFocused] = useState<string | null>(null);
  const scale = panZoom.view?.scale ?? fitView(board, ASSUMED_SCREEN).scale;
  const detail = detailAt(scale, board.spacing);
  const box = panZoom.view && panZoom.screen ? viewBox(panZoom.view, panZoom.screen) : { x: 0, y: 0, ...board };
  return (
    <div className="relative">
      <svg
        ref={svgRef}
        className="block h-(--board-height,78vh) w-full cursor-grab touch-none select-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ink data-dragging:cursor-grabbing"
        viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
        role="group"
        aria-label={label}
        aria-describedby={keys}
        tabIndex={0}
        data-detail={detail}
        style={{ '--card-scale': cardScale(scale), '--pin-scale': pinScale(scale) } as CSSProperties}
        {...handlersOf(panZoom)}
      >
        <Strings cards={cards} links={links} detail={detail} />
        <Notes
          cards={cards}
          shown={shownNotes(cards, panZoom, { detail, focused })}
          centre={centre}
          detail={detail}
          open={open}
          onFocusChange={setFocused}
        />
      </svg>
      <ZoomControls panZoom={panZoom} />
      <p id={keys} className="sr-only">
        {copy.corkboard.keys}
      </p>
    </div>
  );
}

function handlersOf({ onPointerDown, onClickCapture, onKeyDown }: PanZoom) {
  return { onPointerDown, onClickCapture, onKeyDown };
}

/**
 * The notes drawn: all of them on a small board; on a large one, every pin zoomed out, and only the
 * titles and cards on screen once zoomed in, so a pan redraws a few notes rather than thousands. The
 * note in focus stays drawn off screen: removed, it would drop the focus and the keys with it.
 */
function shownNotes(
  cards: BoardCard[],
  { view, screen }: PanZoom,
  { detail, focused }: { detail: Detail; focused: string | null },
): BoardCard[] {
  if (cards.length <= CARD_LAYOUT_MAX || detail === 'pins' || !view || !screen) return cards;
  const visible = inView(view, screen, CARD.width);
  return cards.filter((card) => card.path === focused || visible(card));
}

/** Drawn again only when the notes shown or their detail change, not on every frame of a pan. */
const Notes = memo(
  function Notes({
    cards,
    shown,
    centre,
    detail,
    open,
    onFocusChange,
  }: {
    cards: BoardCard[];
    shown: BoardCard[];
    centre: string;
    detail: Detail;
    open: BoardProps['open'];
    onFocusChange: (path: string | null) => void;
  }) {
    const copy = useSharedMessages();
    const clicks = useCardClicks(open);
    const indexOf = useMemo(() => new Map(cards.map((card, index) => [card.path, index])), [cards]);
    const crowded = cards.length > CARD_LAYOUT_MAX;
    // The centre last, so no other note covers it.
    return shown
      .toSorted((one, other) => Number(one.path === centre) - Number(other.path === centre))
      .map((card) => (
        <BoardNote
          key={card.path}
          card={card}
          index={indexOf.get(card.path) ?? 0}
          centre={card.path === centre}
          detail={detail}
          tabbable={!crowded || detail !== 'pins' || card.path === centre}
          label={copy.corkboard.card(card.title, card.backlinks)}
          citations={copy.corkboard.citations(card.backlinks)}
          onClick={clicks.onClick}
          onDoubleClick={clicks.onDoubleClick}
          onFocusChange={onFocusChange}
        />
      ));
  },
  // Culled lists are rebuilt on each frame: equal when they hold the same notes.
  (before, after) =>
    before.cards === after.cards &&
    before.centre === after.centre &&
    before.detail === after.detail &&
    before.open === after.open &&
    sameNotes(before.shown, after.shown),
);

function sameNotes(before: BoardCard[], after: BoardCard[]): boolean {
  return before.length === after.length && before.every((card, index) => card === after[index]);
}

function useCardClicks(open: BoardProps['open']) {
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);
  return {
    onClick(event: MouseEvent, card: BoardCard) {
      // Let the browser open a new tab or window as it would for any link.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      clearTimeout(pending.current);
      // A keyboard activation has no click count: recentre at once.
      if (event.detail === 0) open(card.boardHref);
      else if (event.detail === 1) pending.current = setTimeout(() => open(card.boardHref), DOUBLE_CLICK_MS);
    },
    onDoubleClick(card: BoardCard) {
      clearTimeout(pending.current);
      open(card.noteHref);
    },
  };
}

/** Every string in two paths, one for the single ones and one for the mutual ones: thousands of lines redraw too slowly. */
const Strings = memo(function Strings({ cards, links, detail }: { cards: BoardCard[]; links: Link[]; detail: Detail }) {
  const paths = useMemo(() => {
    const at = new Map(cards.map((card) => [card.path, card]));
    const segment = (link: Link) => {
      const [from, to] = [at.get(link.source), at.get(link.target)];
      return from && to ? `M${from.x} ${from.y}L${to.x} ${to.y}` : '';
    };
    return {
      single: links
        .filter((link) => !link.mutual)
        .map(segment)
        .join(''),
      mutual: links
        .filter((link) => link.mutual)
        .map(segment)
        .join(''),
    };
  }, [cards, links]);
  // Thin strings until cards stand apart: between pins they would cover the board.
  const pins = detail !== 'cards';
  return (
    <g aria-hidden="true" className="fill-none">
      <path
        className={pins ? 'stroke-string stroke-1 opacity-50' : 'stroke-string stroke-[1.6] opacity-85'}
        vectorEffect="non-scaling-stroke"
        d={paths.single}
      />
      <path
        className={pins ? 'stroke-string stroke-[1.6] opacity-70' : 'stroke-string stroke-3 opacity-90'}
        vectorEffect="non-scaling-stroke"
        d={paths.mutual}
      />
    </g>
  );
});

function ZoomControls({ panZoom }: { panZoom: PanZoom }) {
  const copy = useSharedMessages();
  const buttons = [
    { label: copy.corkboard.zoomIn, act: () => panZoom.zoomBy(ZOOM_STEP), icon: 'M5 12h14M12 5v14' },
    { label: copy.corkboard.zoomOut, act: () => panZoom.zoomBy(1 / ZOOM_STEP), icon: 'M5 12h14' },
    { label: copy.corkboard.fit, act: panZoom.fit, icon: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' },
  ];
  return (
    <div className="absolute top-3 right-3 flex flex-col gap-2">
      {buttons.map(({ label, act, icon }) => (
        <button key={label} type="button" className="icon-btn" aria-label={label} title={label} onClick={act}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <path d={icon} />
          </svg>
        </button>
      ))}
    </div>
  );
}
