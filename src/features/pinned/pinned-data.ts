import type Database from 'better-sqlite3';
import GithubSlugger, { slug as slugOf } from 'github-slugger';
import type { PinnedProject, VaultSettings } from '@/settings/settings';
import type { PinnedView } from '@/settings/user-config';
import { decodeSegments, noteHref } from '@/shared/routes';
import type { PropertyValue } from '@/vault-index/frontmatter';
import { defaultColumns, folderBoard, type Task } from '@/vault-index/projects';
import { statusColors } from '@/shared/ui/status-colors';
import { followUpsDue, localDay, type DatedTask, type FollowUp } from './task-days';

/** A project the config pins as a header tab (ADR 0012), with the address of its page. */
export interface PinnedTab extends PinnedProject {
  slug: string;
  href: string;
}

export interface PinnedTask extends DatedTask {
  href: string;
  /** The status as the note writes it (a number stays one), which a change must expect. */
  rawStatus: PropertyValue;
}

export interface PinnedData {
  /** Null when the folder holds no note yet. */
  project: { name: string; folder: string; note: string | null; noteHref: string | null } | null;
  /** Where the project note goes, for a page that says what to create. */
  expectedNote: string;
  /** The board's columns; those a new board would get when there is no project yet. */
  columns: string[];
  tasks: PinnedTask[];
  /** Each column's colour, as a CSS value (ADR 0016). */
  colors: Record<string, string>;
  /** Tasks per column, empty columns included. */
  counts: { status: string; count: number }[];
  followUps: FollowUp<PinnedTask>[];
}

/** The tab at this address, which the router may give encoded or not. */
export function findPinnedTab(settings: VaultSettings, param: string): PinnedTab | null {
  const slug = decodeSegments([param]);
  return pinnedTabs(settings).find((tab) => tab.slug === slug) ?? null;
}

/** The tabs the config pins, in its order; a tab's address is its label as a slug, unique among them. */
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

/** The view an address asks for (`?view=`) when the tab offers it, else the one the tab opens on. */
export function pickView(tab: PinnedProject, requested: string | string[] | undefined): PinnedView {
  return pinnedViews(tab).find((view) => view === requested) ?? tab.view;
}

/** The views a tab offers: the follow-ups only once it sets days for a status. */
export function pinnedViews(tab: PinnedProject): PinnedView[] {
  return Object.keys(tab.followUp).length > 0 ? ['arrivals', 'history', 'followUps'] : ['arrivals', 'history'];
}

/** A pinned tab's project as its page shows it, on the given day. */
export function getPinnedData(
  db: Database.Database,
  settings: VaultSettings,
  { tab, today }: { tab: PinnedTab; today: Date },
): PinnedData {
  const expectedNote = `${tab.folder}/${tab.folder.split('/').pop()}.md`;
  const board = folderBoard(db, settings, tab.folder);
  if (!board) {
    const columns = settings.projects.columns ?? defaultColumns(settings.locale);
    return {
      project: null,
      expectedNote,
      columns,
      colors: statusColors(columns, tab.colors),
      tasks: [],
      counts: [],
      followUps: [],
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
    columns: board.columns,
    colors: statusColors(board.columns, tab.colors),
    tasks,
    counts: board.columns.map((status) => ({ status, count: tasks.filter((task) => task.status === status).length })),
    followUps: followUpsDue(tasks, tab.followUp, localDay(today)),
  };
}

/** The board's tasks with what the views need: the day their note was modified, their raw status, their page. */
function datedTasks(db: Database.Database, tasks: Task[]): PinnedTask[] {
  const modifiedAt = db.prepare('SELECT mtime_ms FROM notes WHERE path = ?').pluck();
  return tasks.map(({ path, title, status, properties }) => ({
    path,
    title,
    status,
    properties,
    rawStatus: properties.status,
    href: noteHref(path),
    modified: localDay(new Date(modifiedAt.get(path) as number)),
  }));
}
