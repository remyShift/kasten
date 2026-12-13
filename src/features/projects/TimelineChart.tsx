'use client';

import Link from 'next/link';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';

/** A task as its bar shows it. */
export interface ChartBar {
  path: string;
  title: string;
  status: string;
  /** Days from the start of the timeline to the bar, and the bar's length in days. */
  offset: number;
  length: number;
  /** The task this one is a sub-task of. */
  parentTitle: string | null;
  done: boolean;
  /** How many of its sub-tasks are done, for a parent. */
  progress: { done: number; total: number } | null;
  /** The page with the task open in its panel. */
  href: string;
  /** The bar read aloud: the task and its days. */
  label: string;
}

export interface ChartView {
  days: number;
  today: number | null;
  months: { label: string; offset: number; length: number }[];
  axis: { day: number; weekend: boolean }[];
}

/** A task listed apart from the bars: undated, or dated beyond the timeline's reach. */
export interface ListedTask {
  path: string;
  title: string;
  status: string;
  href: string;
}

const SCALES = ['week', 'month'] as const;
type Scale = (typeof SCALES)[number];
/** The width of a day at each scale, in pixels. */
const DAY_WIDTH: Record<Scale, number> = { week: 44, month: 22 };
/** Below this width, in pixels, a bar's title shows beside it rather than inside. */
const LABEL_MIN_WIDTH = 132;
/** Where today lands once brought into view, as a share of the visible width. */
const TODAY_POSITION = 0.3;
/** Today's line runs through the middle of its day. */
const MIDDLE_OF_DAY = 0.5;
/** Blank rows an empty timeline draws under its note, so it reads as a timeline waiting for tasks. */
const EMPTY_ROWS = 4;
const px = (pixels: number) => `${pixels}px`;

interface TimelineChartProps {
  label: string;
  view: ChartView;
  bars: ChartBar[];
  unscheduled: ListedTask[];
  farOff: ListedTask[];
  opened: string | null;
  /** How a task gets on the timeline, when none has a date yet; null otherwise. */
  empty: string | null;
}

/**
 * A project's tasks along the days, as Notion's timeline shows them: a bar per task carrying its
 * title, status and sub-tasks, a day axis with the weekends shaded and today marked, two scales, and
 * the undated tasks, and those dated beyond its reach, behind buttons. A bar opens its task in the
 * page's panel.
 */
export function TimelineChart({ label, view, bars, unscheduled, farOff, opened, empty }: TimelineChartProps) {
  const copy = useMessages().projects;
  const [scale, setScale] = useState<Scale>('week');
  const scroller = useRef<HTMLDivElement>(null);
  const width = DAY_WIDTH[scale];
  const showToday = useShowToday(scroller, view.today, width);
  return (
    <section aria-label={label} className="paper mt-5">
      <div className="flex min-h-13 flex-wrap items-center gap-3 border-b border-line px-3 py-2">
        <TaskListMenu label={copy.unscheduledCount(unscheduled.length)} tasks={unscheduled} />
        <TaskListMenu label={copy.farOffCount(farOff.length)} tasks={farOff} />
        <ScaleControls scale={scale} onScale={setScale} onToday={showToday} />
      </div>
      <div className="relative">
        <div
          ref={scroller}
          data-scroller
          className="cursor-grab overflow-x-auto data-dragging:cursor-grabbing data-dragging:select-none"
          onPointerDown={startDrag}
        >
          <div className="relative" style={{ width: px(view.days * width) }}>
            <Axis view={view} width={width} />
            <Stripes view={view} width={width} />
            <Rows bars={bars} width={width} opened={opened} blank={empty !== null} />
          </div>
        </div>
        {empty !== null && <EmptyNote hint={empty} />}
      </div>
    </section>
  );
}

/**
 * Scrolls today into view when the timeline opens or changes scale, and on demand, smoothly. Only
 * then: a save that moves the timeline's first day moves today's offset, and leaves the view alone.
 */
function useShowToday(scroller: React.RefObject<HTMLDivElement | null>, today: number | null, width: number) {
  const showNow = useEffectEvent(() => scrollToToday(scroller.current, { today, width, behavior: 'instant' }));
  useEffect(() => showNow(), [width]);
  return () => scrollToToday(scroller.current, { today, width, behavior: 'smooth' });
}

