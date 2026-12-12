import type Database from 'better-sqlite3';
import type { VaultSettings } from '@/settings/settings';
import type { Properties } from './frontmatter';
import { createLinkResolver } from './link-resolver';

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

export interface ProjectBoard {
  project: ProjectSummary;
  /** Column names in order: the project's, the config's or the defaults, then any status none of them names. */
  columns: string[];
  tasks: Task[];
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

const statusOf = (properties: Properties): string | null => {
  const status = properties.status;
  if (typeof status === 'number') return String(status);
  return typeof status === 'string' && status.trim() ? status.trim() : null;
};
const columnsOf = (properties: Properties | undefined): string[] | null => {
  const columns = properties?.columns;
  if (!Array.isArray(columns)) return null;
  const names = columns.filter((c): c is string | number => typeof c === 'string' || typeof c === 'number').map((c) => String(c).trim()).filter(Boolean);
  return names.length > 0 ? names : null;
};
/** `[[Folder/Note#Heading|alias]]` → `Folder/Note`. */
const linkTarget = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const inner = value.trim().replace(/^\[\[/, '').replace(/\]\]$/, '');
  const target = inner.split('|')[0].split('#')[0].trim();
  return target || null;
};

/** Every folder that holds a note, and each of their ancestors. */
function allFolders(db: Database.Database): string[] {
  const folders = new Set<string>();
  for (const folder of db.prepare('SELECT DISTINCT folder FROM notes').pluck().all() as string[]) {
    const parts = folder.split('/');
    for (let i = 1; i <= parts.length; i++) if (parts[0]) folders.add(parts.slice(0, i).join('/'));
  }
  return [...folders];
}

/** The folder the config names, else the shallowest folder called projects or projets, else null. */
export function findProjectsFolder(db: Database.Database, settings: VaultSettings): string | null {
  if (settings.projects.folder) return settings.projects.folder;
  const found = allFolders(db)
    .filter((f) => PROJECTS_FOLDER_NAMES.includes((f.split('/').pop() ?? '').normalize('NFC').toLowerCase()))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  return found[0] ?? null;
}

function notesUnder(db: Database.Database, folder: string): NoteRow[] {
  const escaped = folder.replace(/[\\%_]/g, '\\$&');
  return db
    .prepare("SELECT path, title, folder, properties FROM notes WHERE folder = ? OR folder LIKE ? ESCAPE '\\' ORDER BY title COLLATE NOCASE, path")
    .all(folder, `${escaped}/%`) as NoteRow[];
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
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
    .map(([name, rows]) => {
      const folder = `${root}/${name}`;
      const notePath = `${folder}/${name}.md`;
      const note = rows.some((r) => r.path === notePath) ? notePath : null;
      const tasks = rows.filter((r) => r.path !== note && statusOf(JSON.parse(r.properties)) !== null).length;
      return { summary: { name, folder, note, tasks }, rows };
    });
}

/** The projects of the vault, by name; none without a projects folder. */
export function listProjects(db: Database.Database, settings: VaultSettings): ProjectSummary[] {
  const root = findProjectsFolder(db, settings);
  return root ? summaries(db, root).map((p) => p.summary) : [];
}

/** One project's board, or null when the folder is not a project. */
export function projectBoard(db: Database.Database, settings: VaultSettings, folder: string): ProjectBoard | null {
  const root = findProjectsFolder(db, settings);
  if (!root) return null;
  const found = summaries(db, root).find((p) => p.summary.folder === folder);
  if (!found) return null;
  return boardOf(db, settings, found.summary, found.rows);
}

function boardOf(db: Database.Database, settings: VaultSettings, summary: ProjectSummary, rows: NoteRow[]): ProjectBoard {

  const resolve = createLinkResolver(db.prepare('SELECT path FROM notes').pluck().all() as string[]);
  const parsed = rows.map((r) => ({ ...r, props: JSON.parse(r.properties) as Properties }));
  const tasks: Task[] = parsed
    .filter((r) => r.path !== summary.note && statusOf(r.props) !== null)
    .map((r) => ({ path: r.path, title: r.title, status: statusOf(r.props)!, properties: r.props, parent: null, subtasks: [] }));
  const byPath = new Map(tasks.map((t) => [t.path, t]));
  for (const t of tasks) {
    const target = linkTarget(t.properties.parent);
    const parentPath = target ? resolve(target, t.path) : null;
    const parent = parentPath && parentPath !== t.path ? byPath.get(parentPath) : undefined;
    if (!parent) continue;
    t.parent = parent.path;
    parent.subtasks.push(t.path);
  }
  // A loop of parents (A under B under A) would leave no task of it at the top: cut it where it closes.
  for (const t of tasks) {
    const seen = new Set([t.path]);
    for (let up = t.parent; up; up = byPath.get(up)?.parent ?? null) {
      if (up === t.path || seen.has(up)) {
        if (up === t.path) {
          const parent = byPath.get(t.parent!)!;
          parent.subtasks = parent.subtasks.filter((p) => p !== t.path);
          t.parent = null;
        }
        break;
      }
      seen.add(up);
    }
  }
  for (const t of tasks) t.subtasks.sort((a, b) => a.localeCompare(b));

  const projectProps = parsed.find((r) => r.path === summary.note)?.props;
  const columns = [...(columnsOf(projectProps) ?? settings.projects.columns ?? defaultColumns(settings.locale))];
  for (const t of tasks) if (!columns.includes(t.status)) columns.push(t.status);

  return { project: summary, columns, tasks };
}

/**
 * Any folder of the vault read as a project (ADR 0011): a pinned project may live outside the
 * projects folder. Its project note is `<folder>/<name>.md`; null when the folder holds no note.
 */
export function folderBoard(db: Database.Database, settings: VaultSettings, folder: string): ProjectBoard | null {
  // SQLite's LIKE ignores case: keep the folder as the config writes it, as shelves do and as the write guard does.
  const rows = notesUnder(db, folder).filter((r) => r.folder === folder || r.folder.startsWith(`${folder}/`));
  if (rows.length === 0) return null;
  const name = folder.split('/').pop() ?? folder;
  const notePath = `${folder}/${name}.md`;
  const note = rows.some((r) => r.path === notePath) ? notePath : null;
  const tasks = rows.filter((r) => r.path !== note && statusOf(JSON.parse(r.properties)) !== null).length;
  return boardOf(db, settings, { name, folder, note, tasks }, rows);
}
