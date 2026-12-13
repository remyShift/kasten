import type Database from 'better-sqlite3';
import GithubSlugger, { slug as slugOf } from 'github-slugger';
import type { PinnedProject, VaultSettings } from '@/settings/settings';
import type { PinnedView } from '@/settings/config-values';
import { decodeSegments, noteHref } from '@/shared/routes';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { defaultColumns, folderBoard, type Task } from '@/vault-index/projects';
import { statusColors } from '@/shared/ui/status-colors';
import { followUpsDue, localDay, type DatedTask, type FollowUp } from './task-days';
import { pinnedViewSettings, type PinnedViewSettings } from './view-settings';

/** A project the config pins as a header tab (ADR 0012). */
export interface PinnedTab extends PinnedProject {
  slug: string;
  href: string;
}

export interface PinnedTask extends DatedTask {
  href: string;
  /** As the note writes it (a number stays one): a change must expect it. */
  rawStatus: PropertyValue;
}

export interface PinnedData {
  /** Null when the folder holds no note yet. */
  project: { name: string; folder: string; note: string | null; noteHref: string | null } | null;
  expectedNote: string;
  /** Those a new board would get when there is no project yet. */
  columns: string[];
  tasks: PinnedTask[];
  /** CSS values (ADR 0016). */
  colors: Record<string, string>;
  counts: { status: string; count: number }[];
  followUps: FollowUp<PinnedTask>[];
  /** Days a task may stay in a status before a follow-up is due (ADR 0021). */
  followUp: Record<string, number>;
  /** The follow-ups only once the project note sets days for a status. */
  views: PinnedView[];
  /** The project note's, when the tab offers it. */
  view: PinnedView;
}

/** The router may give the address encoded or not. */
export function findPinnedTab(settings: VaultSettings, param: string): PinnedTab | null {
  const slug = decodeSegments([param]);
  return pinnedTabs(settings).find((tab) => tab.slug === slug) ?? null;
}

export function pinnedTabs(settings: VaultSettings): PinnedTab[] {
  const slugger = new GithubSlugger();
  return settings.projects.pinned.map((pinned, index) => {
    // A label that makes no slug (only punctuation) takes its position. Composed (NFC), as the
    // router's address reads back (`decodeSegments`): the slugger can leave a mark decomposed.
    const base = slugOf(pinned.label.normalize('NFC')).normalize('NFC') || String(index + 1);
    const slug = slugger.slug(base).normalize('NFC');
    return { ...pinned, slug, href: `/pinned/${encodeURIComponent(slug)}` };
  });
}

export function pickView(
  pinned: Pick<PinnedData, 'views' | 'view'>,
  requested: string | string[] | undefined,
): PinnedView {
  return pinned.views.find((view) => view === requested) ?? pinned.view;
}

const ALWAYS_OFFERED = ['arrivals', 'history'] as const satisfies PinnedView[];

export function getPinnedData(
  db: Database.Database,
  settings: VaultSettings,
  { tab, today }: { tab: PinnedTab; today: Date },
): PinnedData {
  const expectedNote = `${tab.folder}/${tab.folder.split('/').pop()}.md`;
  const board = folderBoard(db, settings, tab.folder);
  const { colors, ...viewSettings } = pinnedViewSettings(board?.properties);
  const offered = offeredViews(viewSettings);
  if (!board) {
    const columns = settings.projects.columns ?? defaultColumns(settings.locale);
    return {
      project: null,
      expectedNote,
      columns,
      colors: statusColors(columns, colors),
      tasks: [],
      counts: [],
      followUps: [],
      ...offered,
    };
  }

  const tasks = datedTasks(db, board.tasks);
  const { project } = board;
  return {
    project: {
      name: project.name,
      folder: project.folder,
      note: project.note,
      noteHref: project.note ? noteHref(project.note) : null,
    },
    expectedNote,
    columns: board.statuses,
    colors: statusColors(board.statuses, colors),
    tasks,
    counts: board.statuses.map((status) => ({ status, count: tasks.filter((task) => task.status === status).length })),
    followUps: followUpsDue(tasks, offered.followUp, localDay(today)),
    ...offered,
  };
}

function offeredViews({ view, followUp }: Omit<PinnedViewSettings, 'colors'>) {
  const views: PinnedView[] = Object.keys(followUp).length > 0 ? [...ALWAYS_OFFERED, 'followUps'] : [...ALWAYS_OFFERED];
  return { followUp, views, view: views.includes(view) ? view : ALWAYS_OFFERED[0] };
}

function datedTasks(db: Database.Database, tasks: Task[]): PinnedTask[] {
  const modifiedAt = db.prepare('SELECT mtime_ms FROM notes WHERE path = ?').pluck();
  return tasks.map(({ path, title, status, rawStatus, properties }) => ({
    path,
    title,
    status,
    properties,
    rawStatus,
    href: noteHref(path),
    modified: localDay(new Date(modifiedAt.get(path) as number)),
  }));
}
