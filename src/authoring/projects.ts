import type { VaultSettings } from '@/settings/settings';
import { parseProperties, type Properties } from '@/vault-index/frontmatter';
import { defaultColumns, linkTarget } from '@/vault-index/projects';
import { projectBase } from './bases';
import { appendListItem, PropertyConflictError, setProperties, UnreadablePropertiesError, updateTask, type PropertyChanges, type TaskUpdate } from './properties';
import { readTemplate, renderTemplate } from './templates';
import { createBase, createNote, findExistingNote, InvalidNotePathError, NoteExistsError, NoteNotFoundError, noteFileName } from './writer';

/**
 * Projects and tasks created from the site (ADR 0012): a project is a folder with its project
 * note and its Bases file, a task a note that starts from the project's task template.
 */

export type ProjectAuthoringSettings = Pick<VaultSettings, 'vaultDir' | 'locale' | 'templateFormats' | 'templatesFolder' | 'projects'>;

/** A project as the write side needs it. */
export interface ProjectRef {
  name: string;
  folder: string;
  /** The projects folder the project sits in. */
  root: string;
  /** The project note's properties, none when it has no project note. */
  properties: Properties;
}

/** A project (or any file or folder) already has this name in the projects folder. */
export class ProjectExistsError extends Error {
  constructor(folder: string) {
    super(`A project already exists at ${folder}`);
  }
}

const TEMPLATE_NAMES: Record<string, string> = { en: 'Task template', fr: 'Modèle de tâche' };
const language = (locale: string) => locale.toLowerCase().split(/[-_]/)[0];
const day = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const withoutMd = (path: string) => path.replace(/\.md$/i, '');
const projectNotePath = (project: Pick<ProjectRef, 'folder' | 'name'>) => `${project.folder}/${project.name}.md`;

/** A name cleaned as a note title is: the folder of a new project. */
function folderName(name: string): string {
  const fileName = noteFileNameOrThrow(name);
  return withoutMd(fileName);
}

function noteFileNameOrThrow(title: string): string {
  const fileName = noteFileName(title);
  if (!fileName) throw new InvalidNotePathError(title);
  return fileName;
}

/** Writes a project's Bases file next to its project note, never over an existing one (ADR 0011). */
export function writeProjectBase(settings: ProjectAuthoringSettings, project: Pick<ProjectRef, 'name' | 'folder'>, columns: string[]): Promise<string> {
  const body = projectBase({ folder: project.folder, note: projectNotePath(project), columns, locale: settings.locale, timeline: settings.projects.timeline });
  return createBase(settings.vaultDir, `${project.folder}/${project.name}.base`, body);
}

/** Creates a project: its folder (and the projects folder if needed), an empty project note and its Bases file. */
export async function createProject(settings: ProjectAuthoringSettings, root: string, name: string): Promise<{ name: string; folder: string; note: string; base: string }> {
  const cleaned = folderName(name);
  const existing = await findExistingNote(settings.vaultDir, `${root}/${cleaned}`);
  if (existing) throw new ProjectExistsError(existing);
  const note = await createNote(settings.vaultDir, `${root}/${cleaned}/${cleaned}.md`, '');
  const folder = note.slice(0, note.lastIndexOf('/'));
  const base = await writeProjectBase(settings, { name: cleaned, folder }, settings.projects.columns ?? defaultColumns(settings.locale));
  return { name: cleaned, folder, note, base };
}

/**
 * Changes the project note's own properties (its columns, its template), checked against the
 * values the user saw; a project without a project note gets one, only when the user saw none.
 */
export async function updateProjectNote(settings: ProjectAuthoringSettings, project: ProjectRef, update: TaskUpdate): Promise<void> {
  const path = projectNotePath(project);
  try {
    await updateTask(settings.vaultDir, path, update);
    return;
  } catch (error) {
    if (!(error instanceof NoteNotFoundError)) throw error;
  }
  const present = Object.entries(update.expect).filter(([, value]) => value !== null);
  if (present.length > 0) throw new PropertyConflictError(path, {});
  try {
    await createNote(settings.vaultDir, path, setProperties('', update.set));
  } catch (error) {
    // Created meanwhile, in Obsidian or another tab: change that one, still checked.
    if (!(error instanceof NoteExistsError)) throw error;
    await updateTask(settings.vaultDir, path, update);
  }
}

