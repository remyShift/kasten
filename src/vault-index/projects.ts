import { pluck, type Database, selectAll } from './sqlite';
import type { VaultSettings } from '@/settings/settings';
import { MAX_COLUMNS } from '@/shared/limits';
import type { Properties, PropertyValue } from './frontmatter';
import { createLinkResolver, type LinkResolver } from './link-resolver';
import { byTitle } from './task-order';

/**
 * Projects and their tasks, read from the index (ADR 0010). A project is a subfolder of the
 * projects folder; a task is any note inside it with a `status` property, so the same notes show
 * as a board here and in an Obsidian Bases kanban view.
 */

export interface ProjectSummary {
  name: string;
  folder: string;
  /** The project note (`<folder>/<name>.md`), where the project keeps its own settings, if there is one. */
  note: string | null;
  tasks: number;
}

export interface Task {
  path: string;
  title: string;
  status: string;
  /** The status as the note writes it (a number stays one), which a change must expect. */
  rawStatus: PropertyValue;
  properties: Properties;
  /** The task this one is a sub-task of, from its `parent` property, when that names a task of the same project. */
  parent: string | null;
  subtasks: string[];
}

/** A note of a project that is not a task: the project note, or any other note its folder holds. */
export interface ProjectNote {
  path: string;
  title: string;
  properties: Properties;
}

export interface ProjectBoard {
  project: ProjectSummary;
  /** Column names in order: the project's, the config's or the defaults, then any status none of them names. */
  columns: string[];
  /** The same before the cut at `MAX_COLUMNS` (ADR 0027): a pinned tab lists tasks, not columns, and counts them all. */
  statuses: string[];
  /**
   * The columns the project note, the config or the defaults name, even past `MAX_COLUMNS`: those
   * a change of columns starts from, so the extra ones can be removed (ADR 0027).
   */
  ownColumns: string[];
  /** The last of the board's own columns shown, not one a stray status opened: a task there counts as done. */
  doneColumn: string;
  /** What a board wider than `MAX_COLUMNS` leaves out (ADR 0027): its last columns, and the tasks they hold, which stay in `tasks`. */
  hidden: { columns: number; tasks: number };
  /** The project note's properties (its `columns`, its `template`...), none without a project note. */
  properties: Properties;
  tasks: Task[];
  /** The project's notes that are not tasks, its project note first, then by title. */
  notes: ProjectNote[];
}

const PROJECTS_FOLDER_NAMES = ['projects', 'projets'];
// The Tracking plugin knows these by name (its src/model.ts, in the registry's repository, ADR 0036).
const ENGLISH_COLUMNS = ['To do', 'In progress', 'Done'];
const DEFAULT_COLUMNS: Record<string, string[]> = {
  en: ENGLISH_COLUMNS,
  fr: ['À faire', 'En cours', 'Fait'],
};

const language = (locale: string) => locale.toLowerCase().split(/[-_]/)[0] ?? '';

export function defaultColumns(locale: string): string[] {
  return [...(DEFAULT_COLUMNS[language(locale)] ?? ENGLISH_COLUMNS)];
}

export function projectsFolderName(locale: string): string {
  return language(locale) === 'fr' ? 'Projets' : 'Projects';
}

interface NoteRow {
  path: string;
  title: string;
  folder: string;
  properties: string;
}

type ParsedRow = NoteRow & { props: Properties };

const statusOf = (properties: Properties): string | null => {
  const status = properties.status;
  if (typeof status === 'number') return String(status);
  return typeof status === 'string' && status.trim() ? status.trim() : null;
};
const columnsOf = (properties: Properties | undefined): string[] | null => {
  const columns = properties?.columns;
  if (!Array.isArray(columns)) return null;
  const names = columns
    .filter((column): column is string | number => typeof column === 'string' || typeof column === 'number')
    .map((column) => String(column).trim())
    .filter(Boolean);
  return names.length > 0 ? names : null;
};
/** `[[Folder/Note#Heading|alias]]` → `Folder/Note`. */
export const linkTarget = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const inner = value.trim().replace(/^\[\[/, '').replace(/\]\]$/, '');
  const [beforeAlias = ''] = inner.split('|');
  const [target = ''] = beforeAlias.split('#');
  return target.trim() || null;
};

