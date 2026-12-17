import type { TemplateMode } from '@/settings/config-values';
import type { VaultSettings } from '@/settings/settings';
import { parseProperties, type Properties, type PropertyValue } from '@/vault-index/frontmatter';
import { defaultColumns, linkTarget } from '@/vault-index/projects';
import { noteFileName } from './note-name';
import { obsidianView } from './obsidian-view';
import {
  appendListItem,
  PropertyConflictError,
  setProperties,
  UnreadablePropertiesError,
  updateTask,
  type PropertyChanges,
  type TaskUpdate,
} from './properties';
import { formatDate } from '@/shared/dates';
import { mergeTemplates, nameKey } from './template-merge';
import { readTemplate, renderTemplate, type TemplateContext } from './templates';
import { InvalidNotePathError, NoteExistsError, NoteNotFoundError, type VaultAccess } from './vault-access';

/**
 * Projects and tasks the app creates (ADR 0014): a project is a folder with its project note and
 * its Bases file, a task a note that starts from the project's task template.
 */

export type ProjectAuthoringSettings = Pick<
  VaultSettings,
  'locale' | 'templateFormats' | 'templatesFolder' | 'projects'
>;

/** The vault the projects are in, as the caller reaches it (ADR 0040), and its settings. */
export interface ProjectAuthoring {
  vault: VaultAccess;
  settings: ProjectAuthoringSettings;
}

export interface ProjectRef {
  name: string;
  folder: string;
  /** The projects folder the project sits in. */
  root: string;
  /** Empty when the project has no project note. */
  properties: Properties;
  /** Finds a note by a link's target, as the vault's own links resolve from the project. */
  findNote?: (target: string) => string | null;
  /** Every note the project holds, at any depth, so a new task never takes a name one of them has. */
  notes?: string[];
}

/** Any file or folder already at this name in the projects folder counts, not only a project. */
export class ProjectExistsError extends Error {
  constructor(folder: string) {
    super(`A project already exists at ${folder}`);
  }
}

const ENGLISH_TEMPLATE_NAME = 'Task template';
const TEMPLATE_NAMES: Record<string, string> = { en: ENGLISH_TEMPLATE_NAME, fr: 'Modèle de tâche' };
const language = (locale: string) => locale.toLowerCase().split(/[-_]/)[0] ?? '';
const sameName = (left: string, right: string) =>
  left.normalize('NFC').toLowerCase() === right.normalize('NFC').toLowerCase();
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

/** Writes a project's Bases file next to its project note, never over an existing one (ADR 0013). */
export function writeObsidianView(
  { vault, settings }: ProjectAuthoring,
  project: Pick<ProjectRef, 'name' | 'folder'>,
  columns: string[],
): Promise<string> {
  const body = obsidianView({
    folder: project.folder,
    note: projectNotePath(project),
    columns,
    locale: settings.locale,
    timeline: settings.projects.timeline,
  });
  return vault.createBase(`${project.folder}/${project.name}.base`, body);
}

export async function createProject(
  authoring: ProjectAuthoring,
  root: string,
  name: string,
): Promise<{ name: string; folder: string; note: string; view: string }> {
  const { vault, settings } = authoring;
  const cleaned = folderName(name);
  const existing = await vault.findPath(`${root}/${cleaned}`);
  if (existing) throw new ProjectExistsError(existing);
  const note = await vault.createNote(`${root}/${cleaned}/${cleaned}.md`, '');
  const folder = note.slice(0, note.lastIndexOf('/'));
  const view = await writeObsidianView(
    authoring,
    { name: cleaned, folder },
    settings.projects.columns ?? defaultColumns(settings.locale),
  );
  return { name: cleaned, folder, note, view };
}

/**
 * Changes the project note's own properties (its columns, its template), checked against the
 * values the user saw; a project without a project note gets one, only when the user saw none.
 */
export async function updateProjectNote(
  { vault }: Pick<ProjectAuthoring, 'vault'>,
  project: ProjectRef,
  update: TaskUpdate,
): Promise<void> {
  const path = projectNotePath(project);
  try {
    await updateTask(vault, path, update);
    return;
  } catch (error) {
    if (!(error instanceof NoteNotFoundError)) throw error;
  }
  const present = Object.entries(update.expect).filter(([, value]) => value !== null);
  if (present.length > 0) throw new PropertyConflictError(path, {});
  try {
    await vault.createNote(path, setProperties('', update.set));
  } catch (error) {
    // Created meanwhile, in Obsidian or another tab: change that one, still checked.
    if (!(error instanceof NoteExistsError)) throw error;
    await updateTask(vault, path, update);
  }
}

/** An empty list is a List property with no item yet: it reads as no template. */
const templateSetting = (properties: Properties): PropertyValue | undefined => {
  const value = properties.template;
  return Array.isArray(value) && value.length === 0 ? undefined : value;
};

