import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { formatDate, parseDate } from '@/shared/dates';
import type { Messages } from '@/shared/i18n/fr';
import { getMessages } from '@/shared/i18n/server';
import { statusColorToken } from '@/shared/ui/status-colors';
import { projectFromSegment, projectTimelineHref } from '@/shared/routes';
import { getIndex } from '@/vault-index/index-service';
import { peekView } from './peek-data';
import { PeekSlot } from './PeekSlot';
import { ProjectHeader } from './ProjectHeader';
import { boardView, type BoardView } from './projects-data';
import { timelineToday, timelineView, type TimelineView } from './timeline';
import { TimelineChart, type ChartBar, type ChartView, type ListedTask } from './TimelineChart';

const isoDate = (iso: string) =>
  parseDate(iso, iso.length === 'YYYY-MM'.length ? 'YYYY-MM' : 'YYYY-MM-DD') ?? new Date(iso);

/** The task or note `peek` names opens in a panel beside the timeline (ADR 0015). */
export async function TimelinePage({ segment, peek }: { segment: string; peek: string | null }) {
  const messages = await getMessages();
  await connection();
  const index = getIndex();
  const board = await boardView(index.db, index.settings, projectFromSegment(segment));
  if (!board) notFound();
  const opened = peek ? await peekView(index, board, peek) : null;
  const here = projectTimelineHref(board.name);
  return (
    <main className="mx-auto max-w-page px-gutter pt-5 pb-16">
      <ProjectHeader
        messages={messages}
        board={board}
        view="timeline"
        opened={opened?.kind === 'note' ? opened.note.path : null}
      />
      <div className="mt-5 grid grid-cols-1 items-start gap-5 has-[aside]:grid-cols-[minmax(0,1fr)_minmax(380px,520px)]">
        <Timeline
          messages={messages}
          board={board}
          dates={index.settings.projects.timeline}
          place={{ here, opened: opened?.kind === 'task' ? opened.card.path : null }}
        />
        {opened && (
          <PeekSlot messages={messages} board={board} opened={opened} readingView={index.settings} closeHref={here} />
        )}
      </div>
    </main>
  );
}

function Timeline({
  messages,
  board,
  dates,
  place,
}: {
  messages: Messages;
  board: BoardView;
  dates: { start: string; end: string };
  place: { here: string; opened: string | null };
}) {
  const view = timelineView(board.tasks, dates, timelineToday());
  const peekHref = (path: string) => `${place.here}?peek=${encodeURIComponent(path)}`;
  // Tasks dated only beyond the timeline's reach are listed apart: the timeline is not empty, only far.
  const noDatedTask = view.rows.length === 0 && view.farOff.length === 0;
  return (
    <div className="min-w-0">
      <TimelineChart
        label={messages.projects.timelineLabel(board.name)}
        view={chartView(view, messages)}
        bars={barsOf(view, board, { messages, peekHref })}
        unscheduled={view.unscheduled.map((task): ListedTask => ({ ...task, href: peekHref(task.path) }))}
        farOff={view.farOff.map((task): ListedTask => ({ ...task, href: peekHref(task.path) }))}
        opened={place.opened}
        empty={noDatedTask ? messages.projects.emptyTimelineHint(dates.start, dates.end) : null}
      />
    </div>
  );
}

function chartView(view: TimelineView, messages: Messages): ChartView {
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
  { messages, peekHref }: { messages: Messages; peekHref: (path: string) => string },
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
