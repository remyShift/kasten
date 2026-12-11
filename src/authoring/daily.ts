import type { VaultSettings } from '@/settings/settings';
import { dailyNotePath } from '@/vault-index/daily';
import { readTemplate, renderTemplate } from './templates';
import { createNote, findExistingNote, NoteExistsError } from './writer';

export type DailyAuthoringSettings = Pick<VaultSettings, 'vaultDir' | 'daily' | 'dailyTemplate' | 'templateFormats'>;

export class NoDailyNotesError extends Error {
  constructor() {
    super('Daily notes are not configured: enable them in Obsidian, or set "daily" in the config');
  }
}

/** Today's daily note: the one already there (folders and name matched whatever their case), else a new one from the daily template. */
export async function openTodaysDaily(settings: DailyAuthoringSettings, now: Date): Promise<{ path: string; created: boolean }> {
  if (!settings.daily) throw new NoDailyNotesError();
  const path = dailyNotePath(now, settings.daily);
  const existing = await findExistingNote(settings.vaultDir, path);
  if (existing) return { path: existing, created: false };

  const template = await readTemplate(settings.vaultDir, settings.dailyTemplate);
  const title = (path.split('/').pop() as string).replace(/\.md$/, '');
  const body = template ? renderTemplate(template, { title, now, locale: settings.daily.locale, formats: settings.templateFormats }) : '';
  try {
    return { path: await createNote(settings.vaultDir, path, body), created: true };
  } catch (error) {
    // Created meanwhile, by Obsidian or another tab: open that one.
    const raced = error instanceof NoteExistsError ? await findExistingNote(settings.vaultDir, path) : null;
    if (raced) return { path: raced, created: false };
    throw error;
  }
}
