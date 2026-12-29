import type { TemplateMode } from '@/settings/config-values';
import type { VaultSettings } from '@/settings/settings';
import { parseProperties, type Properties, type PropertyValue } from '@/vault-index/frontmatter';
import { defaultColumns, linkTarget } from '@/vault-index/projects';
import { noteFileName } from './note-name';
import { obsidianView } from './obsidian-view';
import {
  appendListItem,
  asList,
  PropertyConflictError,
  setProperties,
  UnreadablePropertiesError,
  updateTask,
  type PropertyChanges,
  type TaskUpdate,
} from './properties';
import { historyEntry } from './task-history';
import { mergeTemplates, nameKey } from './template-merge';
import { readTemplate, renderTemplate, type TemplateContext } from './templates';
import { InvalidNotePathError, NoteExistsError, NoteNotFoundError, type VaultAccess } from './vault-access';

export type ProjectAuthoringSettings = Pick<
  VaultSettings,
  'locale' | 'templateFormats' | 'templatesFolder' | 'projects'
>;

export interface ProjectAuthoring {
  vault: VaultAccess;
  settings: ProjectAuthoringSettings;
}

export interface ProjectRef {
  name: string;
  folder: string;
  root: string;
  properties: Properties;
  findNote?: (target: string) => string | null;
  notes?: string[];
}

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

function folderName(name: string): string {
  const fileName = noteFileNameOrThrow(name);
  return withoutMd(fileName);
}

function noteFileNameOrThrow(title: string): string {
  const fileName = noteFileName(title);
  if (!fileName) throw new InvalidNotePathError(title);
  return fileName;
}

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
    if (!(error instanceof NoteExistsError)) throw error;
    await updateTask(vault, path, update);
  }
}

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
  content: string | null;
}

export interface TaskTemplates {
  mode: TemplateMode;
  general: TaskTemplate | null;
  own: TaskTemplate | null;
  generalDefault: string;
}

export async function resolveTaskTemplates(authoring: ProjectAuthoring, project: ProjectRef): Promise<TaskTemplates> {
  const { settings } = authoring;
  return {
    mode: settings.projects.templateMode,
    own: await ownTemplate(authoring, project),
    general: await resolveGeneralTemplate(authoring, project),
    generalDefault: generalTemplateDefault(settings, project.root),
  };
}

export const generalTemplateDefault = (settings: Pick<ProjectAuthoringSettings, 'locale'>, root: string) =>
  `${root}/${templateName(settings.locale)}.md`;

const templateName = (locale: string) => TEMPLATE_NAMES[language(locale)] ?? ENGLISH_TEMPLATE_NAME;

type TemplatePlace = Pick<ProjectRef, 'root' | 'folder' | 'findNote'>;

export async function resolveGeneralTemplate(
  authoring: ProjectAuthoring,
  place: TemplatePlace,
): Promise<TaskTemplate | null> {
  const { vault, settings } = authoring;
  if (settings.projects.template) return configuredTemplate(authoring, place, settings.projects.template);
  const template = await templateAt(vault, generalTemplateDefault(settings, place.root));
  return template.content === null ? null : template;
}

async function configuredTemplate(
  authoring: ProjectAuthoring,
  place: TemplatePlace,
  path: string,
): Promise<TaskTemplate> {
  const template = await templateAt(authoring.vault, path);
  return template.content === null ? findTemplate(authoring, place, path) : template;
}

async function ownTemplate(authoring: ProjectAuthoring, project: ProjectRef): Promise<TaskTemplate | null> {
  const setting = templateSetting(project.properties);
  if (setting === undefined) return null;
  const target = templateTarget(setting);
  return target === null ? { path: `${String(setting)}.md`, content: null } : findTemplate(authoring, project, target);
}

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

export class GeneralTemplateSetError extends Error {
  constructor(template: string) {
    super(`The config names the general template: ${template}`);
  }
}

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
  status: string;
  parent?: string | undefined;
  createdAt: Date;
  /** As in `TaskUpdate`. */
  dateFormat?: string;
}

export async function createTask(authoring: ProjectAuthoring, project: ProjectRef, task: NewTask): Promise<string> {
  const { vault, settings } = authoring;
  const fileName = noteFileNameOrThrow(task.title);
  const title = withoutMd(fileName);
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
  const used = templates.mode === 'merged' && templates.own?.path !== templates.general?.path ? templates.own : null;
  const [own, general] = [render(used), render(templates.general)];
  const rendered = own !== null && general !== null ? mergeTemplates(general, own) : (own ?? general ?? '');
  const template = used ?? templates.general;

  const status = task.status.trim();
  const parent: PropertyChanges = task.parent
    ? { parent: `[[${withoutMd(task.parent)}|${withoutMd(task.parent.split('/').pop() as string)}]]` }
    : {};
  const started = asList(parseProperties(rendered)?.history);
  const entry = historyEntry(status, { at: task.createdAt, dateFormat: task.dateFormat, history: started });
  const body = appendListItem(setProperties(rendered, { status, ...parent }), 'history', entry);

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
