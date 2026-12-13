import type { TemplateMode } from '@/settings/config-values';
import type { VaultSettings } from '@/settings/settings';
import { parseProperties, type Properties, type PropertyValue } from '@/vault-index/frontmatter';
import { defaultColumns, linkTarget } from '@/vault-index/projects';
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
import { mergeTemplates } from './template-merge';
import { readTemplate, renderTemplate, type TemplateContext } from './templates';
import {
  createBase,
  createNote,
  findExistingNote,
  InvalidNotePathError,
  NoteExistsError,
  NoteNotFoundError,
  noteFileName,
} from './writer';

/**
 * Projects and tasks created from the site (ADR 0014): a project is a folder with its project
 * note and its Bases file, a task a note that starts from the project's task template.
 */

export type ProjectAuthoringSettings = Pick<
  VaultSettings,
  'vaultDir' | 'locale' | 'templateFormats' | 'templatesFolder' | 'projects'
>;

/** A project as the write side needs it. */
export interface ProjectRef {
  name: string;
  folder: string;
  /** The projects folder the project sits in. */
  root: string;
  /** The project note's properties, none when it has no project note. */
  properties: Properties;
  /** Finds a note by a link's target, as the vault's own links resolve from the project. */
  findNote?: (target: string) => string | null;
  /** Every note the project holds, at any depth, so a new task never takes a name one of them has. */
  notes?: string[];
}

/** A project (or any file or folder) already has this name in the projects folder. */
export class ProjectExistsError extends Error {
  constructor(folder: string) {
    super(`A project already exists at ${folder}`);
  }
}

const TEMPLATE_NAMES: Record<string, string> = { en: 'Task template', fr: 'Modèle de tâche' };
const language = (locale: string) => locale.toLowerCase().split(/[-_]/)[0];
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
  settings: ProjectAuthoringSettings,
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
  return createBase(settings.vaultDir, `${project.folder}/${project.name}.base`, body);
}

