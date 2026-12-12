import { formatDate } from '@/shared/dates';
import { titleOf } from './note-meta';

export interface DailySettings {
  folder: string;
  /** Path of a daily note inside `folder`, in Obsidian format tokens, e.g. "YYYY/MMMM/DD-MM-YYYY". */
  pathFormat: string;
  locale: string;
}

export function dailyNotePath(date: Date, settings: DailySettings): string {
  const inner = `${formatDate(date, settings.pathFormat, settings.locale)}.md`;
  return settings.folder ? `${settings.folder}/${inner}` : inner;
}

const YEARS_BACK = 30;
const namesCache = new Map<string, Map<string, Date>>();

/**
 * Every daily note name the format can produce, from 30 years ago to a year ahead. Looking
 * names up works for any format dayjs can output, including weekday names it cannot parse back.
 */
function dailyNames(nameFormat: string, locale: string, today: Date): Map<string, Date> {
  const key = `${locale}|${nameFormat}|${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
  let names = namesCache.get(key);
  if (!names) {
    names = new Map();
    const end = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
    for (let d = new Date(today.getFullYear() - YEARS_BACK, 0, 1); d <= end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      names.set(formatDate(d, nameFormat, locale).normalize('NFC').toLowerCase(), d);
    }
    namesCache.clear();
    namesCache.set(key, names);
  }
  return names;
}

/**
 * Daily notes, newest first: anywhere under the daily folder, or, with no folder to scope them,
 * only where the format puts them, so a dated note elsewhere in the vault is not taken for one.
 */
export function findDailyNotes(paths: string[], settings: DailySettings, today = new Date()): { path: string; date: Date }[] {
  const prefix = settings.folder ? `${settings.folder}/` : '';
  const atRoot = !settings.folder;
  const nameFormat = atRoot ? settings.pathFormat : (settings.pathFormat.split('/').pop() ?? settings.pathFormat);
  const names = dailyNames(nameFormat, settings.locale, today);
  return paths
    .filter((p) => p.startsWith(prefix))
    .map((path) => {
      const key = atRoot ? path.replace(/\.md$/, '') : titleOf(path);
      const date = names.get(key.normalize('NFC').toLowerCase());
      return date ? { path, date } : null;
    })
    .filter((d): d is { path: string; date: Date } => d !== null)
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}
