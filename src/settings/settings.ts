import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { prettifyError } from 'zod';
import type { TemplateFormats } from '@/authoring/templates';
import type { DailySettings } from '@/vault-index/daily';
import type { DrawerInput } from '@/vault-index/drawers';
import { readObsidianSettings, type ObsidianSettings } from './obsidian-settings';
import {
  userConfigSchema,
  type ArchivistConfig,
  type ArchivistMode,
  type McpSearch,
  type PinnedView,
  type StatusColor,
  type Shelf,
  type UserConfig,
} from './user-config';

export interface VaultSettings {
  vaultDir: string;
  owner: string;
  locale: string;
  drawers: DrawerInput[] | 'auto';
  exclude: string[];
  daily: DailySettings | null;
  /** Obsidian's templates folder, where a new task template is written; null when none is set. */
  templatesFolder: string | null;
  /** Vault path of the template a new daily note starts from, possibly without `.md`. */
  dailyTemplate: string | null;
  captureFolder: string;
  /** Vault path of the template a capture or an accepted Draft starts from, possibly without `.md`. */
  captureTemplate: string | null;
  templateFormats: TemplateFormats;
  shelves: Shelf[];
  activity: 'auto' | 'git' | 'mtime';
  semanticSearch: McpSearch | null;
  strictLineBreaks: boolean;
  archivist: ArchivistSettings;
  projects: ProjectsSettings;
}

export interface ProjectsSettings {
  /** The folder the config names, or null to look for one by name. */
  folder: string | null;
  /** Columns the config sets for every board, or null for the defaults. */
  columns: string[] | null;
  /** Vault path of the template a new task starts from, unless its project note names one; null for none. */
  template: string | null;
  /** Names of the date properties that place a task on the timeline. */
  timeline: { start: string; end: string };
  /** Folder of each project new tasks are written into, `''` for the project itself (ADR 0017). */
  tasksFolder: string;
  /** Projects shown as header tabs of their own, in the config's order (ADR 0012). */
  pinned: PinnedProject[];
}

export interface PinnedProject {
  label: string;
  /** Any folder of the vault, read as a project. */
  folder: string;
  view: PinnedView;
  /** Days a task may stay in a status before it is due for a follow-up, by status. */
  followUp: Record<string, number>;
  /** The colour of a status, by status (ADR 0016). */
  colors: Record<string, StatusColor>;
}

/** A mode with no config block is not offered; `search` needs none. */
export interface ArchivistSettings {
  defaultMode: ArchivistMode;
  local: NonNullable<ArchivistConfig['local']> | null;
  claude: NonNullable<ArchivistConfig['claude']> | null;
  /** The user's own instructions, added to the system prompt of every mode. */
  instructions: string;
}

/** Vault-relative folder without leading or trailing slashes. */
const folder = (value: string) => value.trim().replace(/^\/+|\/+$/g, '');
const noteFile = (path: string) => (path.toLowerCase().endsWith('.md') ? path : `${path}.md`);

/** User config wins over Obsidian settings; Obsidian settings win over defaults. */
export function resolveSettings(user: UserConfig, vaultDir: string, obsidian: ObsidianSettings): VaultSettings {
  const dailyFormat = user.daily.pathFormat ?? obsidian.daily?.format;
  const dailyFolder = folder(user.daily.folder ?? obsidian.daily?.folder ?? '');
  const exclude = [...user.exclude];
  if (obsidian.templatesFolder && folder(obsidian.templatesFolder))
    exclude.push(`${folder(obsidian.templatesFolder)}/**`);
  if (obsidian.daily?.template) exclude.push(noteFile(obsidian.daily.template));
  const captureTemplate = user.captureTemplate ? folder(user.captureTemplate) || null : null;
  if (captureTemplate) exclude.push(noteFile(captureTemplate));
  const projects = projectsSettings(user.projects, user.locale);
  if (projects.template) exclude.push(noteFile(projects.template));
  return {
    vaultDir,
    owner: user.owner,
    locale: user.locale,
    drawers:
      user.drawers === 'auto' ? 'auto' : user.drawers.map((drawer) => ({ ...drawer, folder: folder(drawer.folder) })),
    exclude,
    daily: dailyFormat ? { folder: dailyFolder, pathFormat: dailyFormat, locale: user.locale } : null,
    dailyTemplate: obsidian.daily?.template ?? null,
    templatesFolder: obsidian.templatesFolder ? folder(obsidian.templatesFolder) || null : null,
    captureFolder: folder(user.captureFolder ?? obsidian.newNoteFolder ?? ''),
    captureTemplate,
    templateFormats: obsidian.templateFormats,
    shelves: user.shelves.map((shelf) => ({ ...shelf, folder: folder(shelf.folder) })),
    activity: user.activity,
    semanticSearch: user.semanticSearch ?? null,
    strictLineBreaks: obsidian.strictLineBreaks,
    archivist: {
      defaultMode: user.archivist?.defaultMode ?? 'search',
      local: user.archivist?.local ?? null,
      claude: user.archivist?.claude ?? null,
      instructions: user.archivist?.instructions ?? '',
    },
    projects,
  };
}