/** Creates a project: its folder (and the projects folder if needed), an empty project note and its Bases file. */
export async function createProject(
  settings: ProjectAuthoringSettings,
  root: string,
  name: string,
): Promise<{ name: string; folder: string; note: string; view: string }> {
  const cleaned = folderName(name);
  const existing = await findExistingNote(settings.vaultDir, `${root}/${cleaned}`);
  if (existing) throw new ProjectExistsError(existing);
  const note = await createNote(settings.vaultDir, `${root}/${cleaned}/${cleaned}.md`, '');
  const folder = note.slice(0, note.lastIndexOf('/'));
  const view = await writeObsidianView(
    settings,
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
  settings: ProjectAuthoringSettings,
  project: ProjectRef,
  update: TaskUpdate,
): Promise<void> {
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

/** The project note's `template` property, unless absent or an empty list (a List property with no item yet). */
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
  /** Vault path of the template note. */
  path: string;
  /** Its content, or null when the note it names cannot be read. */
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

/**
 * The templates a new task of this project may start from: the note its project note links to in
 * a `template` property, and the general one; either may be none, and both may be the same note.
 */
export async function resolveTaskTemplates(
  settings: ProjectAuthoringSettings,
  project: ProjectRef,
): Promise<TaskTemplates> {
  return {
    mode: settings.projects.templateMode,
    own: await ownTemplate(settings, project),
    general: await resolveGeneralTemplate(settings, project),
    generalDefault: generalTemplateDefault(settings, project.root),
  };
}

/** The default note of the general template (ADR 0022): named after the task template, at the root of the projects folder. */
export const generalTemplateDefault = (settings: Pick<ProjectAuthoringSettings, 'locale'>, root: string) =>
  `${root}/${templateName(settings.locale)}.md`;

/** The task template in the vault's language: the general template's name, the start of a project's. */
const templateName = (locale: string) => TEMPLATE_NAMES[language(locale)] ?? TEMPLATE_NAMES.en;

/** Where a template's link is looked for from: a project, or the projects folder itself. */
type TemplatePlace = Pick<ProjectRef, 'root' | 'folder' | 'findNote'>;

/** The general template: the one the config names, found as a link is; else the default note, only when it exists. */
export async function resolveGeneralTemplate(
  settings: ProjectAuthoringSettings,
  place: TemplatePlace,
): Promise<TaskTemplate | null> {
  if (settings.projects.template) return findTemplate(settings, place, settings.projects.template);
  const path = generalTemplateDefault(settings, place.root);
  const content = await readTemplate(settings.vaultDir, path);
  return content === null ? null : { path, content };
}

/** The template the project note links to, missing when the link makes no sense, null when it names none. */
async function ownTemplate(settings: ProjectAuthoringSettings, project: ProjectRef): Promise<TaskTemplate | null> {
  const setting = templateSetting(project.properties);
  if (setting === undefined) return null;
  const target = templateTarget(setting);
  return target === null ? { path: `${String(setting)}.md`, content: null } : findTemplate(settings, project, target);
}

/**
 * A template by its link's target: a vault path, or a name looked for in Obsidian's templates
 * folder, the projects folder, the project, then among the vault's notes.
 */
async function findTemplate(
  settings: ProjectAuthoringSettings,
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
  if (templateSetting(project.properties) !== undefined)
    throw new PropertyConflictError(projectNotePath(project), project.properties);
  const name = `${templateName(settings.locale)} - ${project.name}`;
  const wanted = `${settings.templatesFolder ?? project.root}/${name}.md`;
  // Name first, link second, note last: a conflict on the project note leaves no stray template behind.
  const taken = await findExistingNote(settings.vaultDir, wanted);
  if (taken) throw new NoteExistsError(taken);
  await updateProjectNote(settings, project, {
    set: { template: `[[${withoutMd(wanted)}]]` },
    expect: { template: project.properties.template ?? null },
  });
  return createNote(settings.vaultDir, wanted, templateBody(settings));
}

/** The config names the general template: the board does not write one in its place. */
export class GeneralTemplateSetError extends Error {
  constructor(template: string) {
    super(`The config names the general template: ${template}`);
  }
}

/** Writes the general template at its default place (ADR 0022), when the config names none and no note is there. */
export async function createGeneralTemplate(settings: ProjectAuthoringSettings, root: string): Promise<string> {
  if (settings.projects.template) throw new GeneralTemplateSetError(settings.projects.template);
  return createNote(settings.vaultDir, generalTemplateDefault(settings, root), templateBody(settings));
}

/** A new template's properties: an empty status, a creation date and the timeline's two dates. */
function templateBody(settings: ProjectAuthoringSettings): string {
  const { start, end } = settings.projects.timeline;
  // Empty properties read as absent, so the template itself is not a task; `{{date}}` is quoted to stay text.
  return ['---', 'status:', 'created: "{{date}}"', `${start}:`, `${end}:`, '---', ''].join('\n');
}

export interface NewTask {
  title: string;
  /** The column the task was created in. */
  status: string;
  /** Vault path of the task this one is a sub-task of. */
  parent?: string;
  /** When it is created: dates its first status, fills the template's `{{date}}` and `{{time}}`. */
  createdAt: Date;
}

/** Creates a task in its project from the task template, with its status dated in its history. */
export async function createTask(
  settings: ProjectAuthoringSettings,
  project: ProjectRef,
  task: NewTask,
): Promise<string> {
  const fileName = noteFileNameOrThrow(task.title);
  const title = withoutMd(fileName);
  // The project note is never a task (ADR 0010): its name stays free for it, whether it exists yet or not.
  if (sameName(title, project.name)) throw new NoteExistsError(projectNotePath(project));
  // A second note of this name in the project would make a link to either ambiguous (ADR 0017).
  const namesake = project.notes?.find((path) => sameName(withoutMd(path.split('/').pop() as string), title));
  if (namesake) throw new NoteExistsError(namesake);
  const templates = await resolveTaskTemplates(settings, project);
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
  return createNote(settings.vaultDir, `${tasksFolderOf(settings, project)}/${fileName}`, body);
}

/** A template filled for a new task, null when there is none to read; refused when its properties cannot be read. */
function renderedTemplate(template: TaskTemplate | null, values: TemplateContext): string | null {
  if (!template?.content) return null;
  const rendered = renderTemplate(template.content, values);
  if (parseProperties(rendered) === null) throw new UnreadablePropertiesError(template.path);
  return rendered;
}

/** Where the project's new tasks go: its tasks folder, or the project itself when the config empties it. */
const tasksFolderOf = (settings: ProjectAuthoringSettings, project: ProjectRef) =>
  settings.projects.tasksFolder ? `${project.folder}/${settings.projects.tasksFolder}` : project.folder;