/** The note a `template` property names, however Obsidian wrote it: a text, a list's first item, an unquoted `[[link]]` read as a list in a list. */
function templateTarget(value: PropertyValue): string | null {
  if (!Array.isArray(value)) return linkTarget(value);
  const first = value[0];
  if (Array.isArray(first)) return first.length === 1 ? linkTarget(first[0]) : null;
  return first === undefined ? null : templateTarget(first);
}

export interface TaskTemplate {
  path: string;
  /** Null when the note it names cannot be read. */
  content: string | null;
}

/** The templates a new task of a project may start from, and how they are used (ADR 0014, 0022). */
export interface TaskTemplates {
  /** `merged`: the general template completed by the project's own; `single`: the general one alone. */
  mode: TemplateMode;
  /** The general template: the one the config names, else the default note once it exists; null for none. */
  general: TaskTemplate | null;
  /** The template the project note links to, even in `single` mode, where a new task leaves it out. */
  own: TaskTemplate | null;
  /** Where the general template is when the config names none, whether that note exists or not. */
  generalDefault: string;
}

/** Either may be none, and both may be the same note. */
export async function resolveTaskTemplates(authoring: ProjectAuthoring, project: ProjectRef): Promise<TaskTemplates> {
  const { settings } = authoring;
  return {
    mode: settings.projects.templateMode,
    own: await ownTemplate(authoring, project),
    general: await resolveGeneralTemplate(authoring, project),
    generalDefault: generalTemplateDefault(settings, project.root),
  };
}

/** The default note of the general template (ADR 0022): named after the task template, at the root of the projects folder. */
export const generalTemplateDefault = (settings: Pick<ProjectAuthoringSettings, 'locale'>, root: string) =>
  `${root}/${templateName(settings.locale)}.md`;

/** The task template in the vault's language: the general template's name, the start of a project's. */
const templateName = (locale: string) => TEMPLATE_NAMES[language(locale)] ?? ENGLISH_TEMPLATE_NAME;

/** Where a template's link is looked for from: a project, or the projects folder itself. */
type TemplatePlace = Pick<ProjectRef, 'root' | 'folder' | 'findNote'>;

/** The general template: the one the config names, else the default note, only when it exists. */
export async function resolveGeneralTemplate(
  authoring: ProjectAuthoring,
  place: TemplatePlace,
): Promise<TaskTemplate | null> {
  const { vault, settings } = authoring;
  if (settings.projects.template) return configuredTemplate(authoring, place, settings.projects.template);
  const template = await templateAt(vault, generalTemplateDefault(settings, place.root));
  return template.content === null ? null : template;
}

/** The config names a vault path; one that leads to no note is looked for by name, as a link is. */
async function configuredTemplate(
  authoring: ProjectAuthoring,
  place: TemplatePlace,
  path: string,
): Promise<TaskTemplate> {
  const template = await templateAt(authoring.vault, path);
  return template.content === null ? findTemplate(authoring, place, path) : template;
}

/** The template the project note links to, missing when the link makes no sense, null when it names none. */
async function ownTemplate(authoring: ProjectAuthoring, project: ProjectRef): Promise<TaskTemplate | null> {
  const setting = templateSetting(project.properties);
  if (setting === undefined) return null;
  const target = templateTarget(setting);
  return target === null ? { path: `${String(setting)}.md`, content: null } : findTemplate(authoring, project, target);
}

/**
 * A template by its link's target: a vault path, or a name looked for in Obsidian's templates
 * folder, the projects folder, the project, then among the vault's notes.
 */
async function findTemplate(
  { vault, settings }: ProjectAuthoring,
  project: TemplatePlace,
  target: string,
): Promise<TaskTemplate> {
  const candidates = target.includes('/')
    ? [target]
    : [
        settings.templatesFolder ? `${settings.templatesFolder}/${target}` : null,
        `${project.root}/${target}`,
        `${project.folder}/${target}`,
        project.findNote?.(target) ?? null,
        target,
      ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const template = await templateAt(vault, candidate);
    if (template.content !== null) return template;
  }
  return { path: `${withoutMd(target)}.md`, content: null };
}

async function templateAt(vault: VaultAccess, path: string): Promise<TaskTemplate> {
  return { path: `${withoutMd(path)}.md`, content: await readTemplate(vault, path) };
}

/**
 * Writes a task template for the project, in Obsidian's templates folder or else at the root of
 * the projects folder (whose own notes are never tasks), and links it from the project note.
 */
