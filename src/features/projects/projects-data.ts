import type Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { resolveTaskTemplate } from '@/authoring/projects';
import type { VaultSettings } from '@/settings/settings';
import { obsidianOpenUri } from '@/shared/obsidian-uri';
import { noteHref, projectHref } from '@/shared/routes';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { findProjectsFolder, listProjects, projectBoard, projectsFolderName, type ProjectBoard } from '@/vault-index/projects';

export interface ProjectsOverview {
  /** The projects folder, or null when the vault has none yet. */
  root: string | null;
  /** Where a new project goes: the projects folder, or the one its creation will make. */
  createIn: string;
  projects: { name: string; folder: string; href: string; tasks: number; done: number }[];
}

/** The projects of the vault, each with its count of tasks and of tasks done. */
export function projectsOverview(db: Database.Database, settings: VaultSettings): ProjectsOverview {
  const root = findProjectsFolder(db, settings);
  const projects = listProjects(db, settings).map((p) => {
    const board = projectBoard(db, settings, p.folder);
    const done = board ? board.tasks.filter((t) => t.status === board.doneColumn).length : 0;
    return { name: p.name, folder: p.folder, href: projectHref(p.name), tasks: p.tasks, done };
  });
  return { root, createIn: root ?? projectsFolderName(settings.locale), projects };
}

export interface CardView {
  path: string;
  title: string;
  href: string;
  /** The status as the board reads it, trimmed: the card's column. */
  status: string;
  /** The status as the note has it, which a move sends back as the value the user saw. */
  rawStatus: PropertyValue;
  properties: Properties;
  /** The task this one is a sub-task of. */
  parent: { path: string; title: string } | null;
  /** How many of its sub-tasks are done, for a parent. */
  subtasks: { done: number; total: number } | null;
}

export interface BoardView {
  name: string;
  folder: string;
  columns: { name: string; cards: CardView[] }[];
  /** The board's own columns, before any a stray status opened. */
  ownColumns: string[];
  doneColumn: string;
  /** The project note's `columns` as written, null when it sets none: what a change of columns expects. */
  columnsSetting: PropertyValue | null;
  /** The template new tasks start from (ADR 0012), missing when the note it names cannot be read. */
  template: { path: string; name: string; missing: boolean } | null;
  /** The project's Obsidian view, its Bases file (ADR 0011), when it has one. */
  obsidianView: { path: string; uri: string } | null;
  /** Every task, for the timeline. */
  tasks: ProjectBoard['tasks'];
}

/** A project's board by its name, or null when there is no such project. */
export async function boardView(db: Database.Database, settings: VaultSettings, name: string): Promise<BoardView | null> {
  const root = findProjectsFolder(db, settings);
  if (!root || !name || name.includes('/') || name.startsWith('.')) return null;
  const board = projectBoard(db, settings, `${root}/${name}`);
  if (!board) return null;
  const { project, tasks, doneColumn } = board;

  const byPath = new Map(tasks.map((t) => [t.path, t]));
  const cards: CardView[] = tasks.map((t) => {
    const parent = t.parent ? byPath.get(t.parent) : undefined;
    const subtasks = t.subtasks.map((p) => byPath.get(p)).filter((s) => s !== undefined);
    return {
      path: t.path,
      title: t.title,
      href: noteHref(t.path),
      status: t.status,
      rawStatus: t.properties.status,
      properties: t.properties,
      parent: parent ? { path: parent.path, title: parent.title } : null,
      subtasks: subtasks.length > 0 ? { done: subtasks.filter((s) => s.status === doneColumn).length, total: subtasks.length } : null,
    };
  });

  const resolve = createLinkResolver(db.prepare('SELECT path FROM notes').pluck().all() as string[]);
  const template = await resolveTaskTemplate(settings, { name: project.name, folder: project.folder, root, properties: board.properties }, (target) =>
    resolve(target, project.folder),
  );
  const viewPath = `${project.folder}/${project.name}.base`;

  return {
    name: project.name,
    folder: project.folder,
    columns: board.columns.map((column) => ({ name: column, cards: cards.filter((c) => c.status === column) })),
    ownColumns: board.columns.slice(0, board.columns.indexOf(doneColumn) + 1),
    doneColumn,
    columnsSetting: board.properties.columns ?? null,
    template: template ? { path: template.path, name: template.path.split('/').pop()!.replace(/\.md$/, ''), missing: template.content === null } : null,
    obsidianView: existsSync(join(settings.vaultDir, viewPath)) ? { path: viewPath, uri: obsidianOpenUri(settings.vaultDir, viewPath) } : null,
    tasks,
  };
}
