'use client';

import type { CSSProperties } from 'react';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { useProjectsHost } from './projects-host';
import type { ChartBar } from './TimelineChart';

/** Below this width, in pixels, a bar's title shows beside it rather than inside. */
const LABEL_MIN_WIDTH = 132;
const px = (pixels: number) => `${pixels}px`;

/**
 * A bar is a card that presses, in the colour of its status's column when the project gives it one
 * (ADR 0020): `pressable` draws its shadow in `--press-shadow`, which the coloured face points at
 * the `--status` its link sets, as a board card does.
 */
const BAR_FACE =
  'card pressable flex h-full min-w-2 flex-none items-center data-inside:px-2.5 group-aria-[current=true]:outline-2 group-aria-[current=true]:outline-offset-2 group-aria-[current=true]:outline-accent';
const COLOURED_BAR_FACE =
  'card pressable [--press-shadow:var(--status)] flex h-full min-w-2 flex-none items-center data-inside:px-2.5 group-aria-[current=true]:outline-2 group-aria-[current=true]:outline-offset-2 group-aria-[current=true]:outline-accent';

export function BarLink({ bar, width, opened }: { bar: ChartBar; width: number; opened: boolean }) {
  const { Link } = useProjectsHost();
  const barWidth = bar.length * width;
  const inside = barWidth >= LABEL_MIN_WIDTH;
  // On the link, not the face: the status beside a bar too short to hold it takes the colour too.
  const linkStyle: CSSProperties = { left: px(bar.offset * width) };
  if (bar.color) Object.assign(linkStyle, { '--status': bar.color });
  return (
    <Link
      href={bar.href}
      scroll={false}
      aria-label={bar.label}
      aria-current={opened || undefined}
      className="group press-group absolute top-1.5 flex h-8 items-center gap-2.5 text-ink no-underline hover:no-underline"
      style={linkStyle}
    >
      <span
        data-bar
        // Padded only around its text: a bar of one day at the month scale is narrower than the padding.
        data-inside={inside || undefined}
        data-done={bar.done || undefined}
        data-shadow={bar.color ? 'status' : undefined}
        className={bar.color ? COLOURED_BAR_FACE : BAR_FACE}
        style={{ width: px(barWidth) }}
      >
        {inside && (
          // Sticky: a bar that starts off screen keeps its title in view, as long as the bar shows.
          // One line tall and wrapping: what does not fit whole after the title (its status, its share)
          // wraps out of sight, and the title alone shrinks.
          <span className="sticky left-2.5 flex h-5 max-w-full min-w-0 flex-wrap content-start items-center gap-x-2.5 gap-y-5 overflow-hidden">
            <BarText bar={bar} />
          </span>
        )}
      </span>
      {!inside && <BarText bar={bar} />}
    </Link>
  );
}

const TITLE = 'truncate font-grotesk text-13 font-bold whitespace-nowrap';
const DONE_TITLE = 'truncate font-grotesk text-13 font-bold whitespace-nowrap text-muted line-through';

/** Modelled on Notion's bar: the title, the status as a stamp with its dot, the share of sub-tasks done on a ring. */
function BarText({ bar }: { bar: ChartBar }) {
  return (
    <>
      <span className={bar.done ? DONE_TITLE : TITLE}>{bar.parentTitle ? `↳ ${bar.title}` : bar.title}</span>
      <span className="status-stamp flex flex-none items-center gap-1 px-1.5 text-11 whitespace-nowrap">
        <svg aria-hidden="true" viewBox="0 0 8 8" className="size-2 flex-none fill-(--status,var(--color-muted))">
          <circle cx="4" cy="4" r="4" />
        </svg>
        {bar.status}
      </span>
      {bar.progress && <ProgressRing done={bar.progress.done} total={bar.progress.total} />}
    </>
  );
}

const RING_RADIUS = 6;
const RING_DIAMETER = 12;
const RING_LENGTH = Math.PI * RING_DIAMETER;

function ProgressRing({ done, total }: { done: number; total: number }) {
  const copy = useSharedMessages().projects;
  const share = done / total;
  return (
    <span title={copy.subtasks(done, total)} className="flex flex-none items-center gap-1.5 text-11 whitespace-nowrap">
      {copy.subtaskShare(Math.round(share * 100))}
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 flex-none -rotate-90 fill-none stroke-2">
        <circle cx="8" cy="8" r={RING_RADIUS} className="stroke-line" />
        <circle
          cx="8"
          cy="8"
          r={RING_RADIUS}
          className="stroke-(--status,var(--color-accent))"
          strokeDasharray={`${share * RING_LENGTH} ${RING_LENGTH}`}
        />
      </svg>
    </span>
  );
}