export async function createTaskTemplate(authoring: ProjectAuthoring, project: ProjectRef): Promise<string> {
  const { vault, settings } = authoring;
  if (templateSetting(project.properties) !== undefined)
    throw new PropertyConflictError(projectNotePath(project), project.properties);
  const name = `${templateName(settings.locale)} - ${project.name}`;
  const wanted = `${settings.templatesFolder ?? project.root}/${name}.md`;
  // Name first, link second, note last: a conflict on the project note leaves no stray template behind.
  const taken = await vault.findPath(wanted);
  if (taken) throw new NoteExistsError(taken);
  await updateProjectNote(authoring, project, {
    set: { template: `[[${withoutMd(wanted)}]]` },
    expect: { template: project.properties.template ?? null },
  });
  return vault.createNote(wanted, templateBody(settings));
}

/** The config names the general template: the board does not write one in its place. */
export class GeneralTemplateSetError extends Error {
  constructor(template: string) {
    super(`The config names the general template: ${template}`);
  }
}

/** Writes the general template at its default place (ADR 0022), when the config names none and no note is there. */
export async function createGeneralTemplate({ vault, settings }: ProjectAuthoring, root: string): Promise<string> {
  if (settings.projects.template) throw new GeneralTemplateSetError(settings.projects.template);
  return vault.createNote(generalTemplateDefault(settings, root), templateBody(settings));
}

function templateBody(settings: ProjectAuthoringSettings): string {
  const { start, end } = settings.projects.timeline;
  // The timeline may read `created`: a property written twice makes the frontmatter unreadable. The last spelling of a
  // name is kept: the timeline's, which it reads exactly, except for `status`, which the board does.
  const names = new Map(['status', 'created', start, end, 'status'].map((name) => [nameKey(name), name]));
  // Empty properties read as absent, so the template itself is not a task; `{{date}}` is quoted to stay text.
  const properties = [...names].map(([key, name]) => (key === 'created' ? `${name}: "{{date}}"` : `${name}:`));
  return ['---', ...properties, '---', ''].join('\n');
}

export interface NewTask {
  title: string;
  /** The column the task was created in. */
  status: string;
  /** Vault path of the task this one is a sub-task of. */
  parent?: string | undefined;
  /** When it is created: dates its first status, fills the template's `{{date}}` and `{{time}}`. */
  createdAt: Date;
}

export async function createTask(authoring: ProjectAuthoring, project: ProjectRef, task: NewTask): Promise<string> {
  const { vault, settings } = authoring;
  const fileName = noteFileNameOrThrow(task.title);
  const title = withoutMd(fileName);
  // The project note is never a task (ADR 0010): its name stays free for it, whether it exists yet or not.
  if (sameName(title, project.name)) throw new NoteExistsError(projectNotePath(project));
  // A second note of this name in the project would make a link to either ambiguous (ADR 0017).
  const namesake = project.notes?.find((path) => sameName(withoutMd(path.split('/').pop() as string), title));
  if (namesake) throw new NoteExistsError(namesake);
  const templates = await resolveTaskTemplates(authoring, project);
  const render = (template: TaskTemplate | null) =>
    renderedTemplate(template, {
      title,
      now: task.createdAt,
      locale: settings.locale,
      formats: settings.templateFormats,
    });
  // In single mode the project's own template is left out (ADR 0022), and the same note is never used twice.
  const used = templates.mode === 'merged' && templates.own?.path !== templates.general?.path ? templates.own : null;
  const [own, general] = [render(used), render(templates.general)];
  const rendered = own !== null && general !== null ? mergeTemplates(general, own) : (own ?? general ?? '');
  const template = used ?? templates.general;

  const status = task.status.trim();
  const parent: PropertyChanges = task.parent
    ? { parent: `[[${withoutMd(task.parent)}|${withoutMd(task.parent.split('/').pop() as string)}]]` }
    : {};
  const entry = `${formatDate(task.createdAt, 'YYYY-MM-DD')} ${status}`;
  const body = appendListItem(setProperties(rendered, { status, ...parent }), 'history', entry);

  // The check that keeps a template honest: the new note must read back with the status it was given.
  const written = parseProperties(body);
  const history = written?.history;
  if (written?.status !== status || !Array.isArray(history) || history.at(-1) !== entry)
    throw new UnreadablePropertiesError(template?.path ?? fileName);
  return vault.createNote(`${tasksFolderOf(settings, project)}/${fileName}`, body);
}

function renderedTemplate(template: TaskTemplate | null, values: TemplateContext): string | null {
  if (!template?.content) return null;
  const rendered = renderTemplate(template.content, values);
  if (parseProperties(rendered) === null) throw new UnreadablePropertiesError(template.path);
  return rendered;
}

const tasksFolderOf = (settings: ProjectAuthoringSettings, project: ProjectRef) =>
  settings.projects.tasksFolder ? `${project.folder}/${settings.projects.tasksFolder}` : project.folder;
