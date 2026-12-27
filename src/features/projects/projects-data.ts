import { pluck, type Database } from '@/vault-index/sqlite';
import { findProject } from '@/authoring/find-project';
import { resolveGeneralTemplate, resolveTaskTemplates, type ProjectRef, type TaskTemplate } from '@/authoring/projects';
import type { VaultAccess } from '@/authoring/vault-access';
import type { StatusColor, TemplateMode } from '@/settings/config-values';
import type { VaultSettings } from '@/settings/settings';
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

export interface ProjectsSource {
  db: Database;
  settings: VaultSettings;
  vault: VaultAccess;
  hasFile: (path: string) => boolean;
}

export interface ProjectsOverview {
  root: string | null;
  createIn: string;
  projects: { name: string; folder: string; tasks: number; done: number }[];
  notes: { path: string; title: string; generalTemplate: boolean }[];
}

export async function projectsOverview(source: ProjectsSource): Promise<ProjectsOverview> {
  const { db, settings } = source;
  const root = findProjectsFolder(db, settings);
  const projects = listProjects(db, settings).map((project) => {
    const board = projectBoard(db, settings, project.folder);
    const done = board ? board.tasks.filter((task) => task.status === board.doneColumn).length : 0;
    return { name: project.name, folder: project.folder, tasks: project.tasks, done };
  });
  return {
    root,
    createIn: root ?? projectsFolderName(settings.locale),
    projects,
    notes: root ? await rootNotesOf(source, root) : [],
  };
}

async function rootNotesOf(source: ProjectsSource, root: string): Promise<ProjectsOverview['notes']> {
  const { db, settings } = source;
  const general = await resolveGeneralTemplate(source, { root, folder: root, findNote: linkResolverOf(db, root) });
  const generalPath = general?.content === null ? null : general?.path.normalize('NFC');
  return rootNotes(db, settings).map((note) => ({
    ...note,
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
  status: string;
  rawStatus: PropertyValue;
  properties: Properties;
  parent: { path: string; title: string } | null;
  subtasks: { done: number; total: number } | null;
}

export interface BoardView {
  name: string;
  folder: string;
  columns: { name: string; cards: CardView[] }[];
  ownColumns: string[];
  doneColumn: string;
  columnsSetting: PropertyValue | null;
  columnColors: Record<string, StatusColor>;
  colorsSetting: PropertyValue | null;
  templates: TemplatesView;
  obsidianView: string | null;
  hidden: ProjectBoard['hidden'];
  tasks: ProjectBoard['tasks'];
  notes: ProjectBoard['notes'];
}

export interface TemplateView {
  path: string;
  name: string;
  missing: boolean;
}

export interface TemplatesView {
  mode: TemplateMode;
  general: TemplateView | null;
  generalSet: boolean;
  generalDefault: { path: string; name: string; folder: string };
  own: TemplateView | null;
}

const noteName = (path: string) => path.split('/').pop()!.replace(/\.md$/, '');

const templateView = (template: TaskTemplate | null): TemplateView | null =>
  template && {
    path: template.path,
    name: noteName(template.path),
    missing: template.content === null,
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

async function templatesOf(source: ProjectsSource, ref: ProjectRef): Promise<TemplatesView> {
  const { settings } = source;
  const templates = await resolveTaskTemplates(source, ref);
  return {
    mode: templates.mode,
    general: templateView(templates.general),
    generalSet: settings.projects.template !== null,
    generalDefault: { path: templates.generalDefault, name: noteName(templates.generalDefault), folder: ref.root },
    own: templateView(templates.own),
  };
}

export async function boardView(source: ProjectsSource, name: string): Promise<BoardView | null> {
  const found = findProject(source, name);
  if (!found) return null;
  const { ref, board } = found;
  const { project, tasks, doneColumn } = board;

  const byPath = new Map(tasks.map((task) => [task.path, task]));
  const cards = tasks.map((task) => cardOf(task, byPath, doneColumn));

  const templates = await templatesOf(source, ref);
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
    obsidianView: source.hasFile(viewPath) ? viewPath : null,
    hidden: board.hidden,
    tasks: tasks.filter((task) => board.columns.includes(task.status)),
    notes: board.notes,
  };
}
