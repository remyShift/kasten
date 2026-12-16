import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_TEMPLATE_FORMATS, type TemplateFormats } from '@/authoring/templates';
import type { TrashOption } from '@/authoring/writer';

export interface ObsidianSettings {
  daily: { folder: string; format: string; template: string | null } | null;
  templatesFolder: string | null;
  /** Default formats of `{{date}}` and `{{time}}` in templates. */
  templateFormats: TemplateFormats;
  newNoteFolder: string | null;
  /** Obsidian's "Strict line breaks": when off (the default), a single newline is shown as a line break. */
  strictLineBreaks: boolean;
  /** The Dataview plugin's fence language for JavaScript queries; a ```dataview block's is fixed (ADR 0025). */
  dataviewJsKeyword: string;
}

type Json = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const object = (value: unknown): Json | null => (value && typeof value === 'object' ? (value as Json) : null);

async function readJsonValue(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
}

async function readJson(path: string): Promise<Json | null> {
  return object(await readJsonValue(path));
}

/** Every file is optional. Obsidian can keep them in a folder of another name, which only a caller inside it knows. */
export async function readObsidianSettings(vaultDir: string, configDir = '.obsidian'): Promise<ObsidianSettings> {
  // Without the comment, Next's tracer takes a path with no fixed part for the whole repository, and packs it.
  const dir = join(/* turbopackIgnore: true */ vaultDir, configDir);
  const periodic = object((await readJson(join(dir, 'plugins', 'periodic-notes', 'data.json')))?.daily);
  const core = await readJson(join(dir, 'daily-notes.json'));
  const templates = await readJson(join(dir, 'templates.json'));
  const app = await readJson(join(dir, 'app.json'));
  const corePlugins = await readJsonValue(join(dir, 'core-plugins.json'));
  const dataview = await readJson(join(dir, 'plugins', 'dataview', 'data.json'));
  // Current Obsidian stores `{ "daily-notes": true }`, older versions a list of enabled plugin ids.
  const dailyEnabled = Array.isArray(corePlugins)
    ? corePlugins.includes('daily-notes')
    : object(corePlugins)?.['daily-notes'] === true;

  // Obsidian only writes non-default settings: an enabled Daily notes plugin without its file uses the defaults.
  const coreDaily = core ?? (dailyEnabled ? {} : null);
  const source = periodic?.enabled === true ? periodic : coreDaily;
  const daily = source
    ? {
        folder: text(source.folder) ?? '',
        format: text(source.format) ?? 'YYYY-MM-DD',
        template: text(source.template),
      }
    : null;

  return {
    daily,
    templatesFolder: text(templates?.folder),
    templateFormats: {
      dateFormat: text(templates?.dateFormat) ?? DEFAULT_TEMPLATE_FORMATS.dateFormat,
      timeFormat: text(templates?.timeFormat) ?? DEFAULT_TEMPLATE_FORMATS.timeFormat,
    },
    newNoteFolder: app?.newFileLocation === 'folder' ? text(app.newFileFolderPath) : null,
    strictLineBreaks: app?.strictLineBreaks === true,
    dataviewJsKeyword: text(dataview?.dataviewJsKeyword) ?? 'dataviewjs',
  };
}

const TRASH_OPTIONS: readonly TrashOption[] = ['system', 'local', 'none'];

/**
 * Where Obsidian sends a deleted note: its "Deleted files" setting, read at the moment of deleting so
 * a change made in Obsidian counts at once (ADR 0019). Obsidian writes only non-default settings, so
 * an absent or unknown value is its default, the system trash.
 */
export async function readTrashOption(vaultDir: string): Promise<TrashOption> {
  const option = (await readJson(join(vaultDir, '.obsidian', 'app.json')))?.trashOption;
  return TRASH_OPTIONS.find((known) => known === option) ?? 'system';
}
