import { pluck, type Database } from '@/vault-index/sqlite';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { resolveGeneralTemplate, resolveTaskTemplates, type TaskTemplate } from '@/authoring/projects';
import { siteVault } from '@/authoring/site-vault';
import type { StatusColor, TemplateMode } from '@/settings/config-values';
import type { VaultSettings } from '@/settings/settings';
import { obsidianOpenUri } from '@/shared/obsidian-uri';
import { noteHref, projectHref } from '@/shared/routes';
import { columnColorsOf } from '@/vault-index/column-colors';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import { createLinkResolver } from '@/vault-index/link-resolver';
import {
  findProjectsFolder,
  listProjects,
  projectBoard,
  projectsFolderName,
  rootNotes,
  type ProjectBoard,
} from '@/vault-index/projects';

export interface ProjectsOverview {
  root: string | null;
  /** Where a new project goes: the projects folder, or the one its creation will make. */
  createIn: string;
  projects: { name: string; folder: string; href: string; tasks: number; done: number }[];
  /** Notes at the root of the projects folder (ADR 0022). */
  notes: { path: string; title: string; href: string; generalTemplate: boolean }[];
}

export async function projectsOverview(db: Database, settings: VaultSettings): Promise<ProjectsOverview> {
  const root = findProjectsFolder(db, settings);
  const projects = listProjects(db, settings).map((project) => {
    const board = projectBoard(db, settings, project.folder);
    const done = board ? board.tasks.filter((task) => task.status === board.doneColumn).length : 0;
    return { name: project.name, folder: project.folder, href: projectHref(project.name), tasks: project.tasks, done };
  });
  return {
    root,
    createIn: root ?? projectsFolderName(settings.locale),
    projects,
    notes: root ? await rootNotesOf(db, settings, root) : [],
  };
}

async function rootNotesOf(db: Database, settings: VaultSettings, root: string): Promise<ProjectsOverview['notes']> {
  const general = await resolveGeneralTemplate(
    { vault: siteVault(settings.vaultDir), settings },
    { root, folder: root, findNote: linkResolverOf(db, root) },
  );
  const generalPath = general?.content === null ? null : general?.path.normalize('NFC');
  return rootNotes(db, settings).map((note) => ({
    ...note,
    href: noteHref(note.path),
    generalTemplate: note.path.normalize('NFC') === generalPath,
  }));
}

function linkResolverOf(db: Database, from: string) {
  const resolve = createLinkResolver(pluck(db.prepare('SELECT path FROM notes')).all() as string[]);
  return (target: string) => resolve(target, from);
}

export interface CardView {
  path: string;
  title: string;
  href: string;
  /** Trimmed: the card's column. */
  status: string;
  /** The status as the note has it, which a move sends back as the value the user saw. */
  rawStatus: PropertyValue;
  properties: Properties;
  parent: { path: string; title: string } | null;
  subtasks: { done: number; total: number } | null;
}

export interface BoardView {
  name: string;
  folder: string;
  columns: { name: string; cards: CardView[] }[];
  /** The board's own columns, before any a stray status opened, even past `MAX_COLUMNS`. */
  ownColumns: string[];
  doneColumn: string;
  /** The project note's `columns` as written, null when it sets none: what a change of columns expects. */
  columnsSetting: PropertyValue | null;
  /** By column (ADR 0020); a column left out stays kraft. */
  columnColors: Record<string, StatusColor>;
  /** The project note's `colors` as written, null when it sets none: what a change of colours expects. */
  colorsSetting: PropertyValue | null;
  templates: TemplatesView;
  /** Its Bases file (ADR 0013). */
  obsidianView: { path: string; uri: string } | null;
  hidden: ProjectBoard['hidden'];
  /** The tasks the board shows, for the timeline: none of a column past `MAX_COLUMNS` (ADR 0027). */
  tasks: ProjectBoard['tasks'];
  /** Notes that are not tasks, the project note first. */
  notes: ProjectBoard['notes'];
}