export function findProjectsFolder(db: Database, settings: VaultSettings): string | null {
  if (settings.projects.folder) return settings.projects.folder;
  const found = allFolders(db)
    .filter(isProjectsFolder)
    .toSorted((left, right) => depthOf(left) - depthOf(right) || left.localeCompare(right));
  return found[0] ?? null;
}

const isProjectsFolder = (folder: string) =>
  PROJECTS_FOLDER_NAMES.includes((folder.split('/').pop() ?? '').normalize('NFC').toLowerCase());
const depthOf = (folder: string) => folder.split('/').length;

function allFolders(db: Database): string[] {
  const noteFolders = pluck(db.prepare('SELECT DISTINCT folder FROM notes')).all() as string[];
  return [...new Set(noteFolders.flatMap(folderAndAncestors))];
}

/** `a/b/c` → `a`, `a/b`, `a/b/c`; nothing for the vault root. */
function folderAndAncestors(folder: string): string[] {
  const parts = folder.split('/');
  if (!parts[0]) return [];
  return parts.map((_, depth) => parts.slice(0, depth + 1).join('/'));
}

/**
 * The notes in a folder and below it, the folder matched as written: SQLite's LIKE ignores case, so
 * its candidates are checked again, as shelves and the write guard match folders.
 */
function notesUnder(db: Database, folder: string): NoteRow[] {
  const escaped = folder.replace(/[\\%_]/g, '\\$&');
  const candidates = selectAll<NoteRow>(
    db.prepare(
      "SELECT path, title, folder, properties FROM notes WHERE folder = ? OR folder LIKE ? ESCAPE '\\' ORDER BY title COLLATE NOCASE, path",
    ),
    folder,
    `${escaped}/%`,
  );
  return candidates.filter((row) => row.folder === folder || row.folder.startsWith(`${folder}/`));
}

function summaries(db: Database, root: string): { summary: ProjectSummary; rows: NoteRow[] }[] {
  const byProject = new Map<string, NoteRow[]>();
  for (const row of notesUnder(db, root)) {
    if (row.folder === root) continue;
    const [name = ''] = row.folder.slice(root.length + 1).split('/');
    const rows = byProject.get(name);
    if (rows) rows.push(row);
    else byProject.set(name, [row]);
  }
  return [...byProject]
    .toSorted(([left], [right]) => left.localeCompare(right, undefined, { sensitivity: 'base' }))
    .map(([name, rows]) => {
      const folder = `${root}/${name}`;
      const notePath = `${folder}/${name}.md`;
      const note = rows.some((row) => row.path === notePath) ? notePath : null;
      const tasks = rows.filter((row) => row.path !== note && statusOf(JSON.parse(row.properties)) !== null).length;
      return { summary: { name, folder, note, tasks }, rows };
    });
}

export function listProjects(db: Database, settings: VaultSettings): ProjectSummary[] {
  const root = findProjectsFolder(db, settings);
  return root ? summaries(db, root).map((project) => project.summary) : [];
}

/** A note at the root of the projects folder, beside the projects: never a task nor a project's. */
export interface RootNote {
  path: string;
  title: string;
}

export function rootNotes(db: Database, settings: VaultSettings): RootNote[] {
  const root = findProjectsFolder(db, settings);
  if (!root) return [];
  return notesUnder(db, root)
    .filter((row) => row.folder === root)
    .map((row) => ({ path: row.path, title: row.title }));
}

export function projectBoard(db: Database, settings: VaultSettings, folder: string): ProjectBoard | null {
  const root = findProjectsFolder(db, settings);
  if (!root) return null;
  const found = summaries(db, root).find((project) => project.summary.folder === folder);
  if (!found) return null;
  return boardOf(db, settings, found);
}

/**
 * Any folder of the vault read as a project (ADR 0012): a pinned project may live outside the
 * projects folder. Its project note is `<folder>/<name>.md`; null when the folder holds no note.
 */
export function folderBoard(db: Database, settings: VaultSettings, folder: string): ProjectBoard | null {
  const rows = notesUnder(db, folder);
  if (rows.length === 0) return null;
  const name = folder.split('/').pop() ?? folder;
  const notePath = `${folder}/${name}.md`;
  const note = rows.some((row) => row.path === notePath) ? notePath : null;
  const tasks = rows.filter((row) => row.path !== note && statusOf(JSON.parse(row.properties)) !== null).length;
  return boardOf(db, settings, { summary: { name, folder, note, tasks }, rows });
}

