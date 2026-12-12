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
const MAX_CACHED_NAME_TABLES = 4;
const namesCache = new Map<string, Map<string, Date>>();

/**
 * Every daily note name the format can produce, from 30 years ago to a year ahead. Looking
 * names up works for any format dayjs can output, including weekday names it cannot parse back.
 */
function dailyNames(nameFormat: string, locale: string, today: Date): Map<string, Date> {
  const key = `${locale}|${nameFormat}|${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
  let names = namesCache.get(key);
  if (!names) {
    // Each locale and format gets its table, for the current day: keep a few, then start over.
    if (namesCache.size >= MAX_CACHED_NAME_TABLES) namesCache.clear();
    names = new Map();
    const end = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
    for (
      let day = new Date(today.getFullYear() - YEARS_BACK, 0, 1);
      day <= end;
      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
    ) {
      names.set(formatDate(day, nameFormat, locale).normalize('NFC').toLowerCase(), day);
    }
    namesCache.set(key, names);
  }
  return names;
}

/**
 * Daily notes, newest first, recognised by their name: anywhere under the daily folder, or, with no
 * folder to scope them, only in the folders the format gives for their date, so a dated note filed
 * elsewhere is not taken for one. Folders named in words (months, weekdays) are not compared: they
 * may be in another language than the config's.
 */
export function findDailyNotes(
  paths: string[],
  settings: DailySettings,
  today = new Date(),
): { path: string; date: Date }[] {
  const names = dailyNames(nameFormatOf(settings), settings.locale, today);
  const prefix = settings.folder ? `${settings.folder}/` : '';
  return paths
    .filter((path) => path.startsWith(prefix))
    .map((path) => {
      const date = names.get(titleOf(path).normalize('NFC').toLowerCase());
      return date && (settings.folder || inFoldersOfDate(path, date, settings)) ? { path, date } : null;
    })
    .filter((daily): daily is { path: string; date: Date } => daily !== null)
    .toSorted((left, right) => right.date.getTime() - left.date.getTime());
}

/**
 * In a vault-root setup, whether any note, wherever it sits, is named like a daily note: a sign its
 * owner keeps dailies even when none is as deep as the format says (filed away, say). A daily folder
 * already says where dailies are, so with one this is always false.
 */
export function hasDailyNamedNote(paths: string[], settings: DailySettings, today = new Date()): boolean {
  if (settings.folder) return false;
  const names = dailyNames(nameFormatOf(settings), settings.locale, today);
  return paths.some((path) => names.has(titleOf(path).normalize('NFC').toLowerCase()));
}

/** Tokens whose output depends on the language: month and weekday names, ordinals, am/pm, locale weeks. */
const WORDY_TOKENS = /MMM|dd|Do|[Aawg]/;

/** Whether a note sits in the folders the format gives for this date, wordy folders matching anything. */
function inFoldersOfDate(path: string, date: Date, settings: DailySettings): boolean {
  const folders = path.split('/').slice(0, -1);
  const formats = settings.pathFormat.split('/').slice(0, -1);
  if (folders.length !== formats.length) return false;
  return formats.every((format, index) => {
    if (WORDY_TOKENS.test(format.replace(/\[[^\]]*\]/g, ''))) return true;
    return (
      formatDate(date, format, settings.locale).normalize('NFC').toLowerCase() ===
      folders[index].normalize('NFC').toLowerCase()
    );
  });
}

function nameFormatOf(settings: DailySettings): string {
  return settings.pathFormat.split('/').pop() ?? settings.pathFormat;
}

/** Today's daily note among these paths, as findDailyNotes recognises it, or null. */
export function findTodaysDaily(paths: string[], settings: DailySettings, today = new Date()): string | null {
  const day = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  return findDailyNotes(paths, settings, today).find((daily) => day(daily.date) === day(today))?.path ?? null;
}