export interface TemplateView {
  path: string;
  name: string;
  missing: boolean;
  uri: string;
}

/** What a new task of a project starts from (ADR 0014, 0022). */
export interface TemplatesView {
  /** `merged`: the general template completed by the project's own; `single`: the general one alone. */
  mode: TemplateMode;
  /** The general template, missing when the note the config names cannot be read; null when there is none. */
  general: TemplateView | null;
  /** Whether the config names the general template; when it does not, the board may write the default note. */
  generalSet: boolean;
  generalDefault: { path: string; name: string; folder: string };
  /** The template the project note links to, missing when its note cannot be read; null when it names none. */
  own: TemplateView | null;
}

const noteName = (path: string) => path.split('/').pop()!.replace(/\.md$/, '');

const templateView = (vaultDir: string, template: TaskTemplate | null): TemplateView | null =>
  template && {
    path: template.path,
    name: noteName(template.path),
    missing: template.content === null,
    uri: obsidianOpenUri(vaultDir, template.path),
  };

function cardOf(
  task: ProjectBoard['tasks'][number],
  byPath: Map<string, ProjectBoard['tasks'][number]>,
  doneColumn: string,
): CardView {
  const parent = task.parent ? byPath.get(task.parent) : undefined;
  const subtasks = task.subtasks.map((path) => byPath.get(path)).filter((subtask) => subtask !== undefined);
  return {
    path: task.path,
    title: task.title,
    href: noteHref(task.path),
    status: task.status,
    rawStatus: task.rawStatus,
    properties: task.properties,
    parent: parent ? { path: parent.path, title: parent.title } : null,
    subtasks:
      subtasks.length > 0
        ? { done: subtasks.filter((subtask) => subtask.status === doneColumn).length, total: subtasks.length }
        : null,
  };
}

async function templatesOf(
  db: Database,
  settings: VaultSettings,
  { root, board }: { root: string; board: ProjectBoard },
): Promise<TemplatesView> {
  const { project } = board;
  const templates = await resolveTaskTemplates(
    { vault: siteVault(settings.vaultDir), settings },
    {
      name: project.name,
      folder: project.folder,
      root,
      properties: board.properties,
      findNote: linkResolverOf(db, project.folder),
    },
  );
  return {
    mode: templates.mode,
    general: templateView(settings.vaultDir, templates.general),
    generalSet: settings.projects.template !== null,
    generalDefault: { path: templates.generalDefault, name: noteName(templates.generalDefault), folder: root },
    own: templateView(settings.vaultDir, templates.own),
  };
}

export async function boardView(db: Database, settings: VaultSettings, name: string): Promise<BoardView | null> {
  const root = findProjectsFolder(db, settings);
  if (!root || !name || name.includes('/') || name.startsWith('.')) return null;
  const board = projectBoard(db, settings, `${root}/${name}`);
  if (!board) return null;
  const { project, tasks, doneColumn } = board;

  const byPath = new Map(tasks.map((task) => [task.path, task]));
  const cards = tasks.map((task) => cardOf(task, byPath, doneColumn));

  const templates = await templatesOf(db, settings, { root, board });
  const viewPath = `${project.folder}/${project.name}.base`;

  return {
    name: project.name,
    folder: project.folder,
    columns: board.columns.map((column) => ({ name: column, cards: cards.filter((card) => card.status === column) })),
    ownColumns: board.ownColumns,
    doneColumn,
    columnsSetting: board.properties.columns ?? null,
    columnColors: columnColorsOf(board.properties.colors),
    colorsSetting: board.properties.colors ?? null,
    templates,
    obsidianView: existsSync(join(settings.vaultDir, viewPath))
      ? { path: viewPath, uri: obsidianOpenUri(settings.vaultDir, viewPath) }
      : null,
    hidden: board.hidden,
    tasks: tasks.filter((task) => board.columns.includes(task.status)),
    notes: board.notes,
  };
}
