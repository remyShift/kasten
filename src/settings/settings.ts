import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { prettifyError } from 'zod';
import type { TemplateFormats } from '@/authoring/templates';
import type { DailySettings } from '@/vault-index/daily';
import type { DrawerSetting } from '@/vault-index/drawers';
import type { TemplateMode } from './config-values';
import type { TabsLayout } from './header-tabs';
import { readObsidianSettings, type ObsidianSettings } from './obsidian-settings';
import {
  userConfigSchema,
  type ArchivistConfig,
  type ArchivistMode,
  type McpSearch,
  type Shelf,
  type UserConfig,
} from './user-config';

export interface VaultSettings {
  vaultDir: string;
  owner: string;
  locale: string;
  drawers: DrawerSetting;
  exclude: string[];
  daily: DailySettings | null;
  templatesFolder: string | null;
  dailyTemplate: string | null;
  captureFolder: string;
  captureTemplate: string | null;
  templateFormats: TemplateFormats;
  dateFormat: string | null;
  templatesDateFormat: string | null;
  shelves: Shelf[];
  activity: 'auto' | 'git' | 'mtime';
  semanticSearch: McpSearch | null;
  strictLineBreaks: boolean;
  dataviewJsKeyword: string;
  archivist: ArchivistSettings;
  projects: ProjectsSettings;
  plugins: PluginSettings[];
  tabs: TabsLayout;
}

export interface PluginSettings {
  id: string;
  tabLabel: string;
  folder: string;
  hash: string;
  settings: Record<string, string>;
}

export interface ProjectsSettings {
  folder: string | null;
  columns: string[] | null;
  template: string | null;
  templateMode: TemplateMode;
  timeline: { start: string; end: string };
  tasksFolder: string;
  pinned: PinnedProject[];
}

export interface PinnedProject {
  label: string;
  folder: string;
}

export interface ArchivistSettings {
  defaultMode: ArchivistMode;
  local: NonNullable<ArchivistConfig['local']> | null;
  claude: NonNullable<ArchivistConfig['claude']> | null;
  instructions: string;
}

const folder = (value: string) => value.trim().replace(/^\/+|\/+$/g, '');
/** `exclude` holds glob patterns: a folder's or a note's name may hold what means something in one. */
const literalGlob = (path: string) => path.replace(/[\\^$*+?()[\]{}|!@"]/g, String.raw`\$&`);
const noteFile = (path: string) => (path.toLowerCase().endsWith('.md') ? path : `${path}.md`);

export function resolveSettings(user: UserConfig, vaultDir: string, obsidian: ObsidianSettings): VaultSettings {
  const dailyFormat = user.daily.pathFormat ?? obsidian.daily?.format;
  const dailyFolder = folder(user.daily.folder ?? obsidian.daily?.folder ?? '');
  const exclude = [...user.exclude];
  if (obsidian.templatesFolder && folder(obsidian.templatesFolder))
    exclude.push(`${literalGlob(folder(obsidian.templatesFolder))}/**`);
  if (obsidian.daily?.template) exclude.push(literalGlob(noteFile(obsidian.daily.template)));
  const captureTemplate = user.captureTemplate ? folder(user.captureTemplate) || null : null;
  if (captureTemplate) exclude.push(literalGlob(noteFile(captureTemplate)));
  const projects = projectsSettings(user.projects, user.locale);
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
    dateFormat: user.dateFormat ?? null,
    templatesDateFormat: obsidian.templatesDateFormat,
    shelves: user.shelves.map((shelf) => ({ ...shelf, folder: folder(shelf.folder) })),
    activity: user.activity,
    semanticSearch: user.semanticSearch ?? null,
    strictLineBreaks: obsidian.strictLineBreaks,
    dataviewJsKeyword: obsidian.dataviewJsKeyword,
    archivist: archivistSettings(user.archivist),
    projects,
    plugins: pluginsSettings(user.plugins),
    tabs: { order: user.tabs.order, hidden: user.tabs.hidden },
  };
}

function archivistSettings(archivist: UserConfig['archivist']): ArchivistSettings {
  return {
    defaultMode: archivist?.defaultMode ?? 'search',
    local: archivist?.local ?? null,
    claude: archivist?.claude ?? null,
    instructions: archivist?.instructions ?? '',
  };
}

function pluginsSettings(plugins: UserConfig['plugins']): PluginSettings[] {
  return Object.entries(plugins).map(([id, plugin]) => ({
    id,
    ...plugin,
    folder: folder(plugin.folder).normalize('NFC'),
  }));
}

function defaultTasksFolder(locale: string): string {
  return locale.toLowerCase().split(/[-_]/)[0] === 'fr' ? 'Tâches' : 'Tasks';
}

function projectsSettings(projects: UserConfig['projects'], locale: string): ProjectsSettings {
  return {
    folder: projects.folder ? folder(projects.folder) || null : null,
    columns: projects.columns?.map((column) => column.trim()).filter(Boolean) ?? null,
    template: projects.template ? folder(projects.template) || null : null,
    templateMode: projects.templateMode,
    timeline: { start: projects.timeline.start.trim(), end: projects.timeline.end.trim() },
    tasksFolder: (projects.tasksFolder === undefined
      ? defaultTasksFolder(locale)
      : folder(projects.tasksFolder)
    ).normalize('NFC'),
    // Composed (NFC), as the index writes paths: a folder typed or pasted decomposed still matches.
    pinned: projects.pinned.map(({ label, folder: pinnedFolder }) => ({
      label,
      folder: folder(pinnedFolder).normalize('NFC'),
    })),
  };
}

export function defaultConfigPath(): string {
  return process.env.KASTEN_CONFIG ?? join(homedir(), '.config', 'kasten', 'config.json');
}

export function cacheDir(): string {
  return process.env.KASTEN_CACHE_DIR ?? join(homedir(), '.cache', 'kasten');
}

export function dataDir(): string {
  return process.env.KASTEN_DATA_DIR ?? join(homedir(), '.local', 'share', 'kasten');
}

export async function loadSettings(configPath = defaultConfigPath(), runningVaultDir?: string): Promise<VaultSettings> {
  const user = await readUserConfig(configPath);
  const vaultDir = runningVaultDir ?? configuredVaultDir(configPath, user.vaultDir);
  return resolveSettings(user, vaultDir, await readObsidianSettings(vaultDir));
}

export function configuredVaultDir(configPath: string, vaultDir: string): string {
  return resolve(dirname(configPath), vaultDir);
}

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