/** The folder new tasks go into when the config names none, in the vault's language (ADR 0017). */
function defaultTasksFolder(locale: string): string {
  return locale.toLowerCase().split(/[-_]/)[0] === 'fr' ? 'Tâches' : 'Tasks';
}

function projectsSettings(projects: UserConfig['projects'], locale: string): ProjectsSettings {
  return {
    folder: projects.folder ? folder(projects.folder) || null : null,
    columns: projects.columns?.map((column) => column.trim()).filter(Boolean) ?? null,
    template: projects.template ? folder(projects.template) || null : null,
    timeline: { start: projects.timeline.start.trim(), end: projects.timeline.end.trim() },
    // Composed (NFC), as the index writes paths.
    tasksFolder: (projects.tasksFolder === undefined
      ? defaultTasksFolder(locale)
      : folder(projects.tasksFolder)
    ).normalize('NFC'),
    // Composed (NFC), as the index writes paths: a folder typed or pasted decomposed still matches.
    pinned: projects.pinned.map((pinned) => ({
      ...pinned,
      folder: folder(pinned.folder).normalize('NFC'),
      // Statuses composed too, the form text typed in a note takes: a status pasted decomposed in the
      // config would otherwise never match the one its tasks write.
      followUp: composedKeys(pinned.followUp),
      colors: composedKeys(pinned.colors),
    })),
  };
}

/** A record keyed by statuses, each key composed (NFC). */
function composedKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key.normalize('NFC'), value]));
}

export function defaultConfigPath(): string {
  return process.env.KASTEN_CONFIG ?? join(homedir(), '.config', 'kasten', 'config.json');
}

export function cacheDir(): string {
  return process.env.KASTEN_CACHE_DIR ?? join(homedir(), '.cache', 'kasten');
}

/** Where the app keeps what it cannot rebuild from the vault, such as the archivist's history. */
export function dataDir(): string {
  return process.env.KASTEN_DATA_DIR ?? join(homedir(), '.local', 'share', 'kasten');
}

/**
 * Loads the user config and merges Obsidian settings. `runningVaultDir` keeps the vault the app runs
 * on whatever the config now names, since another vault needs a restart (ADR 0018).
 */
export async function loadSettings(configPath = defaultConfigPath(), runningVaultDir?: string): Promise<VaultSettings> {
  const user = await readUserConfig(configPath);
  const vaultDir = runningVaultDir ?? configuredVaultDir(configPath, user.vaultDir);
  return resolveSettings(user, vaultDir, await readObsidianSettings(vaultDir));
}

/** The vault folder a config names: a relative one is resolved against the config file. */
export function configuredVaultDir(configPath: string, vaultDir: string): string {
  return resolve(dirname(configPath), vaultDir);
}

/** The user config, or an error that names the file and says in plain text what is wrong with it. */
async function readUserConfig(configPath: string): Promise<UserConfig> {
  const text = await readFile(configPath, 'utf8');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(`The config file ${configPath} is not valid JSON: ${(error as Error).message}`, { cause: error });
  }
  const parsed = userConfigSchema.safeParse(json);
  if (!parsed.success) throw new Error(`The config file ${configPath} is invalid:\n${prettifyError(parsed.error)}`);
  return parsed.data;
}
