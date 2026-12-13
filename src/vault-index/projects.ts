import type Database from 'better-sqlite3';
import type { VaultSettings } from '@/settings/settings';
import type { Properties } from './frontmatter';
import { createLinkResolver, type LinkResolver } from './link-resolver';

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
  /** The last of the board's own columns, not one a stray status opened: a task there counts as done. */
  doneColumn: string;
  /** The project note's properties (its `columns`, its `template`...), none without a project note. */
  properties: Properties;
  tasks: Task[];
  /** The project's notes that are not tasks, its project note first, then by title. */
  notes: ProjectNote[];
}

const PROJECTS_FOLDER_NAMES = ['projects', 'projets'];
const DEFAULT_COLUMNS: Record<string, string[]> = {
  en: ['To do', 'In progress', 'Done'],
  fr: ['À faire', 'En cours', 'Fait'],
};

const language = (locale: string) => locale.toLowerCase().split(/[-_]/)[0];

/** The columns of a board nobody configured, in the language of the vault's names. */
export function defaultColumns(locale: string): string[] {
  return [...(DEFAULT_COLUMNS[language(locale)] ?? DEFAULT_COLUMNS.en)];
}

/** The name to give a projects folder created for this vault. */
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
  const target = inner.split('|')[0].split('#')[0].trim();
  return target || null;
};

/** The folder the config names, else the shallowest folder called projects or projets, else null. */
export function findProjectsFolder(db: Database.Database, settings: VaultSettings): string | null {
  if (settings.projects.folder) return settings.projects.folder;
  const found = allFolders(db)
    .filter(isProjectsFolder)
    .toSorted((left, right) => depthOf(left) - depthOf(right) || left.localeCompare(right));
  return found[0] ?? null;
}

const isProjectsFolder = (folder: string) =>
  PROJECTS_FOLDER_NAMES.includes((folder.split('/').pop() ?? '').normalize('NFC').toLowerCase());
const depthOf = (folder: string) => folder.split('/').length;

/** Every folder that holds a note, and each of their ancestors. */
function allFolders(db: Database.Database): string[] {
  const noteFolders = db.prepare('SELECT DISTINCT folder FROM notes').pluck().all() as string[];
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
function notesUnder(db: Database.Database, folder: string): NoteRow[] {
  const escaped = folder.replace(/[\\%_]/g, '\\$&');
  const candidates = db
    .prepare(
      "SELECT path, title, folder, properties FROM notes WHERE folder = ? OR folder LIKE ? ESCAPE '\\' ORDER BY title COLLATE NOCASE, path",
    )
    .all(folder, `${escaped}/%`) as NoteRow[];
  return candidates.filter((row) => row.folder === folder || row.folder.startsWith(`${folder}/`));
}

function summaries(db: Database.Database, root: string): { summary: ProjectSummary; rows: NoteRow[] }[] {
  const byProject = new Map<string, NoteRow[]>();
  for (const row of notesUnder(db, root)) {
    if (row.folder === root) continue;
    const name = row.folder.slice(root.length + 1).split('/')[0];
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

/** The projects of the vault, by name; none without a projects folder. */
export function listProjects(db: Database.Database, settings: VaultSettings): ProjectSummary[] {
  const root = findProjectsFolder(db, settings);
  return root ? summaries(db, root).map((project) => project.summary) : [];
}

/** A note at the root of the projects folder, beside the projects: never a task nor a project's. */
export interface RootNote {
  path: string;
  title: string;
}

/** The notes at the root of the projects folder, by title; none without a projects folder. */
export function rootNotes(db: Database.Database, settings: VaultSettings): RootNote[] {
  const root = findProjectsFolder(db, settings);
  if (!root) return [];
  return notesUnder(db, root)
    .filter((row) => row.folder === root)
    .map((row) => ({ path: row.path, title: row.title }));
}

/** One project's board, or null when the folder is not a project. */
export function projectBoard(db: Database.Database, settings: VaultSettings, folder: string): ProjectBoard | null {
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
export function folderBoard(db: Database.Database, settings: VaultSettings, folder: string): ProjectBoard | null {
  const rows = notesUnder(db, folder);
  if (rows.length === 0) return null;
  const name = folder.split('/').pop() ?? folder;
  const notePath = `${folder}/${name}.md`;
  const note = rows.some((row) => row.path === notePath) ? notePath : null;
  const tasks = rows.filter((row) => row.path !== note && statusOf(JSON.parse(row.properties)) !== null).length;
  return boardOf(db, settings, { summary: { name, folder, note, tasks }, rows });
}

function boardOf(
  db: Database.Database,
  settings: VaultSettings,
  { summary, rows }: { summary: ProjectSummary; rows: NoteRow[] },
): ProjectBoard {
  const parsed: ParsedRow[] = rows.map((row) => ({ ...row, props: JSON.parse(row.properties) as Properties }));
  const tasks = tasksOf(parsed, summary.note);
  const notes = notesOf(parsed, summary.note, new Set(tasks.map((task) => task.path)));
  attachToParents(tasks, createLinkResolver(db.prepare('SELECT path FROM notes').pluck().all() as string[]));

  const properties = parsed.find((row) => row.path === summary.note)?.props ?? {};
  // A column named twice is kept once, where it first appears: a board has one column per status.
  const configured = [
    ...new Set(columnsOf(properties) ?? settings.projects.columns ?? defaultColumns(settings.locale)),
  ];
  return {
    project: summary,
    columns: boardColumns(configured, tasks),
    doneColumn: configured[configured.length - 1],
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

/** Every note of the project with a status, except the project note itself. */
function tasksOf(rows: ParsedRow[], projectNote: string | null): Task[] {
  return rows.flatMap((row) => {
    const status = row.path === projectNote ? null : statusOf(row.props);
    if (status === null) return [];
    return [{ path: row.path, title: row.title, status, properties: row.props, parent: null, subtasks: [] }];
  });
}

/** Links each task to the task its `parent` property names, then sorts every task's sub-tasks. */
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

/** Whether following the parents up from this task comes back to it. */
function closesParentLoop(task: Task, byPath: Map<string, Task>): boolean {
  const seen = new Set([task.path]);
  for (let ancestor = task.parent; ancestor; ancestor = byPath.get(ancestor)?.parent ?? null) {
    if (seen.has(ancestor)) return ancestor === task.path;
    seen.add(ancestor);
  }
  return false;
}

/** The configured columns, then any status none of them names, in task order. */
function boardColumns(configured: string[], tasks: Task[]): string[] {
  const columns = [...configured];
  for (const task of tasks) if (!columns.includes(task.status)) columns.push(task.status);
  return columns;
}