export interface TaskTemplate {
  /** Vault path of the template note. */
  path: string;
  /** Its content, or null when the note it names cannot be read. */
  content: string | null;
}

/**
 * The template a new task of this project starts from: the note its project note links to in a
 * `template` property, else the config's `projects.template`, else none. A link by name is looked
 * for in Obsidian's templates folder, the projects folder, the project, then through `findNote`.
 */
export async function resolveTaskTemplate(
  settings: ProjectAuthoringSettings,
  project: ProjectRef,
  findNote: (target: string) => string | null = () => null,
): Promise<TaskTemplate | null> {
  const target = linkTarget(project.properties.template) ?? settings.projects.template;
  if (!target) return null;
  const candidates = target.includes('/')
    ? [target]
    : [settings.templatesFolder ? `${settings.templatesFolder}/${target}` : null, `${project.root}/${target}`, `${project.folder}/${target}`, findNote(target), target];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const content = await readTemplate(settings.vaultDir, candidate);
    if (content !== null) return { path: `${withoutMd(candidate)}.md`, content };
  }
  return { path: `${withoutMd(target)}.md`, content: null };
}

/**
 * Writes a task template for the project, in Obsidian's templates folder or else at the root of
 * the projects folder (whose own notes are never tasks), and links it from the project note.
 */
export async function createTaskTemplate(settings: ProjectAuthoringSettings, project: ProjectRef): Promise<string> {
  if (project.properties.template !== undefined) throw new PropertyConflictError(projectNotePath(project), project.properties);
  const name = `${TEMPLATE_NAMES[language(settings.locale)] ?? TEMPLATE_NAMES.en} - ${project.name}`;
  const { start, end } = settings.projects.timeline;
  // Empty properties read as absent, so the template itself is not a task; `{{date}}` is quoted to stay text.
  const body = ['---', 'status:', 'created: "{{date}}"', `${start}:`, `${end}:`, '---', ''].join('\n');
  const path = await createNote(settings.vaultDir, `${settings.templatesFolder ?? project.root}/${name}.md`, body);
  await updateProjectNote(settings, project, { set: { template: `[[${withoutMd(path)}]]` }, expect: { template: null } });
  return path;
}

export interface NewTask {
  title: string;
  /** The column the task was created in. */
  status: string;
  /** Vault path of the task this one is a sub-task of. */
  parent?: string;
}

/** Creates a task in its project from the task template, with its status dated in its history. */
export async function createTask(settings: ProjectAuthoringSettings, project: ProjectRef, task: NewTask, now: Date, findNote?: (target: string) => string | null): Promise<string> {
  const fileName = noteFileNameOrThrow(task.title);
  const title = withoutMd(fileName);
  const template = await resolveTaskTemplate(settings, project, findNote);
  const rendered = template?.content ? renderTemplate(template.content, { title, now, locale: settings.locale, formats: settings.templateFormats }) : '';
  if (template?.content && parseProperties(rendered) === null) throw new UnreadablePropertiesError(template.path);

  const status = task.status.trim();
  const parent: PropertyChanges = task.parent ? { parent: `[[${withoutMd(task.parent)}|${withoutMd(task.parent.split('/').pop() as string)}]]` } : {};
  const entry = `${day(now)} ${status}`;
  const body = appendListItem(setProperties(rendered, { status, ...parent }), 'history', entry);

  // The check that keeps a template honest: the new note must read back with the status it was given.
  const written = parseProperties(body);
  const history = written?.history;
  if (written?.status !== status || !Array.isArray(history) || history.at(-1) !== entry) throw new UnreadablePropertiesError(template?.path ?? fileName);
  return createNote(settings.vaultDir, `${project.folder}/${fileName}`, body);
}