function scrollToToday(
  element: HTMLElement | null,
  { today, width, behavior }: { today: number | null; width: number; behavior: ScrollBehavior },
) {
  if (!element || today === null) return;
  element.scrollTo({ left: Math.max(0, today * width - element.clientWidth * TODAY_POSITION), behavior });
}

/** A row per task with its bar, and blank rows under the note of an empty timeline. */
function Rows({
  bars,
  width,
  opened,
  blank,
}: {
  bars: ChartBar[];
  width: number;
  opened: string | null;
  blank: boolean;
}) {
  return (
    <ol className="relative">
      {bars.map((bar) => (
        <li key={bar.path} className="relative h-11 border-b border-dotted border-line">
          <BarLink bar={bar} width={width} opened={bar.path === opened} />
        </li>
      ))}
      {blank &&
        Array.from({ length: EMPTY_ROWS }, (_, index) => (
          <li key={index} aria-hidden="true" className="h-11 border-b border-dotted border-line" />
        ))}
    </ol>
  );
}

/**
 * Dragging the timeline's background scrolls it along the days, as a hand slides a sheet. A drag
 * that starts on a bar or a button leaves it its click, one on the scrollbar leaves it to the
 * browser; a finger already scrolls the page natively.
 */
function startDrag(event: React.PointerEvent<HTMLDivElement>) {
  if (event.button !== 0 || event.pointerType === 'touch') return;
  if (event.target instanceof Element && event.target.closest('a, button')) return;
  const scroller = event.currentTarget;
  if (onScrollbar(scroller, event.clientY)) return;
  const [startX, startLeft] = [event.clientX, scroller.scrollLeft];
  scroller.setPointerCapture(event.pointerId);
  scroller.setAttribute('data-dragging', '');
  function move(moved: PointerEvent) {
    scroller.scrollTo({ left: startLeft - (moved.clientX - startX), behavior: 'instant' });
  }
  function stop() {
    scroller.removeAttribute('data-dragging');
    scroller.removeEventListener('pointermove', move);
    scroller.removeEventListener('pointerup', stop);
    scroller.removeEventListener('pointercancel', stop);
  }
  scroller.addEventListener('pointermove', move);
  scroller.addEventListener('pointerup', stop);
  scroller.addEventListener('pointercancel', stop);
}

/**
 * A press below the scroller's content, on its horizontal scrollbar: the browser sends it to the
 * scroller too, and a drag of ours would pull the thumb the other way.
 */
function onScrollbar(scroller: HTMLElement, clientY: number): boolean {
  return clientY >= scroller.getBoundingClientRect().top + scroller.clientHeight;
}

/** An index card over the blank rows: the timeline is empty, and how a task gets on it. */
function EmptyNote({ hint }: { hint: string }) {
  const copy = useMessages().projects;
  return (
    // The pointer goes through it, so the timeline under it scrolls and drags like the rest.
    <div className="pointer-events-none absolute inset-x-0 top-14 bottom-0 flex items-center justify-center p-4">
      <div className="card raised max-w-[32em] px-5 py-4 text-center">
        <p className="font-grotesk text-15 font-bold">{copy.emptyTimeline}</p>
        <p className="mt-1.5 text-13 text-muted">{hint}</p>
      </div>
    </div>
  );
}

