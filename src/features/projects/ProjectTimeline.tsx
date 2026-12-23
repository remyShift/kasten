'use client';

import { formatDate, parseDate } from '@/shared/dates';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import { statusColorToken } from '@/shared/ui/status-colors';
import { ProjectPage, type ProjectPageProps } from './ProjectPage';
import type { BoardView } from './projects-data';
import { useProjectsHost } from './projects-host';
import { timelineView, type TimelineView } from './timeline';
import { TimelineChart, type ChartBar, type ChartView, type ListedTask } from './TimelineChart';

interface ProjectTimelineProps extends ProjectPageProps {
  /** The properties a task's bar runs between, as the settings name them. */
  dates: { start: string; end: string };
  today: Date;
}

/** A project's timeline and its panel: the site's page, and the one the Obsidian plugin draws (ADR 0041). */
export function ProjectTimeline({ board, dates, today, opened, text }: ProjectTimelineProps) {
  const messages = useSharedMessages();
  const { links, dateNotation } = useProjectsHost();
  const view = timelineView(board.tasks, { ...dates, notation: dateNotation }, today);
  const peekHref = (path: string) => links.peek(board.name, 'timeline', path);
  // Tasks dated only beyond the timeline's reach are listed apart: the timeline is not empty, only far.
  const noDatedTask = view.rows.length === 0 && view.farOff.length === 0;
  return (
    <ProjectPage board={board} view="timeline" opened={opened} text={text}>
      <TimelineChart
        label={messages.projects.timelineLabel(board.name)}
        view={chartView(view, messages)}
        bars={barsOf(view, board, { messages, peekHref })}
        unscheduled={view.unscheduled.map((task): ListedTask => ({ ...task, href: peekHref(task.path) }))}
        farOff={view.farOff.map((task): ListedTask => ({ ...task, href: peekHref(task.path) }))}
        opened={opened?.kind === 'task' ? opened.card.path : null}
        empty={noDatedTask ? messages.projects.emptyTimelineHint(dates.start, dates.end, dateNotation.format) : null}
      />
    </ProjectPage>
  );
}

const isoDate = (iso: string) =>
  parseDate(iso, iso.length === 'YYYY-MM'.length ? 'YYYY-MM' : 'YYYY-MM-DD') ?? new Date(iso);

function chartView(view: TimelineView, messages: SharedMessages): ChartView {
  return {
    days: view.days,
    today: view.today,
    axis: view.axis,
    months: view.months.map((month) => ({
      label: formatDate(isoDate(month.month), messages.dates.month, messages.locale),
      offset: month.offset,
      length: month.length,
    })),
  };
}

function barsOf(
  view: TimelineView,
  board: BoardView,
  { messages, peekHref }: { messages: SharedMessages; peekHref: (path: string) => string },
): ChartBar[] {
  const cards = new Map(board.columns.flatMap((column) => column.cards).map((card) => [card.path, card]));
  const day = (iso: string) => formatDate(isoDate(iso), messages.dates.day, messages.locale);
  return view.rows.map((row) => {
    const card = cards.get(row.path);
    return {
      path: row.path,
      title: row.title,
      status: row.status,
      offset: row.offset,
      length: row.length,
      parentTitle: card?.parent?.title ?? null,
      done: row.status === board.doneColumn,
      progress: card?.subtasks ?? null,
      color: colorOf(board, row.status),
      href: peekHref(row.path),
      label: messages.projects.bar(row.title, day(row.from), day(row.to)),
    };
  });
}

function colorOf(board: BoardView, status: string): string | null {
  const color = Object.hasOwn(board.columnColors, status) ? board.columnColors[status] : undefined;
  return color ? statusColorToken(color) : null;
}
