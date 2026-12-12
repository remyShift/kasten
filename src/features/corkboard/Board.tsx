'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, type MouseEvent } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { BoardCard } from './corkboard-data';
import { CARD } from './card';

/**
 * How long a single click waits before recentring, in case it is the first half of a double click.
 * The browser gives no way to read the OS double-click delay: 500 ms is the usual default and maximum
 * (Windows, macOS), so a slow double click still opens the note instead of recentring first.
 */
const DOUBLE_CLICK_MS = 500;
const TILTS = [-2, 1.5, -1, 2, -1.5, 1, 0.5, -0.5];

export function Board({
  cards,
  links,
  size,
  label,
}: {
  cards: BoardCard[];
  links: { source: string; target: string; mutual: boolean }[];
  size: { width: number; height: number };
  label: string;
}) {
  const t = useMessages();
  const router = useRouter();
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pending.current), []);

  function onClick(event: MouseEvent, card: BoardCard) {
    // Let the browser open a new tab or window as it would for any link.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    clearTimeout(pending.current);
    // A keyboard activation has no click count: recentre at once.
    if (event.detail === 0) router.push(card.boardHref);
    else if (event.detail === 1) pending.current = setTimeout(() => router.push(card.boardHref), DOUBLE_CLICK_MS);
  }

  function onDoubleClick(card: BoardCard) {
    clearTimeout(pending.current);
    router.push(card.noteHref);
  }

  const byPath = new Map(cards.map((c) => [c.path, c]));
  const at = (path: string) => byPath.get(path) ?? { x: 0, y: 0 };
  return (
    <svg
      className="block h-auto max-h-[78vh] w-full"
      viewBox={`0 0 ${size.width} ${size.height}`}
      role="group"
      aria-label={label}
    >
      <g aria-hidden="true">
        {links.map((l) => {
          const a = at(l.source);
          const b = at(l.target);
          return (
            <line
              key={`${l.source}\0${l.target}`}
              className={l.mutual ? 'stroke-string stroke-3 opacity-90' : 'stroke-string stroke-[1.6] opacity-85'}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
            />
          );
        })}
      </g>
      {cards.map((card, i) => {
        const { x, y } = card;
        const centre = card.distance === 0;
        return (
          <a
            key={card.path}
            href={card.boardHref}
            className="group cursor-pointer focus:outline-none"
            aria-label={t.corkboard.card(card.title, card.backlinks)}
            aria-current={centre ? 'page' : undefined}
            onClick={(e) => onClick(e, card)}
            onDoubleClick={() => onDoubleClick(card)}
          >
            <title>{card.title}</title>
            <g transform={`translate(${x} ${y}) rotate(${centre ? 0 : TILTS[i % TILTS.length]})`}>
              <rect
                className={
                  centre
                    ? 'fill-card stroke-line stroke-3 drop-shadow-pinned group-focus-visible:stroke-ink group-focus-visible:stroke-[2.5]'
                    : 'fill-card stroke-line stroke-1 drop-shadow-pinned group-hover:stroke-ink group-hover:stroke-[2.5] group-focus-visible:stroke-ink group-focus-visible:stroke-[2.5]'
                }
                x={-CARD.width / 2}
                y={-CARD.height / 2}
                width={CARD.width}
                height={CARD.height}
                style={{ stroke: centre ? card.color : undefined }}
              />
              <rect
                x={-CARD.width / 2}
                y={-CARD.height / 2}
                width={CARD.width}
                height={5}
                style={{ fill: card.color }}
              />
              {/* HTML inside the card, clipped by it: a long title wraps on two lines, then ends with an ellipsis. */}
              <foreignObject
                x={-CARD.width / 2 + 10}
                y={-CARD.height / 2 + 9}
                width={CARD.width - 20}
                height={CARD.height - 14}
              >
                <div className="flex h-full flex-col overflow-hidden text-ink">
                  <span className="line-clamp-2 font-grotesk text-14 leading-4 font-bold wrap-anywhere">
                    {card.title}
                  </span>
                  <span className="mt-auto truncate text-11 leading-3.5 text-muted">
                    {card.key ? `${card.key} · ` : ''}
                    {t.corkboard.citations(card.backlinks)}
                  </span>
                </div>
              </foreignObject>
              <circle
                className="stroke-pin-edge stroke-1"
                cx={0}
                cy={-CARD.height / 2 + 2}
                r={6}
                style={{ fill: card.color }}
              />
            </g>
          </a>
        );
      })}
    </svg>
  );
}
