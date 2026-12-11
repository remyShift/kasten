import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface ObsidianSettings {
  daily: { folder: string; format: string; template: string | null } | null;
  templatesFolder: string | null;
  newNoteFolder: string | null;
}

type Json = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const object = (value: unknown): Json | null => (value && typeof value === 'object' ? (value as Json) : null);

async function readJson(path: string): Promise<Json | null> {
  try {
    return object(JSON.parse(await readFile(path, 'utf8')));
  } catch {
    return null;
  }
}

/** Reads the few Obsidian settings the app relies on. Every file is optional. */
export async function readObsidianSettings(vaultDir: string): Promise<ObsidianSettings> {
  const dir = join(vaultDir, '.obsidian');
  const periodic = object((await readJson(join(dir, 'plugins', 'periodic-notes', 'data.json')))?.daily);
  const core = await readJson(join(dir, 'daily-notes.json'));
  const templates = await readJson(join(dir, 'templates.json'));
  const app = await readJson(join(dir, 'app.json'));

  const source = periodic?.enabled === true ? periodic : core;
  const daily = source
    ? { folder: text(source.folder) ?? '', format: text(source.format) ?? 'YYYY-MM-DD', template: text(source.template) }
    : null;

  return {
    daily,
    templatesFolder: text(templates?.folder),
    newNoteFolder: app?.newFileLocation === 'folder' ? text(app.newFileFolderPath) : null,
  };
}