/** The scales of the timeline and the way back to today. */
function ScaleControls({
  scale,
  onScale,
  onToday,
}: {
  scale: Scale;
  onScale: (scale: Scale) => void;
  onToday: () => void;
}) {
  const copy = useMessages().projects;
  return (
    <>
      <div role="group" aria-label={copy.scaleLabel} className="ml-auto flex gap-1.5">
        {SCALES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={scale === option}
            className="btn btn-sm aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
            onClick={() => onScale(option)}
          >
            {copy.scales[option]}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-sm" onClick={onToday}>
        {copy.todayButton}
      </button>
    </>
  );
}

/** Tasks listed apart, behind a button, each opening in the panel; nothing when there are none. */
function TaskListMenu({ label, tasks }: { label: string; tasks: ListedTask[] }) {
  if (tasks.length === 0) return null;
  return (
    <details className="relative">
      <summary className="btn btn-sm cursor-pointer list-none">{label}</summary>
      <div className="popover left-0 w-80">
        <ul className="dotted-rows *:last:border-b-0">
          {tasks.map((task) => (
            <li key={task.path} className="py-1.5">
              <Link href={task.href} scroll={false} className="block truncate text-14">
                {task.title} <span className="text-12 text-muted">· {task.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/** The months, then each day's number, the weekends shaded and today stamped. */
function Axis({ view, width }: { view: ChartView; width: number }) {
  const copy = useMessages().projects;
  return (
    <div className="border-b border-line">
      <div className="relative h-7">
        {view.months.map((month) => (
          <span
            key={month.offset}
            className="absolute top-0 bottom-0 border-l border-line pt-1.5"
            style={{ left: px(month.offset * width), width: px(month.length * width) }}
          >
            {/* Sticky: the month keeps its name in view while its days scroll past. */}
            <span className="sticky left-0 px-1.5 font-grotesk text-12 font-bold whitespace-nowrap text-muted">
              {month.label}
            </span>
          </span>
        ))}
      </div>
      <ol aria-label={copy.timelineDays} className="flex h-7">
        {view.axis.map((day, index) => (
          <li
            key={index}
            data-weekend={day.weekend || undefined}
            aria-current={index === view.today ? 'date' : undefined}
            className="group flex flex-none items-center justify-center text-11 text-muted data-weekend:bg-paper-shade"
            style={{ width: px(width) }}
          >
            <span className="px-1 group-aria-[current=date]:bg-stamp group-aria-[current=date]:font-bold group-aria-[current=date]:text-card">
              {day.day}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The weekends shaded down the rows, and today's line. */
function Stripes({ view, width }: { view: ChartView; width: number }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-14 bottom-0">
      {view.axis.map(
        (day, index) =>
          day.weekend && (
            <span
              key={index}
              className="absolute top-0 bottom-0 bg-paper-shade"
              style={{ left: px(index * width), width: px(width) }}
            />
          ),
      )}
      {view.today !== null && (
        <span
          className="absolute top-0 bottom-0 w-0.5 bg-stamp opacity-60"
          style={{ left: px((view.today + MIDDLE_OF_DAY) * width) }}
        />
      )}
    </div>
  );
}

/** A task's bar, its title inside when it fits, beside it when the bar is too short. */
function BarLink({ bar, width, opened }: { bar: ChartBar; width: number; opened: boolean }) {
  const barWidth = bar.length * width;
  const inside = barWidth >= LABEL_MIN_WIDTH;
  return (
    <Link
      href={bar.href}
      scroll={false}
      aria-label={bar.label}
      aria-current={opened || undefined}
      className="group absolute top-2 flex h-7 items-center gap-2 text-ink no-underline hover:no-underline"
      style={{ left: px(bar.offset * width) }}
    >
      <span
        data-bar
        data-done={bar.done || undefined}
        className="flex h-full min-w-1.5 flex-none items-center bg-accent px-2 text-on-accent shadow-pile group-hover:translate-px group-hover:shadow-pile-hover group-active:translate-1 group-active:shadow-none group-aria-[current=true]:outline-2 group-aria-[current=true]:outline-offset-2 group-aria-[current=true]:outline-ink data-done:bg-daily"
        style={{ width: px(barWidth) }}
      >
        {inside && (
          // Sticky: a bar that starts off screen keeps its title in view, as long as the bar shows.
          <span className="sticky left-2 flex max-w-full min-w-0 items-center gap-2 overflow-hidden">
            <BarText bar={bar} />
          </span>
        )}
      </span>
      {!inside && <BarText bar={bar} />}
    </Link>
  );
}

function BarText({ bar }: { bar: ChartBar }) {
  return (
    <>
      <span className="truncate font-grotesk text-13 font-bold whitespace-nowrap">
        {bar.parentTitle ? `↳ ${bar.title}` : bar.title}
      </span>
      <span className="flex-none border border-current px-1 text-11 whitespace-nowrap">{bar.status}</span>
      {bar.progress && (
        <span className="flex-none text-11 whitespace-nowrap">
          {bar.progress.done}/{bar.progress.total}
        </span>
      )}
    </>
  );
}
