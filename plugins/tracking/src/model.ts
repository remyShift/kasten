import { statusColors } from './colors';
import { followUpsDue, localDay, type DatedTask, type FollowUp } from './task-days';
import { pinnedViewSettings, type PinnedView, type PinnedViewSettings } from './view-settings';
import type { Properties, PropertyValue, Task } from './vault-types';

/** What `listNotes` answers (ADR 0031). */
export interface Listing {
  notes: { path: string; title: string; properties: Properties; modified: number }[];
  /** The folder's statuses as its board reads them. */
  statuses: string[];
}

export type TrackedTask = Task & DatedTask;

export interface Tracking {
  /** Null when the folder holds no note yet. */
  project: { name: string; folder: string; note: string | null } | null;
  expectedNote: string;
  columns: string[];
  tasks: TrackedTask[];
  /** CSS values. */
  colors: Record<string, string>;
  counts: { status: string; count: number }[];
  followUps: FollowUp<TrackedTask>[];
  /** Days a task may stay in a status before a follow-up is due (ADR 0021). */
  followUp: Record<string, number>;
  /** The follow-ups only once the project note sets days for a status. */
  views: PinnedView[];
  /** The project note's, when the tab offers it. */
  view: PinnedView;
}

const ALWAYS_OFFERED = ['arrivals', 'history'] as const satisfies PinnedView[];

export function trackingOf(listing: Listing, folder: string, today: Date): Tracking {
  const name = folder.split('/').pop() ?? folder;
  const expectedNote = `${folder}/${name}.md`;
  const projectNote = listing.notes.find((note) => note.path === expectedNote) ?? null;
  const { colors, ...viewSettings } = pinnedViewSettings(projectNote?.properties);
  const offered = offeredViews(viewSettings);
  const columns = listing.statuses;
  const tasks = tasksOf(listing, expectedNote);
  return {
    project: listing.notes.length > 0 ? { name, folder, note: projectNote?.path ?? null } : null,
    expectedNote,
    columns,
    tasks,
    colors: statusColors(columns, colors),
    // A folder with no note yet shows no count, as the pinned tab does.
    counts: listing.notes.length > 0 ? countsByStatus(columns, tasks) : [],
    followUps: followUpsDue(tasks, offered.followUp, localDay(today)),
    ...offered,
  };
}

function countsByStatus(columns: string[], tasks: TrackedTask[]): Tracking['counts'] {
  return columns.map((status) => ({ status, count: tasks.filter((task) => task.status === status).length }));
}

export function pickView(tracking: Pick<Tracking, 'views' | 'view'>, requested: string | null): PinnedView {
  return tracking.views.find((view) => view === requested) ?? tracking.view;
}

function offeredViews({ view, followUp }: Omit<PinnedViewSettings, 'colors'>) {
  const views: PinnedView[] = Object.keys(followUp).length > 0 ? [...ALWAYS_OFFERED, 'followUps'] : [...ALWAYS_OFFERED];
  return { followUp, views, view: views.includes(view) ? view : ALWAYS_OFFERED[0] };
}

/** As Kasten's index reads them: a status that is a number counts, an empty one does not. */
function tasksOf(listing: Listing, projectNote: string): TrackedTask[] {
  return listing.notes
    .flatMap((note): TrackedTask[] => {
      const rawStatus = note.properties.status;
      const status = note.path === projectNote ? null : statusOf(rawStatus);
      if (status === null || rawStatus === undefined) return [];
      const { path, title, properties } = note;
      return [{ path, title, status, rawStatus, properties, modified: localDay(new Date(note.modified)) }];
    })
    .toSorted(byTitle);
}

function statusOf(status: PropertyValue | undefined): string | null {
  if (typeof status === 'number') return String(status);
  return typeof status === 'string' && status.trim() ? status.trim() : null;
}

/** By code unit, as Kasten orders a board, whatever the reader's locale. */
function byTitle(left: Task, right: Task): number {
  return byCodeUnit(left.title.toLowerCase(), right.title.toLowerCase()) || byCodeUnit(left.path, right.path);
}

function byCodeUnit(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
