'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { fr } from '@/shared/i18n/fr';
import type { BoardCard } from './corkboard-data';
import { CARD, layoutBoard } from './layout';
import styles from './corkboard.module.css';

/** Long enough to tell a double click from a single one, short enough not to feel slow. */
const DOUBLE_CLICK_MS = 250;
const TITLE_CHARS = 19;
const TILTS = [-2, 1.5, -1, 2, -1.5, 1, 0.5, -0.5];

const shorten = (title: string) => (title.length > TITLE_CHARS ? `${title.slice(0, TITLE_CHARS - 1)}…` : title);

export function Board({ cards, links, label }: { cards: BoardCard[]; links: { source: string; target: string; mutual: boolean }[]; label: string }) {
  const router = useRouter();
  const board = useMemo(() => layoutBoard({ nodes: cards.map((c) => ({ id: c.path, distance: c.distance })), links }), [cards, links]);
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

  const at = (path: string) => board.positions.get(path) ?? { x: 0, y: 0 };
  return (
    <svg className={styles.board} viewBox={`0 0 ${board.width} ${board.height}`} role="group" aria-label={label}>
      <g aria-hidden="true">
        {links.map((l) => {
          const a = at(l.source);
          const b = at(l.target);
          return <line key={`${l.source}\0${l.target}`} className={l.mutual ? styles.stringMutual : styles.string} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
      </g>
      {cards.map((card, i) => {
        const { x, y } = at(card.path);
        const centre = card.distance === 0;
        return (
          <a
            key={card.path}
            href={card.boardHref}
            className={styles.card}
            aria-label={fr.corkboard.card(card.title, card.backlinks)}
            aria-current={centre ? 'page' : undefined}
            onClick={(e) => onClick(e, card)}
            onDoubleClick={() => onDoubleClick(card)}
          >
            <title>{card.title}</title>
            <g transform={`translate(${x} ${y}) rotate(${centre ? 0 : TILTS[i % TILTS.length]})`}>
              <rect
                className={centre ? styles.cardCentre : styles.cardPaper}
                x={-CARD.width / 2}
                y={-CARD.height / 2}
                width={CARD.width}
                height={CARD.height}
                style={{ stroke: centre ? card.color : undefined }}
              />
              <rect x={-CARD.width / 2} y={-CARD.height / 2} width={CARD.width} height={5} style={{ fill: card.color }} />
              <text className={`grotesk ${styles.cardTitle}`} x={-CARD.width / 2 + 10} y={-2}>
                {shorten(card.title)}
              </text>
              <text className={styles.cardMeta} x={-CARD.width / 2 + 10} y={18}>
                {card.key ? `${card.key} · ` : ''}
                {fr.corkboard.citations(card.backlinks)}
              </text>
              <circle className={styles.pin} cx={0} cy={-CARD.height / 2 + 2} r={6} style={{ fill: card.color }} />
            </g>
          </a>
        );
      })}
    </svg>
  );
}
