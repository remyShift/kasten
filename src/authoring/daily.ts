import type { VaultSettings } from '@/settings/settings';
import { dailyNotePath, findTodaysDaily } from '@/vault-index/daily';
import { siteVault } from './site-vault';
import { readTemplate, renderDailyTemplate } from './templates';
import { NoteExistsError } from './vault-access';
import { createNote, findExistingNote } from './writer';

export type DailyAuthoringSettings = Pick<VaultSettings, 'vaultDir' | 'daily' | 'dailyTemplate'>;

export class NoDailyNotesError extends Error {
  constructor() {
    super('Daily notes are not configured: enable them in Obsidian, or set "daily" in the config');
  }
}

/**
 * Today's daily note: the one already there, else a new one from the daily template. Already there means
 * recognised among the indexed `knownPaths` (folder names may be in another language than the config's)
 * and still on disk, or at the configured path, folders and name matched whatever their case.
 */
export async function openTodaysDaily(
  settings: DailyAuthoringSettings,
  now: Date,
  knownPaths: string[] = [],
): Promise<{ path: string; created: boolean }> {
  if (!settings.daily) throw new NoDailyNotesError();
  const indexed = findTodaysDaily(knownPaths, settings.daily, now);
  const onDisk = indexed ? await findExistingNote(settings.vaultDir, indexed) : null;
  if (onDisk) return { path: onDisk, created: false };
  const path = dailyNotePath(now, settings.daily);
  const existing = await findExistingNote(settings.vaultDir, path);
  if (existing) return { path: existing, created: false };

  const template = await readTemplate(siteVault(settings.vaultDir), settings.dailyTemplate);
  // The daily template follows Obsidian's Daily notes semantics, not the Templates plugin's (see README).
  const format = settings.daily.pathFormat.split('/').pop() as string;
  const body = template ? renderDailyTemplate(template, { date: now, now, format, locale: settings.daily.locale }) : '';
  try {
    return { path: await createNote(settings.vaultDir, path, body), created: true };
  } catch (error) {
    // Created meanwhile, by Obsidian or another tab: open that one.
    const raced = error instanceof NoteExistsError ? await findExistingNote(settings.vaultDir, path) : null;
    if (raced) return { path: raced, created: false };
    throw error;
  }
}