function boardOf(
  db: Database,
  settings: VaultSettings,
  { summary, rows }: { summary: ProjectSummary; rows: NoteRow[] },
): ProjectBoard {
  const parsed: ParsedRow[] = rows.map((row) => ({ ...row, props: JSON.parse(row.properties) as Properties }));
  const tasks = tasksOf(parsed, summary.note);
  const notes = notesOf(parsed, summary.note, new Set(tasks.map((task) => task.path)));
  attachToParents(tasks, createLinkResolver(pluck(db.prepare('SELECT path FROM notes')).all() as string[]));

  const properties = parsed.find((row) => row.path === summary.note)?.props ?? {};
  // A column named twice is kept once, where it first appears: a board has one column per status.
  const configured = [
    ...new Set(columnsOf(properties) ?? settings.projects.columns ?? defaultColumns(settings.locale)),
  ];
  const all = boardColumns(configured, tasks);
  const columns = all.slice(0, MAX_COLUMNS);
  return {
    project: summary,
    columns,
    statuses: all,
    ownColumns: configured,
    // Never empty: the project note, the config and the defaults each give one column at least.
    doneColumn: configured.slice(0, MAX_COLUMNS).at(-1)!,
    hidden: {
      columns: all.length - columns.length,
      tasks: tasks.filter((task) => !columns.includes(task.status)).length,
    },
    properties,
    tasks,
    notes,
  };
}

/** The notes that are not tasks, the project note first; the rows come sorted by title. */
function notesOf(rows: ParsedRow[], projectNote: string | null, tasks: Set<string>): ProjectNote[] {
  const notes = rows
    .filter((row) => !tasks.has(row.path))
    .map((row) => ({ path: row.path, title: row.title, properties: row.props }));
  return notes.toSorted((left, right) => Number(right.path === projectNote) - Number(left.path === projectNote));
}

function tasksOf(rows: ParsedRow[], projectNote: string | null): Task[] {
  const tasks = rows.flatMap((row) => {
    const status = row.path === projectNote ? null : statusOf(row.props);
    const rawStatus = row.props.status;
    if (status === null || rawStatus === undefined) return [];
    return [{ path: row.path, title: row.title, status, rawStatus, properties: row.props, parent: null, subtasks: [] }];
  });
  return tasks.toSorted(byTitle);
}

function attachToParents(tasks: Task[], resolve: LinkResolver): void {
  const byPath = new Map(tasks.map((task) => [task.path, task]));
  for (const task of tasks) {
    const parent = parentTask(task, byPath, resolve);
    if (!parent) continue;
    task.parent = parent.path;
    parent.subtasks.push(task.path);
  }
  // A loop of parents (A under B under A) would leave no task of it at the top: cut it where it closes.
  for (const task of tasks) {
    if (!closesParentLoop(task, byPath)) continue;
    const parent = task.parent ? byPath.get(task.parent) : undefined;
    if (parent) parent.subtasks = parent.subtasks.filter((path) => path !== task.path);
    task.parent = null;
  }
  for (const task of tasks) task.subtasks = task.subtasks.toSorted((left, right) => left.localeCompare(right));
}

function parentTask(task: Task, byPath: Map<string, Task>, resolve: LinkResolver): Task | undefined {
  const target = linkTarget(task.properties.parent);
  const parentPath = target ? resolve(target, task.path) : null;
  return parentPath && parentPath !== task.path ? byPath.get(parentPath) : undefined;
}

/** True only when the parents lead back to this task, not to a loop further up. */
function closesParentLoop(task: Task, byPath: Map<string, Task>): boolean {
  const seen = new Set([task.path]);
  for (let ancestor = task.parent; ancestor; ancestor = byPath.get(ancestor)?.parent ?? null) {
    if (seen.has(ancestor)) return ancestor === task.path;
    seen.add(ancestor);
  }
  return false;
}

function boardColumns(configured: string[], tasks: Task[]): string[] {
  const columns = [...configured];
  for (const task of tasks) if (!columns.includes(task.status)) columns.push(task.status);
  return columns;
}
