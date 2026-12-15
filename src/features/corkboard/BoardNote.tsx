'use client';

import type { MouseEvent } from 'react';
import type { BoardCard } from './corkboard-data';
import { CARD } from './card';
import type { Detail } from './viewport';

/** Cards are pinned a little askew, each its own way: up to this many degrees, picked from its place. */
const TILT = { degrees: 2, step: 2.4 };
/** The title and count inside a card, inset from its edges; the coloured edge on top; the pin holding it. */
const FACE = { left: 10, right: 10, top: 9, bottom: 5 };
const EDGE = 5;
const HEAD = { radius: 6, drop: 2 };
/** A pin's radius on screen, in pixels: larger for a note cited more, up to a cap. */
const PIN = { radius: 4, perCitation: 1.2, largest: 12, centre: 9 };
/** The middle of a length, as a share of it: a card or a board is centred on it. */
const MIDDLE = 0.5;
/** The title of a pin sits under it, this many pixels below its middle. */
const TITLE_DROP = 6;

export interface NoteProps {
  card: BoardCard;
  /** Its place among the board's notes, which picks its tilt. */
  index: number;
  centre: boolean;
  detail: Detail;
  /** Out of the tab order: a pin among thousands, reached by zooming in. */
  tabbable: boolean;
  label: string;
  citations: string;
  onClick: (event: MouseEvent, card: BoardCard) => void;
  onDoubleClick: (card: BoardCard) => void;
  onFocusChange: (path: string | null) => void;
}

/** A note on the board: a link that recentres on it, drawn as its index card or as a pin. */
export function BoardNote(props: NoteProps) {
  const { card, centre } = props;
  return (
    <a
      href={card.boardHref}
      className="group cursor-pointer focus:outline-none"
      aria-label={props.label}
      aria-current={centre ? 'page' : undefined}
      tabIndex={props.tabbable ? undefined : -1}
      onClick={(event) => props.onClick(event, card)}
      onDoubleClick={() => props.onDoubleClick(card)}
      onFocus={() => props.onFocusChange(card.path)}
      onBlur={() => props.onFocusChange(null)}
    >
      <title>{card.title}</title>
      <g transform={`translate(${card.x} ${card.y})`}>
        {props.detail === 'cards' ? (
          <Card {...props} />
        ) : (
          <Pin card={card} centre={centre} titled={centre || props.detail === 'titles'} />
        )}
      </g>
    </a>
  );
}

function Card({ card, index, centre, citations }: NoteProps) {
  const [left, top] = [-CARD.width * MIDDLE, -CARD.height * MIDDLE];
  return (
    <g className="scale-(--card-scale)">
      <g transform={`rotate(${centre ? 0 : Math.sin(index * TILT.step) * TILT.degrees})`}>
        <rect
          className={
            centre
              ? 'fill-card stroke-line stroke-3 drop-shadow-pinned group-focus-visible:stroke-ink group-focus-visible:stroke-[2.5]'
              : 'fill-card stroke-line stroke-1 drop-shadow-pinned group-hover:stroke-ink group-hover:stroke-[2.5] group-focus-visible:stroke-ink group-focus-visible:stroke-[2.5]'
          }
          x={left}
          y={top}
          width={CARD.width}
          height={CARD.height}
          style={{ stroke: centre ? card.color : undefined }}
        />
        <rect x={left} y={top} width={CARD.width} height={EDGE} style={{ fill: card.color }} />
        <CardFace card={card} citations={citations} />
        <circle
          className="stroke-pin-edge stroke-1"
          cy={top + HEAD.drop}
          r={HEAD.radius}
          style={{ fill: card.color }}
        />
      </g>
    </g>
  );
}

/** HTML inside the card, clipped by it: a long title wraps on two lines, then ends with an ellipsis. */
function CardFace({ card, citations }: { card: BoardCard; citations: string }) {
  return (
    <foreignObject
      x={-CARD.width * MIDDLE + FACE.left}
      y={-CARD.height * MIDDLE + FACE.top}
      width={CARD.width - FACE.left - FACE.right}
      height={CARD.height - FACE.top - FACE.bottom}
    >
      <div className="flex h-full flex-col overflow-hidden text-ink">
        <span className="line-clamp-2 font-grotesk text-14 leading-4 font-bold wrap-anywhere">{card.title}</span>
        <span className="mt-auto truncate text-11 leading-3.5 text-muted">
          {card.key ? `${card.key} · ` : ''}
          {citations}
        </span>
      </div>
    </foreignObject>
  );
}

function Pin({ card, centre, titled }: { card: BoardCard; centre: boolean; titled: boolean }) {
  const radius = centre ? PIN.centre : Math.min(PIN.largest, PIN.radius + PIN.perCitation * Math.sqrt(card.backlinks));
  return (
    <g className="scale-(--pin-scale)">
      <circle
        className={
          centre
            ? 'stroke-ink stroke-3 group-focus-visible:stroke-accent'
            : 'stroke-pin-edge stroke-1 group-hover:stroke-ink group-hover:stroke-2 group-focus-visible:stroke-ink group-focus-visible:stroke-2'
        }
        r={radius}
        style={{ fill: card.color }}
      />
      {titled && (
        <text
          className={
            centre
              ? 'fill-ink stroke-card stroke-4 font-grotesk text-14 font-bold [paint-order:stroke]'
              : 'fill-ink stroke-card stroke-3 font-grotesk text-11 [paint-order:stroke]'
          }
          y={radius + TITLE_DROP}
          textAnchor="middle"
          dominantBaseline="hanging"
        >
          {card.title}
        </text>
      )}
    </g>
  );
}
